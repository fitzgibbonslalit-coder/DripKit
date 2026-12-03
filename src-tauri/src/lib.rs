use base64::Engine;
use std::fs;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Position, Size, State, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_notification::NotificationExt;
#[cfg(target_os = "linux")]
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
#[cfg(target_os = "linux")]
use tokio::net::TcpListener;
use tokio::sync::Semaphore;
use vaultpulse_core::models::{
    CarCosmeticItem, CatalogPageResponse, CatalogQueryParams, CatalogResponse, CosmeticItem,
    EpicDeviceCodeSession, EpicFullDashboard, EpicPollStatus, EpicSyncResult, EquipVariantChoice,
    FortniteCalendarPayload, FriendComparisonProfile, IpcCommand, IslandNewsPayload, JamTrackItem,
    NewCosmeticsResponse, PaletteMap, PalettePrecomputeReport, PaletteRequestItem, PlatformInfo,
    ShopHistoryDay, ShopItem, ShopLockerMatchDto, ShopResponse, UserState,
};
use vaultpulse_core::{
    color_match, epic_auth, epic_profile, fortnite_api, fortnite_extra, palette, shop_history,
    storage,
};

struct AppRuntimeState {
    close_to_tray: AtomicBool,
    always_on_top: AtomicBool,
    in_widget_mode: AtomicBool,
    is_quitting: AtomicBool,
    desktop_widget_child: Mutex<Option<Child>>,
    startup_cmd_consumed: AtomicBool,
}

fn find_desktop_widget_binary() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let suffix = if cfg!(windows) { ".exe" } else { "" };
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join(format!("vaultpulse-desktop{suffix}")));
            candidates.push(dir.join(format!(
                "vaultpulse-desktop-{}-{}{suffix}",
                std::env::consts::ARCH,
                if cfg!(target_os = "linux") {
                    "unknown-linux-gnu"
                } else if cfg!(windows) {
                    "pc-windows-msvc"
                } else {
                    std::env::consts::OS
                }
            )));
            candidates.push(dir.join(format!(
                "vaultpulse-desktop-{}{suffix}",
                std::env::consts::ARCH
            )));
            // Dev workspace layout: <repo>/src-tauri/target/{debug,release}/vaultpulse
            if let Some(repo_root) = dir.parent().and_then(|p| p.parent()).and_then(|p| p.parent()) {
                candidates.push(
                    repo_root.join(format!("crates/vaultpulse-desktop/target/release/vaultpulse-desktop{suffix}")),
                );
                candidates.push(
                    repo_root.join(format!("crates/vaultpulse-desktop/target/debug/vaultpulse-desktop{suffix}")),
                );
            }
        }
    }
    candidates.push(PathBuf::from("/usr/bin/vaultpulse-desktop"));
    candidates.push(PathBuf::from("/usr/local/bin/vaultpulse-desktop"));
    if let Some(home) = std::env::var_os("HOME") {
        candidates.push(PathBuf::from(home).join(".local/bin/vaultpulse-desktop"));
    }
    candidates.into_iter().find(|p| p.exists())
}

#[cfg(target_os = "linux")]
fn find_running_desktop_widget_pids() -> Vec<u32> {
    let my_pid = std::process::id();
    let mut pids = Vec::new();
    if let Ok(entries) = fs::read_dir("/proc") {
        for entry in entries.flatten() {
            if let Ok(pid) = entry.file_name().to_string_lossy().parse::<u32>() {
                if pid == my_pid {
                    continue;
                }
                if let Ok(comm) = fs::read_to_string(entry.path().join("comm")) {
                    if comm.trim().starts_with("vaultpulse-desk") {
                        let is_zombie = fs::read_to_string(entry.path().join("stat"))
                            .map(|s| s.contains(") Z "))
                            .unwrap_or(false);
                        if !is_zombie {
                            pids.push(pid);
                        }
                    }
                }
            }
        }
    }
    pids
}

#[cfg(not(target_os = "linux"))]
fn find_running_desktop_widget_pids() -> Vec<u32> {
    Vec::new()
}

#[cfg(target_os = "windows")]
fn configure_win32_widget_style(
    window: &tauri::WebviewWindow,
    widget_mode: bool,
    always_on_top: bool,
) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_BOTTOM,
        HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, WS_EX_NOACTIVATE,
    };
    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let h = hwnd.0 as isize;
            let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
            // Never keep WS_EX_NOACTIVATE so buttons and search inside the overlay remain clickable
            SetWindowLongPtrW(h, GWL_EXSTYLE, ex & !(WS_EX_NOACTIVATE as isize));

            if widget_mode && always_on_top {
                SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
            } else if widget_mode {
                SetWindowPos(
                    h,
                    HWND_BOTTOM,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            } else {
                SetWindowPos(h, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
            }
        }
    }
}

fn position_widget_corner(window: &tauri::WebviewWindow, width: f64) {
    if let Ok(Some(monitor)) = window.current_monitor().or_else(|_| window.primary_monitor()) {
        let scale = monitor.scale_factor();
        let mon_pos = monitor.position();
        let mon_size = monitor.size();
        let phys_w = (width * scale).round() as i32;
        let margin_x = (18.0 * scale).round() as i32;
        let margin_y = (44.0 * scale).round() as i32;
        let x = mon_pos.x + (mon_size.width as i32 - phys_w - margin_x).max(0);
        let y = mon_pos.y + margin_y;
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    }
}

fn apply_window_mode(window: &tauri::WebviewWindow, mode: &str) -> Result<(), String> {
    let app = window.app_handle();
    let pinned_pref = app
        .try_state::<AppRuntimeState>()
        .map(|rt| rt.always_on_top.load(Ordering::Relaxed))
        .unwrap_or(true);

    match mode {
        "widget" => {
            if let Some(rt) = app.try_state::<AppRuntimeState>() {
                rt.in_widget_mode.store(true, Ordering::Relaxed);
            }
            window
                .set_min_size(Some(Size::Logical(LogicalSize::new(360.0, 500.0))))
                .map_err(|e| e.to_string())?;
            window
                .set_size(Size::Logical(LogicalSize::new(410.0, 650.0)))
                .map_err(|e| e.to_string())?;
            position_widget_corner(window, 410.0);
            let _ = window.set_always_on_top(pinned_pref);
            #[cfg(target_os = "windows")]
            configure_win32_widget_style(window, true, pinned_pref);
            let _ = window.show();
            let _ = window.set_focus();
        }
        _ => {
            if let Some(rt) = app.try_state::<AppRuntimeState>() {
                rt.in_widget_mode.store(false, Ordering::Relaxed);
            }
            let _ = window.set_always_on_top(false);
            #[cfg(target_os = "windows")]
            configure_win32_widget_style(window, false, false);
            window
                .set_min_size(Some(Size::Logical(LogicalSize::new(1024.0, 680.0))))
                .map_err(|e| e.to_string())?;
            window
                .set_size(Size::Logical(LogicalSize::new(1280.0, 820.0)))
                .map_err(|e| e.to_string())?;
            let _ = window.center();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
    Ok(())
}

fn validate_external_https_url(raw: &str) -> Result<tauri::Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_control()) {
        return Err("Invalid external URL".to_string());
    }
    let parsed = tauri::Url::parse(trimmed).map_err(|_| "Malformed URL".to_string())?;
    if parsed.scheme() != "https" || parsed.host_str().unwrap_or("").is_empty() {
        return Err("Only HTTPS URLs can be opened externally".to_string());
    }
    Ok(parsed)
}

fn open_url_in_system_browser(url: &str) -> Result<(), String> {
    let validated = validate_external_https_url(url)?;
    let safe_url = validated.as_str();

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(safe_url)
            .spawn()
            .map_err(|e| format!("Failed to launch xdg-open: {e}"))?;
    }
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

        let op_wide: Vec<u16> = "open\0".encode_utf16().collect();
        let mut url_wide: Vec<u16> = safe_url.encode_utf16().collect();
        url_wide.push(0);
        let rc = unsafe {
            ShellExecuteW(
                0,
                op_wide.as_ptr(),
                url_wide.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        if rc <= 32 {
            return Err(format!("ShellExecuteW failed with code {rc}"));
        }
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(safe_url)
            .spawn()
            .map_err(|e| format!("Failed to launch open: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    open_url_in_system_browser(&url)
}

const EPIC_REDIRECT_CAPTURE_JS: &str = r#"
(function() {
  var redirected = false;
  function extractAuthCode(raw) {
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw.trim());
      if (parsed && parsed.authorizationCode) return String(parsed.authorizationCode).trim();
    } catch (_) {}
    var m = raw.match(/"authorizationCode"\s*:\s*"([a-fA-F0-9]{20,64})"/);
    return m ? m[1] : null;
  }
  function checkEpicRedirect() {
    if (redirected) return;
    if (location.origin !== 'https://www.epicgames.com') return;
    if (!location.pathname || !location.pathname.includes('/id/api/redirect')) return;
    var pre = document.querySelector && document.querySelector('pre');
    var text = (pre && pre.textContent) || (document.body ? (document.body.innerText || document.body.textContent || '') : '');
    if (!text || !text.includes('authorizationCode')) {
      setTimeout(checkEpicRedirect, 60);
      return;
    }
    var code = extractAuthCode(text);
    if (code) {
      redirected = true;
      document.documentElement.style.background = '#0B0E14';
      if (document.body) {
        document.body.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;height:100vh;align-items:center;justify-content:center;background:#0B0E14;color:#00E5FF;font-family:system-ui,sans-serif;font-weight:700;font-size:15px;"><div>Connecting Fortnite Locker...</div></div>';
      }
      location.replace('https://dripkit.invalid/epic-callback?code=' + encodeURIComponent(code));
    } else {
      setTimeout(checkEpicRedirect, 80);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkEpicRedirect);
  } else {
    checkEpicRedirect();
  }
  window.addEventListener('load', checkEpicRedirect);
})();
"#;

fn extract_code_from_url(url: &tauri::Url) -> Option<String> {
    for (k, v) in url.query_pairs() {
        if k == "code" && !v.trim().is_empty() {
            return Some(v.trim().to_string());
        }
    }
    None
}

#[tauri::command]
async fn epic_open_login_window(app: AppHandle, language: String) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("epic-auth") {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let parsed_url: tauri::Url = epic_auth::EPIC_AUTH_CODE_URL
        .parse()
        .map_err(|e| format!("Invalid Epic login URL: {e}"))?;

    let app_for_nav = app.clone();
    let lang_for_nav = language.clone();

    tauri::WebviewWindowBuilder::new(&app, "epic-auth", tauri::WebviewUrl::External(parsed_url))
        .title(if language == "ru" {
            "Вход в Epic Games — DripKit"
        } else {
            "Sign in with Epic Games — DripKit"
        })
        .inner_size(500.0, 710.0)
        .resizable(true)
        .center()
        .background_color(tauri::window::Color(11, 14, 20, 255))
        .initialization_script(EPIC_REDIRECT_CAPTURE_JS)
        .on_navigation(move |nav_url| {
            let host = nav_url.host_str().unwrap_or("");
            let is_callback = host == "dripkit.invalid"
                || host == "vaultpulse.localhost"
                || (host == "localhost" && nav_url.path().contains("/launcher/authorized"))
                || nav_url.scheme() == "com.epicgames.fortnite";
            if is_callback {
                if let Some(code) = extract_code_from_url(nav_url) {
                    let app_bg = app_for_nav.clone();
                    let lang_bg = lang_for_nav.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Some(win) = app_bg.get_webview_window("epic-auth") {
                            let _ = win.close();
                        }
                        let _ = app_bg.emit("epic:sync-started", ());
                        match epic_auth::login_with_authorization_code(&code, &lang_bg).await {
                            Ok(res) => {
                                let _ = app_bg.emit("epic:sync-complete", res);
                            }
                            Err(err) => {
                                let _ = app_bg.emit("epic:sync-error", err);
                            }
                        }
                    });
                }
                return false;
            }
            true
        })
        .build()
        .map_err(|e| format!("Failed to open Epic login window: {e}"))?;

    Ok(())
}

#[tauri::command]
fn epic_open_auth_code_page() -> String {
    let _ = open_url_in_system_browser(epic_auth::EPIC_AUTH_CODE_URL);
    epic_auth::EPIC_AUTH_CODE_URL.to_string()
}

#[tauri::command]
async fn epic_login_with_auth_code(
    code_input: String,
    language: String,
) -> Result<EpicSyncResult, String> {
    epic_auth::login_with_authorization_code(&code_input, &language).await
}

#[tauri::command]
async fn epic_start_device_login() -> Result<EpicDeviceCodeSession, String> {
    let session = epic_auth::start_device_code_login().await?;
    let _ = open_url_in_system_browser(&session.verification_uri_complete);
    Ok(session)
}

#[tauri::command]
async fn epic_poll_device_login(
    device_code: String,
    language: String,
) -> Result<EpicPollStatus, String> {
    epic_auth::poll_device_code_login(&device_code, &language).await
}

#[tauri::command]
async fn epic_resync_locker(language: String) -> Result<EpicSyncResult, String> {
    epic_auth::resync_saved_epic_locker(&language).await
}

#[tauri::command]
async fn epic_logout() -> Result<(), String> {
    epic_auth::logout_epic_account().await
}

#[tauri::command]
async fn get_shop(language: String, force_refresh: bool) -> Result<ShopResponse, String> {
    fortnite_api::fetch_shop(&language, force_refresh).await
}

#[tauri::command]
async fn get_new_cosmetics(
    language: String,
    force_refresh: bool,
) -> Result<NewCosmeticsResponse, String> {
    fortnite_api::fetch_new_cosmetics(&language, force_refresh).await
}

#[tauri::command]
async fn get_catalog(language: String, force_refresh: bool) -> Result<CatalogResponse, String> {
    fortnite_api::fetch_br_catalog(&language, force_refresh).await
}

#[tauri::command]
async fn get_locker_items(language: String, ids: Vec<String>) -> Result<Vec<CosmeticItem>, String> {
    fortnite_api::fetch_cosmetics_by_ids(&language, &ids).await
}

#[tauri::command]
async fn query_catalog_page(
    params: CatalogQueryParams,
    owned_ids: Vec<String>,
    wishlist_ids: Vec<String>,
) -> Result<CatalogPageResponse, String> {
    fortnite_api::query_catalog_page(params, &owned_ids, &wishlist_ids).await
}

#[tauri::command]
async fn get_cosmetic_by_id(language: String, id: String) -> Result<Option<CosmeticItem>, String> {
    fortnite_api::get_cosmetic_by_id(&language, &id).await
}

#[tauri::command]
async fn get_epic_full_dashboard(
    language: String,
    force_refresh: bool,
) -> Result<EpicFullDashboard, String> {
    epic_profile::fetch_full_epic_dashboard(&language, force_refresh).await
}

#[tauri::command]
async fn equip_combo_in_fortnite(
    outfit_id: Option<String>,
    backpack_id: Option<String>,
    pickaxe_id: Option<String>,
    glider_id: Option<String>,
    wrap_id: Option<String>,
    shoe_id: Option<String>,
    contrail_id: Option<String>,
    outfit_variants: Option<Vec<EquipVariantChoice>>,
) -> Result<String, String> {
    epic_profile::equip_combo_in_fortnite(
        outfit_id,
        backpack_id,
        pickaxe_id,
        glider_id,
        wrap_id,
        shoe_id,
        contrail_id,
        outfit_variants,
    )
    .await
}

#[tauri::command]
async fn lookup_player_profile(
    account_id: Option<String>,
    display_name: Option<String>,
) -> Result<FriendComparisonProfile, String> {
    epic_profile::lookup_player_profile(account_id, display_name).await
}

#[tauri::command]
async fn get_fortnite_calendar(force_refresh: bool) -> Result<FortniteCalendarPayload, String> {
    epic_profile::fetch_fortnite_calendar(force_refresh).await
}

#[tauri::command]
async fn copy_png_to_clipboard(
    png_bytes: Option<Vec<u8>>,
    png_base64: Option<String>,
) -> Result<(), String> {
    let bytes = if let Some(raw) = png_bytes.filter(|b| !b.is_empty()) {
        raw
    } else if let Some(b64_str) = png_base64 {
        let raw_b64 = b64_str
            .strip_prefix("data:image/png;base64,")
            .unwrap_or(&b64_str)
            .trim();
        base64::engine::general_purpose::STANDARD
            .decode(raw_b64)
            .map_err(|e| format!("Invalid PNG base64: {e}"))?
    } else {
        return Err("Empty PNG payload".to_string());
    };

    tokio::task::spawn_blocking(move || -> Result<(), String> {
        #[cfg(target_os = "linux")]
        {
            use std::io::Write;
            use std::process::Stdio;
            let write_to_cmd = |program: &str, args: &[&str]| -> bool {
                let Ok(mut child) = Command::new(program)
                    .args(args)
                    .stdin(Stdio::piped())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                else {
                    return false;
                };
                if let Some(mut stdin) = child.stdin.take() {
                    if stdin.write_all(&bytes).is_err() {
                        return false;
                    }
                }
                child.wait().map(|s| s.success()).unwrap_or(false)
            };

            if std::env::var_os("WAYLAND_DISPLAY").is_some()
                && write_to_cmd("wl-copy", &["--type", "image/png"])
            {
                return Ok(());
            }
            if write_to_cmd("xclip", &["-selection", "clipboard", "-t", "image/png", "-i"]) {
                return Ok(());
            }
            Err("Clipboard CLI unavailable".to_string())
        }
        #[cfg(not(target_os = "linux"))]
        {
            let _ = bytes;
            Err("Use web clipboard fallback".to_string())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_sac_code(slug: String) -> Result<String, String> {
    epic_profile::set_support_a_creator(&slug).await
}

#[tauri::command]
async fn purchase_shop_cosmetic(cosmetic_id: String, expected_price: i64) -> Result<i64, String> {
    epic_profile::purchase_shop_cosmetic(&cosmetic_id, expected_price).await
}

#[tauri::command]
async fn get_jam_tracks(
    language: String,
    owned_ids: Vec<String>,
) -> Result<Vec<JamTrackItem>, String> {
    fortnite_extra::fetch_jam_tracks(&language, &owned_ids).await
}

#[tauri::command]
async fn get_car_cosmetics(
    language: String,
    owned_ids: Vec<String>,
) -> Result<Vec<CarCosmeticItem>, String> {
    fortnite_extra::fetch_car_cosmetics(&language, &owned_ids).await
}

#[tauri::command]
async fn get_island_and_news(
    language: String,
    force_refresh: bool,
) -> Result<IslandNewsPayload, String> {
    fortnite_extra::fetch_island_and_news(&language, force_refresh).await
}

static ICON_NET_SEM: OnceLock<Semaphore> = OnceLock::new();

fn icon_net_sem() -> &'static Semaphore {
    ICON_NET_SEM.get_or_init(|| Semaphore::new(10))
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn detect_image_mime(bytes: &[u8]) -> &'static str {
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 {
        "image/jpeg"
    } else {
        "image/png"
    }
}

fn spawn_background_icon_prewarmer() {
    tauri::async_runtime::spawn(async move {
        // Step 1: Quietly warm the in-memory search index 1.2s after window launch
        tokio::time::sleep(std::time::Duration::from_millis(1200)).await;
        let Ok(state) = storage::load_user_state() else {
            return;
        };
        let lang = state.settings.language;
        fortnite_api::warm_indexed_catalog(&lang).await;

        // Step 2: Wait until startup interactions settle (5.5s), then gently cache missing thumbnails
        tokio::time::sleep(std::time::Duration::from_millis(4300)).await;
        let mut jobs: Vec<(String, String)> = Vec::new();

        if let Ok(shop) = fortnite_api::fetch_shop(&lang, false).await {
            for entry in shop.items.iter().take(180) {
                if let Some(u) = entry
                    .item
                    .small_icon
                    .clone()
                    .or_else(|| entry.item.icon.clone())
                {
                    if let Ok(p) = fortnite_api::cached_icon_path(&entry.item.id, &u) {
                        if !p.exists() {
                            jobs.push((entry.item.id.clone(), u));
                        }
                    }
                }
            }
        }

        if !state.locker_ids.is_empty() {
            if let Ok(locker) = fortnite_api::fetch_cosmetics_by_ids(&lang, &state.locker_ids).await
            {
                for item in locker {
                    if let Some(u) = item.small_icon.clone().or_else(|| item.icon.clone()) {
                        if let Ok(p) = fortnite_api::cached_icon_path(&item.id, &u) {
                            if !p.exists() {
                                jobs.push((item.id, u));
                            }
                        }
                    }
                }
            }
        }

        for (id, url) in jobs {
            let _ = fortnite_api::fetch_icon_cached(&id, &url).await;
            tokio::time::sleep(std::time::Duration::from_millis(65)).await;
        }

        // Enforce 350 MB LRU cap on local icon disk cache
        let _ = tokio::task::spawn_blocking(|| {
            fortnite_api::prune_icons_cache(350 * 1024 * 1024);
        })
        .await;
    });
}

#[tauri::command]
async fn extract_palettes(items: Vec<PaletteRequestItem>) -> Result<PaletteMap, String> {
    palette::extract_palettes_batch(items).await
}

#[tauri::command]
async fn load_all_cached_palettes() -> Result<PaletteMap, String> {
    tokio::task::spawn_blocking(storage::load_palettes)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_shop_history() -> Result<Vec<ShopHistoryDay>, String> {
    tokio::task::spawn_blocking(shop_history::load_shop_history)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn precompute_locker_palettes(
    language: String,
    owned_ids: Vec<String>,
) -> Result<PalettePrecomputeReport, String> {
    palette::precompute_locker_palettes(&language, &owned_ids).await
}

#[tauri::command]
async fn compute_shop_matches(
    shop_items: Vec<ShopItem>,
    locker_outfits: Vec<CosmeticItem>,
    owned_ids: Vec<String>,
) -> Result<Vec<ShopLockerMatchDto>, String> {
    tokio::task::spawn_blocking(move || {
        let palettes = storage::load_palettes().unwrap_or_default();
        let owned_set: std::collections::HashSet<String> = owned_ids.into_iter().collect();
        Ok(color_match::compute_shop_matches_dto(
            &shop_items,
            &locker_outfits,
            &owned_set,
            &palettes,
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn fetch_image_data_url(id: String, url: String) -> Result<String, String> {
    let path = fortnite_api::fetch_icon_cached(&id, &url).await?;
    tokio::task::spawn_blocking(move || {
        let bytes = fs::read(&path).map_err(|e| e.to_string())?;
        let mime = detect_image_mime(&bytes);
        let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
        Ok(format!("data:{mime};base64,{b64}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn toggle_native_desktop_widget(
    runtime: State<'_, AppRuntimeState>,
    enable: bool,
) -> Result<bool, String> {
    let running_pids = tokio::task::spawn_blocking(find_running_desktop_widget_pids)
        .await
        .unwrap_or_default();

    let mut guard = runtime
        .desktop_widget_child
        .lock()
        .map_err(|_| "Mutex poisoned".to_string())?;

    if !enable {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        for pid in running_pids {
            let _ = Command::new("kill").arg(pid.to_string()).status();
        }
        return Ok(false);
    }

    if let Some(ref mut child) = *guard {
        if let Ok(None) = child.try_wait() {
            return Ok(true);
        } else {
            *guard = None;
        }
    }

    if !running_pids.is_empty() {
        return Ok(true);
    }

    let bin = find_desktop_widget_binary().ok_or_else(|| {
        "vaultpulse-desktop binary not found. Build crates/vaultpulse-desktop first.".to_string()
    })?;
    let child = Command::new(bin)
        .spawn()
        .map_err(|e| format!("Failed to launch native desktop widget: {e}"))?;
    *guard = Some(child);
    Ok(true)
}

#[tauri::command]
async fn is_native_desktop_widget_running(
    runtime: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    if let Ok(mut guard) = runtime.desktop_widget_child.lock() {
        if let Some(ref mut child) = *guard {
            if let Ok(None) = child.try_wait() {
                return Ok(true);
            }
            *guard = None;
        }
    }
    let pids = tokio::task::spawn_blocking(find_running_desktop_widget_pids)
        .await
        .unwrap_or_default();
    Ok(!pids.is_empty())
}

#[tauri::command]
fn get_startup_command(runtime: State<'_, AppRuntimeState>) -> Option<IpcCommand> {
    if runtime.startup_cmd_consumed.swap(true, Ordering::Relaxed) {
        return None;
    }
    let args: Vec<String> = std::env::args().collect();
    let mut item_id: Option<String> = None;
    let mut tab: Option<String> = None;
    let mut i = 1;
    while i < args.len() {
        if args[i] == "--inspect" && i + 1 < args.len() {
            item_id = Some(args[i + 1].clone());
            i += 2;
            continue;
        }
        if args[i] == "--tab" && i + 1 < args.len() {
            tab = Some(args[i + 1].clone());
            i += 2;
            continue;
        }
        i += 1;
    }
    if item_id.is_some() || tab.is_some() {
        Some(IpcCommand {
            action: "open_combo".to_string(),
            item_id,
            tab,
        })
    } else {
        None
    }
}

#[tauri::command]
async fn load_user_state(
    app: AppHandle,
    runtime: State<'_, AppRuntimeState>,
) -> Result<UserState, String> {
    let mut state = tokio::task::spawn_blocking(storage::load_user_state)
        .await
        .map_err(|e| e.to_string())??;
    if let Ok(enabled) = app.autolaunch().is_enabled() {
        state.settings.autostart = enabled;
    }
    runtime
        .close_to_tray
        .store(state.settings.close_to_tray, Ordering::Relaxed);
    runtime
        .always_on_top
        .store(state.settings.always_on_top, Ordering::Relaxed);
    Ok(state)
}

#[tauri::command]
async fn save_user_state(
    runtime: State<'_, AppRuntimeState>,
    state: UserState,
) -> Result<(), String> {
    runtime
        .close_to_tray
        .store(state.settings.close_to_tray, Ordering::Relaxed);
    runtime
        .always_on_top
        .store(state.settings.always_on_top, Ordering::Relaxed);
    tokio::task::spawn_blocking(move || storage::save_user_state(&state))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_window_mode(app: AppHandle, mode: String) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    apply_window_mode(&window, &mode)
}

#[tauri::command]
fn set_always_on_top(
    app: AppHandle,
    runtime: State<'_, AppRuntimeState>,
    pinned: bool,
) -> Result<(), String> {
    runtime.always_on_top.store(pinned, Ordering::Relaxed);
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    let in_widget = runtime.in_widget_mode.load(Ordering::Relaxed);
    if in_widget {
        window.set_always_on_top(pinned).map_err(|e| e.to_string())?;
        #[cfg(target_os = "windows")]
        configure_win32_widget_style(&window, true, pinned);
    }
    Ok(())
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    window.hide().map_err(|e| e.to_string())
}

#[tauri::command]
fn quit_app(app: AppHandle, runtime: State<'_, AppRuntimeState>) {
    runtime.is_quitting.store(true, Ordering::Relaxed);
    if let Ok(mut guard) = runtime.desktop_widget_child.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
        }
    }
    app.exit(0);
}

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let launcher = app.autolaunch();
    if enabled {
        launcher
            .enable()
            .map_err(|e| format!("Failed to enable autostart: {e}"))?;
    } else {
        launcher
            .disable()
            .map_err(|e| format!("Failed to disable autostart: {e}"))?;
    }
    launcher.is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn send_desktop_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_platform_info() -> PlatformInfo {
    let os = std::env::consts::OS.to_string();
    let is_wayland = std::env::var("WAYLAND_DISPLAY").is_ok()
        || std::env::var("XDG_SESSION_TYPE")
            .map(|v| v.eq_ignore_ascii_case("wayland"))
            .unwrap_or(false);
    let is_hyprland = std::env::var("HYPRLAND_INSTANCE_SIGNATURE").is_ok();
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_else(|_| os.clone());
    let desktop_widget_available =
        cfg!(target_os = "linux") && is_wayland && find_desktop_widget_binary().is_some();

    PlatformInfo {
        os,
        is_wayland,
        is_hyprland,
        desktop,
        desktop_widget_available,
    }
}

#[cfg(target_os = "linux")]
fn handle_ipc_line(app: &AppHandle, line: &str) {
    if line.len() > 2048 {
        return;
    }
    if let Ok(cmd) = serde_json::from_str::<IpcCommand>(line) {
        if let Some(win) = app.get_webview_window("main") {
            let _ = apply_window_mode(&win, "hub");
        }
        let _ = app.emit("desktop-widget:command", cmd);
    }
}

fn spawn_ipc_listener(app: AppHandle) {
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
    }

    #[cfg(target_os = "linux")]
    {
        let app_unix = app.clone();
        tauri::async_runtime::spawn(async move {
            use std::os::unix::fs::PermissionsExt;
            let Some(sock_path) = storage::studio_ipc_socket_path() else {
                return;
            };
            let _ = fs::remove_file(&sock_path);
            let Ok(listener) = tokio::net::UnixListener::bind(&sock_path) else {
                return;
            };
            let _ = fs::set_permissions(&sock_path, fs::Permissions::from_mode(0o600));
            while let Ok((stream, _)) = listener.accept().await {
                let app_clone = app_unix.clone();
                tauri::async_runtime::spawn(async move {
                    let mut reader = BufReader::new(stream.take(4096)).lines();
                    if let Ok(Some(line)) = reader.next_line().await {
                        handle_ipc_line(&app_clone, &line);
                    }
                });
            }
        });

        tauri::async_runtime::spawn(async move {
            let Ok(listener) = TcpListener::bind(storage::STUDIO_IPC_ADDR).await else {
                return;
            };
            while let Ok((stream, _)) = listener.accept().await {
                let app_clone = app.clone();
                tauri::async_runtime::spawn(async move {
                    let mut reader = BufReader::new(stream.take(4096)).lines();
                    if let Ok(Some(line)) = reader.next_line().await {
                        handle_ipc_line(&app_clone, &line);
                    }
                });
            }
        });
    }
}

pub fn run() {
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("vpimg", move |_ctx, request, responder| {
            let query = request.uri().query().unwrap_or("").to_string();
            tauri::async_runtime::spawn(async move {
                let mut id = String::from("icon");
                let mut target_url = String::new();
                for pair in query.split('&') {
                    if let Some((k, v)) = pair.split_once('=') {
                        if k == "id" {
                            id = percent_decode(v);
                        } else if k == "u" {
                            target_url = percent_decode(v);
                        }
                    }
                }

                if target_url.is_empty() {
                    if let Ok(resp) = tauri::http::Response::builder()
                        .status(400)
                        .body(Vec::new())
                    {
                        responder.respond(resp);
                    }
                    return;
                }

                // Fast NVMe disk hit path (0 network semaphore wait!)
                let cached_path = fortnite_api::cached_icon_path(&id, &target_url).ok();
                let disk_bytes = if let Some(ref p) = cached_path {
                    if p.exists() {
                        let p_clone = p.clone();
                        tokio::task::spawn_blocking(move || fs::read(p_clone).ok())
                            .await
                            .ok()
                            .flatten()
                    } else {
                        None
                    }
                } else {
                    None
                };

                let bytes_opt = if let Some(b) = disk_bytes {
                    Some(b)
                } else {
                    let _permit = icon_net_sem().acquire().await.ok();
                    if let Ok(path) = fortnite_api::fetch_icon_cached(&id, &target_url).await {
                        tokio::task::spawn_blocking(move || fs::read(path).ok())
                            .await
                            .ok()
                            .flatten()
                    } else {
                        None
                    }
                };

                match bytes_opt {
                    Some(bytes) => {
                        let mime = detect_image_mime(&bytes);
                        if let Ok(resp) = tauri::http::Response::builder()
                            .status(200)
                            .header("Content-Type", mime)
                            .header("Cache-Control", "public, max-age=31536000, immutable")
                            .header("Access-Control-Allow-Origin", "*")
                            .body(bytes)
                        {
                            responder.respond(resp);
                        }
                    }
                    None => {
                        if let Ok(resp) = tauri::http::Response::builder()
                            .status(404)
                            .body(Vec::new())
                        {
                            responder.respond(resp);
                        }
                    }
                }
            });
        })
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_notification::init())
        .manage(AppRuntimeState {
            close_to_tray: AtomicBool::new(true),
            always_on_top: AtomicBool::new(true),
            in_widget_mode: AtomicBool::new(false),
            is_quitting: AtomicBool::new(false),
            desktop_widget_child: Mutex::new(None),
            startup_cmd_consumed: AtomicBool::new(false),
        })
        .setup(|app| {
            let saved = storage::load_user_state().unwrap_or_default();
            if let Some(runtime) = app.try_state::<AppRuntimeState>() {
                runtime
                    .close_to_tray
                    .store(saved.settings.close_to_tray, Ordering::Relaxed);
                runtime
                    .always_on_top
                    .store(saved.settings.always_on_top, Ordering::Relaxed);

                // On Linux Wayland, automatically launch the 100% Native GTK4 wlr-layer-shell Desktop Wallpaper Widget if not already running from OS boot!
                if cfg!(target_os = "linux")
                    && std::env::var("WAYLAND_DISPLAY").is_ok()
                    && find_running_desktop_widget_pids().is_empty()
                {
                    if let Some(bin) = find_desktop_widget_binary() {
                        if let Ok(child) = Command::new(bin).spawn() {
                            if let Ok(mut guard) = runtime.desktop_widget_child.lock() {
                                *guard = Some(child);
                            }
                        }
                    }
                }
            }

            spawn_ipc_listener(app.handle().clone());
            spawn_background_icon_prewarmer();

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_always_on_top(saved.settings.always_on_top);
                let is_autostart = std::env::args().any(|a| a == "--autostart");

                if is_autostart && saved.settings.start_mode == "tray" {
                    let _ = window.hide();
                } else if saved.settings.start_mode == "widget" {
                    let _ = apply_window_mode(&window, "widget");
                } else {
                    let _ = apply_window_mode(&window, "hub");
                }
            }

            let is_ru = saved.settings.language.eq_ignore_ascii_case("ru");
            let open_widget = MenuItem::with_id(
                app,
                "open_widget",
                if is_ru {
                    "Мини-оверлей (Виджет)"
                } else {
                    "Compact Overlay Widget"
                },
                true,
                None::<&str>,
            )?;
            let open_combo = MenuItem::with_id(
                app,
                "open_combo",
                if is_ru { "Открыть шкафчик" } else { "Open Locker" },
                true,
                None::<&str>,
            )?;
            let open_shop = MenuItem::with_id(
                app,
                "open_shop",
                if is_ru { "Магазин предметов" } else { "Open Item Shop" },
                true,
                None::<&str>,
            )?;
            let refresh_shop = MenuItem::with_id(
                app,
                "refresh_shop",
                if is_ru { "Обновить данные" } else { "Refresh Data" },
                true,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(
                app,
                "quit",
                if is_ru { "Выйти из DripKit" } else { "Quit DripKit" },
                true,
                None::<&str>,
            )?;
            let menu = Menu::with_items(
                app,
                &[&open_widget, &open_combo, &open_shop, &refresh_shop, &quit],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("DripKit — Fortnite Locker & Shop")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open_widget" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = apply_window_mode(&win, "widget");
                            let _ = app.emit("tray:set-mode", "widget");
                        }
                    }
                    "open_combo" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = apply_window_mode(&win, "hub");
                            let _ = app.emit("tray:set-mode", "hub");
                            let _ = app.emit(
                                "desktop-widget:command",
                                IpcCommand {
                                    action: "open_combo".to_string(),
                                    item_id: None,
                                    tab: Some("combo".to_string()),
                                },
                            );
                        }
                    }
                    "open_shop" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = apply_window_mode(&win, "hub");
                            let _ = app.emit("tray:set-mode", "hub");
                        }
                    }
                    "refresh_shop" => {
                        let _ = app.emit("tray:refresh", ());
                    }
                    "quit" => {
                        if let Some(rt) = app.try_state::<AppRuntimeState>() {
                            rt.is_quitting.store(true, Ordering::Relaxed);
                            if let Ok(mut guard) = rt.desktop_widget_child.lock() {
                                if let Some(mut child) = guard.take() {
                                    let _ = child.kill();
                                }
                            }
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) {
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app);

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                if let Some(rt) = app.try_state::<AppRuntimeState>() {
                    if !rt.is_quitting.load(Ordering::Relaxed)
                        && rt.close_to_tray.load(Ordering::Relaxed)
                    {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_external_url,
            epic_open_login_window,
            epic_open_auth_code_page,
            epic_login_with_auth_code,
            epic_start_device_login,
            epic_poll_device_login,
            epic_resync_locker,
            epic_logout,
            get_shop,
            get_new_cosmetics,
            get_catalog,
            get_locker_items,
            query_catalog_page,
            get_cosmetic_by_id,
            get_epic_full_dashboard,
            equip_combo_in_fortnite,
            lookup_player_profile,
            get_fortnite_calendar,
            copy_png_to_clipboard,
            set_sac_code,
            purchase_shop_cosmetic,
            get_jam_tracks,
            get_car_cosmetics,
            get_island_and_news,
            extract_palettes,
            load_all_cached_palettes,
            get_shop_history,
            precompute_locker_palettes,
            compute_shop_matches,
            fetch_image_data_url,
            toggle_native_desktop_widget,
            is_native_desktop_widget_running,
            get_startup_command,
            load_user_state,
            save_user_state,
            set_window_mode,
            set_always_on_top,
            hide_to_tray,
            quit_app,
            set_autostart,
            send_desktop_notification,
            get_platform_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DripKit");
}

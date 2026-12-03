#[cfg(not(target_os = "linux"))]
fn main() {
    println!("On Windows, DripKit pins natively via Win32 HWND_BOTTOM inside the main binary.");
}

#[cfg(target_os = "linux")]
mod linux_widget {
    use chrono::{Datelike, Timelike, Utc};
    use gtk4::gdk;
    use gtk4::glib;
    use gtk4::prelude::*;
    use gtk4::{
        Align, Application, ApplicationWindow, Box as GtkBox, Button, CssProvider, GestureClick,
        Label, Orientation, Picture, PolicyType, ScrolledWindow,
    };
    use gtk4_layer_shell::{Edge, KeyboardMode, Layer, LayerShell};
    use std::cell::RefCell;
    use std::collections::{HashMap, HashSet};
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::os::unix::net::UnixStream;
    use std::path::PathBuf;
    use std::process::Command;
    use std::rc::Rc;
    use std::sync::mpsc;
    use std::time::Duration;
    use vaultpulse_core::color_match::{top_shop_matches_for_locker, NativeShopMatch};
    use vaultpulse_core::fortnite_api;
    use vaultpulse_core::models::{
        CosmeticItem, IpcCommand, NewCosmeticsResponse, ShopItem, ShopResponse, UserState,
    };
    use vaultpulse_core::storage::{self, STUDIO_IPC_ADDR};

    const APP_ID: &str = "dev.vaultpulse.desktop";

    const WIDGET_CSS: &str = r#"
        window.vp-window {
            background-color: transparent;
        }
        .vp-root {
            background-image: linear-gradient(170deg, rgba(16, 19, 26, 0.92), rgba(11, 14, 20, 0.95));
            border: 1px solid rgba(0, 229, 255, 0.28);
            border-radius: 16px;
            padding: 12px;
            color: #f0f3f8;
        }
        .vp-header {
            padding-bottom: 8px;
            border-bottom: 1px solid rgba(40, 48, 64, 0.85);
        }
        .vp-brand {
            font-weight: 900;
            font-size: 13px;
            letter-spacing: 0.9px;
            color: #ffffff;
        }
        .vp-sub {
            font-size: 10px;
            color: #94a3b8;
        }
        .vp-sub-synced {
            font-size: 10px;
            font-weight: 700;
            color: #00e676;
        }
        .vp-timer {
            background-color: rgba(0, 229, 255, 0.14);
            border: 1px solid rgba(0, 229, 255, 0.42);
            border-radius: 7px;
            padding: 2px 7px;
            font-family: monospace;
            font-weight: 800;
            font-size: 11px;
            color: #00e5ff;
        }
        button.vp-btn {
            background-image: none;
            background-color: rgba(22, 27, 36, 0.92);
            border: 1px solid rgba(59, 70, 92, 0.65);
            border-radius: 8px;
            padding: 4px 8px;
            color: #e2e8f0;
            font-size: 11px;
            font-weight: 700;
        }
        button.vp-btn:hover {
            background-color: rgba(30, 38, 54, 0.98);
            border-color: rgba(0, 229, 255, 0.65);
        }
        button.vp-btn-hub {
            background-image: linear-gradient(90deg, #ff7b1c, #ec4899);
            border: 1px solid rgba(255, 123, 28, 0.65);
            border-radius: 8px;
            padding: 5px 10px;
            color: #ffffff;
            font-size: 11px;
            font-weight: 800;
        }
        button.vp-btn-hub:hover {
            border-color: #ffffff;
        }
        .vp-kpi {
            background-color: rgba(22, 27, 36, 0.88);
            border: 1px solid rgba(40, 48, 64, 0.90);
            border-radius: 10px;
            padding: 6px 8px;
        }
        .vp-kpi-label {
            font-size: 10px;
            color: #94a3b8;
        }
        .vp-kpi-val {
            font-size: 14px;
            font-weight: 900;
            color: #f8fafc;
        }
        .vp-kpi-flame { color: #ff7b1c; }
        .vp-kpi-cyan { color: #00e5ff; }
        .vp-kpi-good { color: #00e676; }
        button.vp-tab {
            background-image: none;
            background-color: rgba(16, 19, 26, 0.85);
            border: 1px solid rgba(40, 48, 64, 0.85);
            border-radius: 8px;
            padding: 5px 6px;
            font-size: 10px;
            font-weight: 800;
            color: #94a3b8;
        }
        button.vp-tab:hover {
            color: #ffffff;
            border-color: rgba(59, 70, 92, 0.95);
        }
        button.vp-tab-active {
            background-color: rgba(22, 27, 36, 0.98);
            border-color: rgba(0, 229, 255, 0.70);
            color: #00e5ff;
        }
        .vp-row {
            background-color: rgba(22, 27, 36, 0.88);
            border: 1px solid rgba(40, 48, 64, 0.85);
            border-radius: 11px;
            padding: 7px 9px;
        }
        .vp-row:hover {
            background-color: rgba(29, 36, 50, 0.96);
            border-color: rgba(0, 229, 255, 0.60);
        }
        .vp-thumb-box {
            background-color: rgba(11, 14, 20, 0.92);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 8px;
            min-width: 44px;
            min-height: 44px;
        }
        .vp-item-name {
            font-size: 12px;
            font-weight: 800;
            color: #f0f3f8;
        }
        .vp-item-match {
            font-size: 10px;
            font-weight: 700;
            color: #00e676;
        }
        .vp-badge-og {
            background-color: rgba(255, 110, 0, 0.22);
            border: 1px solid rgba(255, 123, 28, 0.60);
            border-radius: 6px;
            padding: 1px 6px;
            font-size: 10px;
            font-weight: 800;
            color: #ffb37c;
        }
        .vp-badge-rare {
            background-color: rgba(236, 72, 153, 0.20);
            border: 1px solid rgba(236, 72, 153, 0.50);
            border-radius: 6px;
            padding: 1px 6px;
            font-size: 10px;
            font-weight: 800;
            color: #fbcfe8;
        }
        .vp-badge-new {
            background-color: rgba(0, 229, 255, 0.18);
            border: 1px solid rgba(0, 229, 255, 0.50);
            border-radius: 6px;
            padding: 1px 6px;
            font-size: 10px;
            font-weight: 800;
            color: #a5f3fc;
        }
        .vp-badge-good {
            background-color: rgba(0, 230, 118, 0.20);
            border: 1px solid rgba(0, 230, 118, 0.55);
            border-radius: 6px;
            padding: 1px 6px;
            font-size: 10px;
            font-weight: 800;
            color: #6ee7b7;
        }
        .vp-price {
            font-family: monospace;
            font-size: 11px;
            font-weight: 800;
            color: #00e5ff;
        }
        .vp-wishlist-alert {
            background-image: linear-gradient(90deg, rgba(255, 123, 28, 0.22), rgba(236, 72, 153, 0.22));
            border: 1px solid rgba(255, 123, 28, 0.55);
            border-radius: 10px;
            padding: 6px 10px;
            font-size: 11px;
            font-weight: 800;
            color: #ffd8b8;
        }
    "#;

    enum WorkerMsg {
        DataLoaded {
            shop: Result<ShopResponse, String>,
            new_items: Result<NewCosmeticsResponse, String>,
            matches: Vec<NativeShopMatch>,
            state: UserState,
        },
        IconReady {
            item_id: String,
            path: PathBuf,
        },
    }

    #[derive(Clone, Copy, PartialEq, Eq)]
    enum TabMode {
        RareShop,
        NewPatch,
        LockerMatches,
        Wishlist,
    }

    struct UiState {
        tab: TabMode,
        lang: String,
        shop: Option<ShopResponse>,
        new_items: Option<NewCosmeticsResponse>,
        matches: Vec<NativeShopMatch>,
        user_state: UserState,
        icon_paths: HashMap<String, PathBuf>,
        fetching: bool,
    }

    /// Checks Hyprland's IPC socket to detect if another fullscreen Layer::Bottom surface
    /// (such as Quickshell `ryoku-widgets` starting later during OS boot!) mapped ON TOP of
    /// `vaultpulse-desktop` and is swallowing mouse clicks.
    fn is_buried_on_hyprland_bottom_layer() -> bool {
        let Ok(sig) = std::env::var("HYPRLAND_INSTANCE_SIGNATURE") else {
            return false;
        };
        let rt_dir = std::env::var("XDG_RUNTIME_DIR").unwrap_or_else(|_| "/run/user/1000".into());
        let sock_path = format!("{rt_dir}/hypr/{sig}/.socket.sock");
        let Ok(mut stream) = UnixStream::connect(sock_path) else {
            return false;
        };
        let _ = stream.set_read_timeout(Some(Duration::from_millis(150)));
        let _ = stream.set_write_timeout(Some(Duration::from_millis(150)));
        if stream.write_all(b"layers").is_err() {
            return false;
        }
        let mut out = String::new();
        let _ = stream.read_to_string(&mut out);

        let mut in_bottom = false;
        let mut bottom_namespaces: Vec<&str> = Vec::new();
        for line in out.lines() {
            if line.contains("Layer level 1 (bottom):") {
                in_bottom = true;
                continue;
            }
            if in_bottom && line.contains("Layer level ") {
                in_bottom = false;
            }
            if in_bottom {
                if let Some(rest) = line.split("namespace: ").nth(1) {
                    let ns = rest.split(',').next().unwrap_or("").trim();
                    if !ns.is_empty() {
                        bottom_namespaces.push(ns);
                    }
                }
            }
        }

        bottom_namespaces.contains(&"vaultpulse-desktop")
            && bottom_namespaces.last().copied() != Some("vaultpulse-desktop")
    }

    fn format_countdown_utc() -> String {
        let now = Utc::now();
        let secs_today = now.num_seconds_from_midnight() as i64;
        let rem = (86_400 - secs_today).max(0);
        let h = rem / 3600;
        let m = (rem % 3600) / 60;
        let s = rem % 60;
        format!("{h:02}:{m:02}:{s:02}")
    }

    fn open_in_studio(item_id: Option<String>, tab: &str) {
        let cmd = IpcCommand {
            action: "open_combo".to_string(),
            item_id: item_id.clone(),
            tab: Some(tab.to_string()),
        };

        if let Some(sock_path) = storage::studio_ipc_socket_path() {
            if let Ok(mut ustream) = UnixStream::connect(&sock_path) {
                if let Ok(line) = serde_json::to_string(&cmd) {
                    let _ = writeln!(ustream, "{line}");
                    return;
                }
            }
        }

        if let Ok(mut stream) = TcpStream::connect_timeout(
            &STUDIO_IPC_ADDR.parse().unwrap(),
            Duration::from_millis(250),
        ) {
            if let Ok(line) = serde_json::to_string(&cmd) {
                let _ = writeln!(stream, "{line}");
                return;
            }
        }

        let mut candidates: Vec<PathBuf> = Vec::new();
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                candidates.push(dir.join("vaultpulse"));
                // Dev workspace layout: <repo>/crates/vaultpulse-desktop/target/{debug,release}/vaultpulse-desktop
                if let Some(repo_root) = dir
                    .parent()
                    .and_then(|p| p.parent())
                    .and_then(|p| p.parent())
                    .and_then(|p| p.parent())
                {
                    candidates.push(repo_root.join("src-tauri/target/release/vaultpulse"));
                    candidates.push(repo_root.join("src-tauri/target/debug/vaultpulse"));
                }
            }
        }
        candidates.push(PathBuf::from("/usr/bin/vaultpulse"));
        candidates.push(PathBuf::from("/usr/local/bin/vaultpulse"));

        let program = candidates
            .into_iter()
            .find(|p| p.exists())
            .unwrap_or_else(|| PathBuf::from("vaultpulse"));
        let mut c = Command::new(program);
        if let Some(ref id) = item_id {
            c.arg("--inspect").arg(id);
        }
        c.arg("--tab").arg(tab);
        let _ = c.spawn();
    }

    fn spawn_fetch(tx: mpsc::Sender<WorkerMsg>, lang: String, force: bool) {
        std::thread::spawn(move || {
            let rt = match tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
            {
                Ok(rt) => rt,
                Err(e) => {
                    let _ = tx.send(WorkerMsg::DataLoaded {
                        shop: Err(format!("Runtime init failed: {e}")),
                        new_items: Err(format!("Runtime init failed: {e}")),
                        matches: Vec::new(),
                        state: UserState::default(),
                    });
                    return;
                }
            };

            rt.block_on(async move {
                let state = storage::load_user_state().unwrap_or_default();
                let palettes = storage::load_palettes().unwrap_or_default();
                let shop = fortnite_api::fetch_shop(&lang, force).await;
                let new_items = fortnite_api::fetch_new_cosmetics(&lang, force).await;

                // Compute matches against user's synced Epic Locker right in native Rust!
                let mut matches = Vec::new();
                if let Ok(ref s) = shop {
                    if !state.locker_ids.is_empty() {
                        let owned_set: HashSet<String> =
                            state.locker_ids.iter().cloned().collect();
                        let mut locker_outfits: Vec<CosmeticItem> = Vec::new();
                        if let Ok(cat) = fortnite_api::fetch_br_catalog_arc(&lang, false).await {
                            for c in &cat.items {
                                if c.item_type == "outfit" && owned_set.contains(&c.id) {
                                    locker_outfits.push(c.clone());
                                }
                            }
                        }
                        matches = top_shop_matches_for_locker(
                            &s.items,
                            &locker_outfits,
                            &owned_set,
                            &palettes,
                        );
                    }
                }

                let mut icon_jobs: Vec<(String, String)> = Vec::new();
                if let Ok(ref s) = shop {
                    for entry in s.items.iter().take(30) {
                        if let Some(u) = entry
                            .item
                            .small_icon
                            .clone()
                            .or_else(|| entry.item.icon.clone())
                        {
                            icon_jobs.push((entry.item.id.clone(), u));
                        }
                    }
                }
                for m in matches.iter().take(20) {
                    if let Some(u) = m
                        .shop_item
                        .item
                        .small_icon
                        .clone()
                        .or_else(|| m.shop_item.item.icon.clone())
                    {
                        icon_jobs.push((m.shop_item.item.id.clone(), u));
                    }
                }
                if let Ok(ref n) = new_items {
                    for item in n.items.iter().take(24) {
                        if let Some(u) = item.small_icon.clone().or_else(|| item.icon.clone()) {
                            icon_jobs.push((item.id.clone(), u));
                        }
                    }
                }

                let _ = tx.send(WorkerMsg::DataLoaded {
                    shop,
                    new_items,
                    matches,
                    state,
                });

                for (id, url) in icon_jobs {
                    if let Ok(path) = fortnite_api::fetch_icon_cached(&id, &url).await {
                        let _ = tx.send(WorkerMsg::IconReady { item_id: id, path });
                    }
                }
            });
        });
    }

    fn build_item_row(
        item: &CosmeticItem,
        shop_entry: Option<&ShopItem>,
        is_new_patch: bool,
        match_info: Option<(u8, &str)>,
        lang: &str,
        icon_path: Option<&PathBuf>,
    ) -> GtkBox {
        let row = GtkBox::new(Orientation::Horizontal, 10);
        row.add_css_class("vp-row");

        let thumb_box = GtkBox::new(Orientation::Vertical, 0);
        thumb_box.add_css_class("vp-thumb-box");
        thumb_box.set_valign(Align::Center);

        let pic = Picture::new();
        pic.set_size_request(42, 42);
        if let Some(p) = icon_path {
            if let Ok(tex) = gdk::Texture::from_file(&gtk4::gio::File::for_path(p)) {
                pic.set_paintable(Some(&tex));
            }
        }
        thumb_box.append(&pic);
        row.append(&thumb_box);

        let info_col = GtkBox::new(Orientation::Vertical, 2);
        info_col.set_hexpand(true);
        info_col.set_valign(Align::Center);

        let title = Label::new(Some(&item.name));
        title.add_css_class("vp-item-name");
        title.set_halign(Align::Start);
        title.set_ellipsize(gtk4::pango::EllipsizeMode::End);
        title.set_max_width_chars(24);
        info_col.append(&title);

        if let Some((score, skin_name)) = match_info {
            let m_lbl = Label::new(Some(&if lang == "ru" {
                format!("{score}% к скину {skin_name}")
            } else {
                format!("{score}% match w/ {skin_name}")
            }));
            m_lbl.add_css_class("vp-item-match");
            m_lbl.set_halign(Align::Start);
            m_lbl.set_ellipsize(gtk4::pango::EllipsizeMode::End);
            m_lbl.set_max_width_chars(28);
            info_col.append(&m_lbl);
        }

        let meta_row = GtkBox::new(Orientation::Horizontal, 6);
        let gap = item.rarity_stats.return_gap_days;

        let (badge_text, badge_cls) = if let Some((score, _)) = match_info {
            (format!("★ {score}%"), "vp-badge-good")
        } else if is_new_patch {
            (
                if lang == "ru" { "НОВИНКА".into() } else { "NEW PATCH".into() },
                "vp-badge-new",
            )
        } else if gap >= 365 {
            (
                if lang == "ru" {
                    format!("🔥 {gap}д В ХРАНИЛИЩЕ")
                } else {
                    format!("🔥 {gap}d VAULTED")
                },
                "vp-badge-og",
            )
        } else if gap >= 100 {
            (
                if lang == "ru" {
                    format!("💎 {gap}д НЕ БЫЛО")
                } else {
                    format!("💎 {gap}d OUT")
                },
                "vp-badge-rare",
            )
        } else if item.rarity_stats.vault_tier == "debut" {
            (
                if lang == "ru" { "⚡ ДЕБЮТ".into() } else { "⚡ DEBUT".into() },
                "vp-badge-new",
            )
        } else {
            (item.type_display.clone(), "vp-badge-rare")
        };

        let badge = Label::new(Some(&badge_text));
        badge.add_css_class(badge_cls);
        meta_row.append(&badge);

        if let Some(se) = shop_entry {
            if se.final_price > 0 {
                let price_lbl = Label::new(Some(&format!("{} V", se.final_price)));
                price_lbl.add_css_class("vp-price");
                meta_row.append(&price_lbl);
            }
        }

        info_col.append(&meta_row);
        row.append(&info_col);

        let btn_open = Button::with_label("↗");
        btn_open.add_css_class("vp-btn");
        btn_open.set_valign(Align::Center);
        let id_clone = item.id.clone();
        btn_open.connect_clicked(move |_| {
            open_in_studio(Some(id_clone.clone()), "combo");
        });
        row.append(&btn_open);

        let click = GestureClick::new();
        let id_row = item.id.clone();
        click.connect_released(move |_, _, _, _| {
            open_in_studio(Some(id_row.clone()), "combo");
        });
        row.add_controller(click);

        row
    }

    pub fn run() {
        let app = Application::builder().application_id(APP_ID).build();

        app.connect_startup(|_| {
            let provider = CssProvider::new();
            provider.load_from_data(WIDGET_CSS);
            if let Some(display) = gdk::Display::default() {
                gtk4::style_context_add_provider_for_display(
                    &display,
                    &provider,
                    gtk4::STYLE_PROVIDER_PRIORITY_APPLICATION,
                );
            }
        });

        app.connect_activate(|app| {
            if let Some(existing) = app.windows().first() {
                existing.set_visible(false);
                let win_remap = existing.clone();
                glib::timeout_add_local_once(Duration::from_millis(75), move || {
                    win_remap.present();
                });
                return;
            }

            let initial_user = storage::load_user_state().unwrap_or_default();
            let init_lang = initial_user.settings.language.clone();

            let window = ApplicationWindow::builder()
                .application(app)
                .title("DripKit Desktop Widget")
                .default_width(395)
                .default_height(585)
                .decorated(false)
                .resizable(false)
                .build();
            window.add_css_class("vp-window");

            if gtk4_layer_shell::is_supported() {
                window.init_layer_shell();
                window.set_namespace("vaultpulse-desktop");
                window.set_layer(Layer::Bottom);
                window.set_anchor(Edge::Top, true);
                window.set_anchor(Edge::Right, true);
                window.set_margin(Edge::Top, 48);
                window.set_margin(Edge::Right, 20);
                window.set_exclusive_zone(0);
                window.set_keyboard_mode(KeyboardMode::None);
            }

            let root = GtkBox::new(Orientation::Vertical, 8);
            root.add_css_class("vp-root");
            root.set_size_request(395, 585);

            // Header
            let header = GtkBox::new(Orientation::Horizontal, 7);
            header.add_css_class("vp-header");

            let brand_col = GtkBox::new(Orientation::Vertical, 1);
            brand_col.set_hexpand(true);
            let brand_lbl = Label::new(Some("DRIPKIT"));
            brand_lbl.add_css_class("vp-brand");
            brand_lbl.set_halign(Align::Start);
            let sub_lbl = Label::new(Some("Fortnite Shop & Locker"));
            sub_lbl.add_css_class("vp-sub");
            sub_lbl.set_halign(Align::Start);
            brand_col.append(&brand_lbl);
            brand_col.append(&sub_lbl);

            let timer_lbl = Label::new(Some(&format_countdown_utc()));
            timer_lbl.add_css_class("vp-timer");
            timer_lbl.set_valign(Align::Center);

            let btn_lang = Button::with_label(&init_lang.to_uppercase());
            btn_lang.add_css_class("vp-btn");
            btn_lang.set_valign(Align::Center);

            let btn_refresh = Button::with_label("↻");
            btn_refresh.add_css_class("vp-btn");
            btn_refresh.set_valign(Align::Center);

            let btn_open_studio = Button::with_label(if init_lang == "ru" {
                "🎨 Комбо-хаб"
            } else {
                "🎨 Combo Hub"
            });
            btn_open_studio.add_css_class("vp-btn-hub");
            btn_open_studio.set_valign(Align::Center);
            btn_open_studio.connect_clicked(|_| {
                open_in_studio(None, "combo");
            });

            header.append(&brand_col);
            header.append(&timer_lbl);
            header.append(&btn_lang);
            header.append(&btn_refresh);
            header.append(&btn_open_studio);
            root.append(&header);

            // KPI Strip (4 compact Stitch cards)
            let kpi_row = GtkBox::new(Orientation::Horizontal, 5);
            kpi_row.set_homogeneous(true);

            let make_kpi = |title: &str, extra_cls: Option<&str>| -> (GtkBox, Label, Label) {
                let b = GtkBox::new(Orientation::Vertical, 2);
                b.add_css_class("vp-kpi");
                let l1 = Label::new(Some(title));
                l1.add_css_class("vp-kpi-label");
                l1.set_halign(Align::Start);
                let l2 = Label::new(Some("—"));
                l2.add_css_class("vp-kpi-val");
                if let Some(c) = extra_cls {
                    l2.add_css_class(c);
                }
                l2.set_halign(Align::Start);
                b.append(&l1);
                b.append(&l2);
                (b, l1, l2)
            };

            let (kpi1_box, kpi1_lbl, kpi1_val) = make_kpi("В шопе", None);
            let (kpi2_box, kpi2_lbl, kpi2_val) = make_kpi("150д+", Some("vp-kpi-flame"));
            let (kpi3_box, kpi3_lbl, kpi3_val) = make_kpi("Новинки", Some("vp-kpi-cyan"));
            let (kpi4_box, kpi4_lbl, kpi4_val) = make_kpi("К сету", Some("vp-kpi-good"));
            kpi_row.append(&kpi1_box);
            kpi_row.append(&kpi2_box);
            kpi_row.append(&kpi3_box);
            kpi_row.append(&kpi4_box);
            root.append(&kpi_row);

            let wishlist_banner = Label::new(None);
            wishlist_banner.add_css_class("vp-wishlist-alert");
            wishlist_banner.set_visible(false);
            wishlist_banner.set_halign(Align::Fill);
            root.append(&wishlist_banner);

            // 4 Segmented Tabs
            let tabs_row = GtkBox::new(Orientation::Horizontal, 4);
            tabs_row.set_homogeneous(true);
            let tab_rare = Button::with_label("🔥 Редкие");
            tab_rare.add_css_class("vp-tab");
            tab_rare.add_css_class("vp-tab-active");
            let tab_new = Button::with_label("✨ Новинки");
            tab_new.add_css_class("vp-tab");
            let tab_match = Button::with_label("🎯 К сету");
            tab_match.add_css_class("vp-tab");
            let tab_wish = Button::with_label("★ Вишлист");
            tab_wish.add_css_class("vp-tab");
            tabs_row.append(&tab_rare);
            tabs_row.append(&tab_new);
            tabs_row.append(&tab_match);
            tabs_row.append(&tab_wish);
            root.append(&tabs_row);

            let scroll = ScrolledWindow::builder()
                .hscrollbar_policy(PolicyType::Never)
                .vscrollbar_policy(PolicyType::Automatic)
                .vexpand(true)
                .build();
            let list_box = GtkBox::new(Orientation::Vertical, 6);
            scroll.set_child(Some(&list_box));
            root.append(&scroll);

            window.set_child(Some(&root));
            window.present();

            // SELF-HEALING HYPRLAND LAYER::BOTTOM Z-ORDER WATCHDOG:
            // At OS boot, desktop shells like Quickshell (`ryoku-widgets` fullscreen 0 0 W H)
            // often map onto Layer::Bottom a few seconds AFTER `vaultpulse-desktop`, sitting above it
            // and swallowing mouse clicks. Whenever detected, cleanly unmap + remap after 75ms
            // so `vaultpulse-desktop` moves above `ryoku-widgets` while staying strictly under normal windows!
            {
                let win_watch = window.clone();
                glib::timeout_add_local(Duration::from_millis(2500), move || {
                    if win_watch.is_visible() && is_buried_on_hyprland_bottom_layer() {
                        win_watch.set_visible(false);
                        let win_remap = win_watch.clone();
                        glib::timeout_add_local_once(Duration::from_millis(75), move || {
                            win_remap.present();
                        });
                    }
                    glib::ControlFlow::Continue
                });
            }

            let state = Rc::new(RefCell::new(UiState {
                tab: TabMode::RareShop,
                lang: init_lang.clone(),
                shop: None,
                new_items: None,
                matches: Vec::new(),
                user_state: initial_user,
                icon_paths: HashMap::new(),
                fetching: true,
            }));

            let (tx, rx) = mpsc::channel::<WorkerMsg>();
            spawn_fetch(tx.clone(), init_lang, false);

            let rebuild_list = {
                let state = state.clone();
                let list_box = list_box.clone();
                let sub_lbl = sub_lbl.clone();
                let kpi1_lbl = kpi1_lbl.clone();
                let kpi2_lbl = kpi2_lbl.clone();
                let kpi3_lbl = kpi3_lbl.clone();
                let kpi4_lbl = kpi4_lbl.clone();
                let kpi1_val = kpi1_val.clone();
                let kpi2_val = kpi2_val.clone();
                let kpi3_val = kpi3_val.clone();
                let kpi4_val = kpi4_val.clone();
                let wishlist_banner = wishlist_banner.clone();
                let tab_rare = tab_rare.clone();
                let tab_new = tab_new.clone();
                let tab_match = tab_match.clone();
                let tab_wish = tab_wish.clone();
                let btn_open_studio = btn_open_studio.clone();

                Rc::new(move || {
                    while let Some(child) = list_box.first_child() {
                        list_box.remove(&child);
                    }
                    let st = state.borrow();
                    let ru = st.lang == "ru";

                    if let Some(ref acc) = st.user_state.epic_account {
                        sub_lbl.set_text(&format!(
                            "✓ {} • {} V • {} {}",
                            acc.display_name,
                            acc.vbucks_balance,
                            st.user_state.locker_ids.len(),
                            if ru { "предм." } else { "items" }
                        ));
                        sub_lbl.remove_css_class("vp-sub");
                        sub_lbl.add_css_class("vp-sub-synced");
                    } else {
                        sub_lbl.set_text(if ru {
                            "Магазин и редкость Fortnite"
                        } else {
                            "Fortnite Shop & Rarity"
                        });
                        sub_lbl.remove_css_class("vp-sub-synced");
                        sub_lbl.add_css_class("vp-sub");
                    }

                    kpi1_lbl.set_text(if ru { "В шопе" } else { "Shop" });
                    kpi2_lbl.set_text(if ru { "150д+" } else { "150d+" });
                    kpi3_lbl.set_text(if ru { "Новинки" } else { "New" });
                    kpi4_lbl.set_text(if ru { "К сету" } else { "Matches" });

                    tab_rare.set_label(if ru { "🔥 Редкие" } else { "🔥 Rare" });
                    tab_new.set_label(if ru { "✨ Новинки" } else { "✨ New" });
                    tab_match.set_label(if ru { "🎯 К сету" } else { "🎯 Match" });
                    tab_wish.set_label(if ru { "★ Вишлист" } else { "★ Wish" });
                    btn_open_studio.set_label(if ru { "🎨 Комбо-хаб" } else { "🎨 Combo Hub" });

                    for (b, active) in [
                        (&tab_rare, st.tab == TabMode::RareShop),
                        (&tab_new, st.tab == TabMode::NewPatch),
                        (&tab_match, st.tab == TabMode::LockerMatches),
                        (&tab_wish, st.tab == TabMode::Wishlist),
                    ] {
                        if active {
                            b.add_css_class("vp-tab-active");
                        } else {
                            b.remove_css_class("vp-tab-active");
                        }
                    }

                    kpi4_val.set_text(&st.matches.len().to_string());

                    if let Some(ref shop) = st.shop {
                        kpi1_val.set_text(&shop.items.len().to_string());
                        let rare_cnt = shop
                            .items
                            .iter()
                            .filter(|i| i.item.rarity_stats.return_gap_days >= 150)
                            .count();
                        kpi2_val.set_text(&rare_cnt.to_string());

                        let wish_hits: Vec<&ShopItem> = shop
                            .items
                            .iter()
                            .filter(|i| st.user_state.wishlist_ids.contains(&i.item.id))
                            .collect();
                        if !wish_hits.is_empty() {
                            wishlist_banner.set_text(&if ru {
                                format!(
                                    "★ В шопе вишлист ({}): {}",
                                    wish_hits.len(),
                                    wish_hits[0].item.name
                                )
                            } else {
                                format!(
                                    "★ Wishlist live ({}): {}",
                                    wish_hits.len(),
                                    wish_hits[0].item.name
                                )
                            });
                            wishlist_banner.set_visible(true);
                        } else {
                            wishlist_banner.set_visible(false);
                        }
                    }
                    if let Some(ref ni) = st.new_items {
                        kpi3_val.set_text(&ni.items.len().to_string());
                    }

                    match st.tab {
                        TabMode::RareShop => {
                            if let Some(ref shop) = st.shop {
                                for entry in shop.items.iter().take(28) {
                                    let icon = st.icon_paths.get(&entry.item.id);
                                    let r = build_item_row(
                                        &entry.item,
                                        Some(entry),
                                        false,
                                        None,
                                        &st.lang,
                                        icon,
                                    );
                                    list_box.append(&r);
                                }
                            } else {
                                let loading = Label::new(Some(if ru {
                                    "Подключаемся к серверу Fortnite..."
                                } else {
                                    "Connecting to Fortnite Shop API..."
                                }));
                                loading.add_css_class("vp-sub");
                                loading.set_margin_top(30);
                                list_box.append(&loading);
                            }
                        }
                        TabMode::NewPatch => {
                            if let Some(ref ni) = st.new_items {
                                for item in ni.items.iter().take(24) {
                                    let icon = st.icon_paths.get(&item.id);
                                    let r =
                                        build_item_row(item, None, true, None, &st.lang, icon);
                                    list_box.append(&r);
                                }
                            }
                        }
                        TabMode::LockerMatches => {
                            if st.matches.is_empty() {
                                let empty = Label::new(Some(if ru {
                                    "Войди в Epic Games внутри Комбо-хаба,\nчтобы видеть лучшие вещи дня под твои скины!"
                                } else {
                                    "Sign in with Epic inside Combo Hub\nto see daily shop matches for your skins!"
                                }));
                                empty.add_css_class("vp-sub");
                                empty.set_margin_top(28);
                                list_box.append(&empty);
                            } else {
                                for m in st.matches.iter().take(25) {
                                    let icon = st.icon_paths.get(&m.shop_item.item.id);
                                    let r = build_item_row(
                                        &m.shop_item.item,
                                        Some(&m.shop_item),
                                        false,
                                        Some((m.score, m.matched_outfit_name.as_str())),
                                        &st.lang,
                                        icon,
                                    );
                                    list_box.append(&r);
                                }
                            }
                        }
                        TabMode::Wishlist => {
                            if let Some(ref shop) = st.shop {
                                let hits: Vec<&ShopItem> = shop
                                    .items
                                    .iter()
                                    .filter(|i| st.user_state.wishlist_ids.contains(&i.item.id))
                                    .collect();
                                if hits.is_empty() {
                                    let empty = Label::new(Some(if ru {
                                        "Предметов из вишлиста сегодня в шопе нет.\nОткрой Комбо-хаб, чтобы пополнить вишлист!"
                                    } else {
                                        "No wishlisted items in today's shop.\nOpen Combo Hub to add items!"
                                    }));
                                    empty.add_css_class("vp-sub");
                                    empty.set_margin_top(28);
                                    list_box.append(&empty);
                                } else {
                                    for entry in hits {
                                        let icon = st.icon_paths.get(&entry.item.id);
                                        let r = build_item_row(
                                            &entry.item,
                                            Some(entry),
                                            false,
                                            None,
                                            &st.lang,
                                            icon,
                                        );
                                        list_box.append(&r);
                                    }
                                }
                            }
                        }
                    }
                })
            };

            {
                let st = state.clone();
                let rb = rebuild_list.clone();
                tab_rare.connect_clicked(move |_| {
                    st.borrow_mut().tab = TabMode::RareShop;
                    rb();
                });
            }
            {
                let st = state.clone();
                let rb = rebuild_list.clone();
                tab_new.connect_clicked(move |_| {
                    st.borrow_mut().tab = TabMode::NewPatch;
                    rb();
                });
            }
            {
                let st = state.clone();
                let rb = rebuild_list.clone();
                let tx_m = tx.clone();
                tab_match.connect_clicked(move |_| {
                    let lang = st.borrow().lang.clone();
                    st.borrow_mut().tab = TabMode::LockerMatches;
                    rb();
                    spawn_fetch(tx_m.clone(), lang, false);
                });
            }
            {
                let st = state.clone();
                let rb = rebuild_list.clone();
                tab_wish.connect_clicked(move |_| {
                    if let Ok(fresh) = storage::load_user_state() {
                        st.borrow_mut().user_state = fresh;
                    }
                    st.borrow_mut().tab = TabMode::Wishlist;
                    rb();
                });
            }

            {
                let st = state.clone();
                let tx_ref = tx.clone();
                btn_refresh.connect_clicked(move |_| {
                    let mut b = st.borrow_mut();
                    b.fetching = true;
                    let lang = b.lang.clone();
                    drop(b);
                    spawn_fetch(tx_ref.clone(), lang, true);
                });
            }
            {
                let st = state.clone();
                let tx_lang = tx.clone();
                let btn_lang_c = btn_lang.clone();
                btn_lang.connect_clicked(move |_| {
                    let next_lang = {
                        let mut b = st.borrow_mut();
                        b.lang = if b.lang == "ru" {
                            "en".to_string()
                        } else {
                            "ru".to_string()
                        };
                        b.fetching = true;
                        b.user_state.settings.language = b.lang.clone();
                        let _ = storage::save_user_state(&b.user_state);
                        b.lang.clone()
                    };
                    btn_lang_c.set_label(&next_lang.to_uppercase());
                    spawn_fetch(tx_lang.clone(), next_lang, false);
                });
            }

            // Poll worker messages
            {
                let st = state.clone();
                let rb = rebuild_list.clone();
                glib::timeout_add_local(Duration::from_millis(120), move || {
                    let mut dirty = false;
                    while let Ok(msg) = rx.try_recv() {
                        match msg {
                            WorkerMsg::DataLoaded {
                                shop,
                                new_items,
                                matches,
                                state: us,
                            } => {
                                let mut b = st.borrow_mut();
                                b.fetching = false;
                                if let Ok(s) = shop {
                                    b.shop = Some(s);
                                }
                                if let Ok(n) = new_items {
                                    b.new_items = Some(n);
                                }
                                b.matches = matches;
                                b.user_state = us;
                                dirty = true;
                            }
                            WorkerMsg::IconReady { item_id, path } => {
                                st.borrow_mut().icon_paths.insert(item_id, path);
                                dirty = true;
                            }
                        }
                    }
                    if dirty {
                        rb();
                    }
                    glib::ControlFlow::Continue
                });
            }

            // Auto-retry network fetch at OS boot if Wi-Fi wasn't ready yet!
            {
                let st = state.clone();
                let tx_retry = tx.clone();
                glib::timeout_add_seconds_local(5, move || {
                    let mut b = st.borrow_mut();
                    if b.shop.is_none() && !b.fetching {
                        b.fetching = true;
                        let lang = b.lang.clone();
                        drop(b);
                        spawn_fetch(tx_retry.clone(), lang, false);
                    }
                    glib::ControlFlow::Continue
                });
            }

            // 1-second UTC countdown + midnight shop refresh
            {
                let timer_lbl = timer_lbl.clone();
                let st = state.clone();
                let tx_auto = tx.clone();
                let mut last_day = Utc::now().ordinal();
                glib::timeout_add_seconds_local(1, move || {
                    timer_lbl.set_text(&format_countdown_utc());
                    let cur_day = Utc::now().ordinal();
                    if cur_day != last_day {
                        last_day = cur_day;
                        let lang = st.borrow().lang.clone();
                        spawn_fetch(tx_auto.clone(), lang, true);
                    }
                    glib::ControlFlow::Continue
                });
            }
        });

        app.run();
    }
}

#[cfg(target_os = "linux")]
fn main() {
    linux_widget::run();
}

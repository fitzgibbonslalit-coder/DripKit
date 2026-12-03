use crate::models::{PaletteMap, UserState};
use base64::Engine;
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

pub const APP_IDENTIFIER: &str = "dev.vaultpulse.fortnite";
pub const STUDIO_IPC_ADDR: &str = "127.0.0.1:45791";
const DPAPI_PREFIX: &[u8] = b"DPAPI1:";

static TMP_SEQ: AtomicU64 = AtomicU64::new(1);
static PALETTE_MEM_CACHE: OnceLock<Mutex<Option<PaletteMap>>> = OnceLock::new();
static USER_STATE_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn palette_cache_lock() -> &'static Mutex<Option<PaletteMap>> {
    PALETTE_MEM_CACHE.get_or_init(|| Mutex::new(None))
}

fn user_state_lock() -> &'static Mutex<()> {
    USER_STATE_LOCK.get_or_init(|| Mutex::new(()))
}

pub fn next_temp_path(target: &Path) -> PathBuf {
    let seq = TMP_SEQ.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let file_name = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("state");
    target.with_file_name(format!(".{file_name}.{pid}.{seq}.tmp"))
}

pub fn studio_ipc_socket_path() -> Option<PathBuf> {
    if let Some(rt) = std::env::var_os("XDG_RUNTIME_DIR") {
        let p = PathBuf::from(rt);
        if p.exists() {
            return Some(p.join("vaultpulse-studio.sock"));
        }
    }
    shared_data_dir()
        .ok()
        .map(|d| d.join("vaultpulse-studio.sock"))
}

/// Shared cross-process application data directory (matches Tauri app_data_dir on Linux & Windows)
pub fn shared_data_dir() -> Result<PathBuf, String> {
    let base = dirs::data_dir().ok_or_else(|| "Unable to determine OS data_dir".to_string())?;
    let dir = base.join(APP_IDENTIFIER);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create shared data dir: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&dir, fs::Permissions::from_mode(0o700));
    }
    Ok(dir)
}

pub fn cache_dir() -> Result<PathBuf, String> {
    let dir = shared_data_dir()?.join("cache");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create cache dir: {e}"))?;
    Ok(dir)
}

pub fn icons_cache_dir() -> Result<PathBuf, String> {
    let dir = cache_dir()?.join("icons");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create icons cache dir: {e}"))?;
    Ok(dir)
}

pub fn commit_temp_file(tmp: &Path, dest: &Path) -> Result<(), String> {
    for attempt in 0..4u8 {
        match fs::rename(tmp, dest) {
            Ok(()) => return Ok(()),
            Err(err) => {
                if attempt < 3 {
                    std::thread::sleep(Duration::from_millis(25 * u64::from(attempt + 1)));
                    continue;
                }
                if fs::copy(tmp, dest).is_ok() {
                    let _ = fs::remove_file(tmp);
                    return Ok(());
                }
                let _ = fs::remove_file(tmp);
                return Err(format!("Failed to commit atomic file: {err}"));
            }
        }
    }
    let _ = fs::remove_file(tmp);
    Err("Failed to commit atomic file after retries".to_string())
}

/// Compact concurrency-safe atomic JSON writer with unique temp path & fsync
pub fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent dir: {e}"))?;
    }
    let bytes = serde_json::to_vec(value).map_err(|e| format!("Failed to serialize json: {e}"))?;
    let tmp = next_temp_path(path);

    let write_res = (|| -> Result<(), String> {
        let mut opts = OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        let mut file = opts
            .open(&tmp)
            .map_err(|e| format!("Failed to open temp file: {e}"))?;
        file.write_all(&bytes)
            .map_err(|e| format!("Failed to write temp file: {e}"))?;
        let _ = file.sync_all();
        Ok(())
    })();

    if let Err(e) = write_res {
        let _ = fs::remove_file(&tmp);
        return Err(e);
    }

    commit_temp_file(&tmp, path)
}

pub fn read_json<T: DeserializeOwned>(path: &Path) -> Result<Option<T>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let bytes = fs::read(path).map_err(|e| format!("Failed to read file: {e}"))?;
    let parsed =
        serde_json::from_slice(&bytes).map_err(|e| format!("Failed to parse json: {e}"))?;
    Ok(Some(parsed))
}

#[cfg(windows)]
fn dpapi_encrypt(plain: &[u8]) -> Result<Vec<u8>, String> {
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptProtectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    let in_blob = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(plain.len()).map_err(|_| "Secret payload too large".to_string())?,
        pbData: plain.as_ptr() as *mut u8,
    };
    let mut out_blob = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: std::ptr::null_mut(),
    };

    let ok = unsafe {
        CryptProtectData(
            &in_blob,
            std::ptr::null(),
            std::ptr::null(),
            std::ptr::null_mut(),
            std::ptr::null(),
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut out_blob,
        )
    };
    if ok == 0 || out_blob.pbData.is_null() {
        return Err("Win32 CryptProtectData failed".to_string());
    }

    let encrypted =
        unsafe { std::slice::from_raw_parts(out_blob.pbData, out_blob.cbData as usize).to_vec() };
    unsafe {
        LocalFree(out_blob.pbData as *mut core::ffi::c_void);
    }

    let mut framed = Vec::with_capacity(DPAPI_PREFIX.len() + encrypted.len() * 4 / 3 + 8);
    framed.extend_from_slice(DPAPI_PREFIX);
    framed.extend_from_slice(base64::engine::general_purpose::STANDARD.encode(encrypted).as_bytes());
    Ok(framed)
}

#[cfg(windows)]
fn dpapi_decrypt(cipher_framed: &[u8]) -> Result<Vec<u8>, String> {
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    let b64_part = cipher_framed
        .strip_prefix(DPAPI_PREFIX)
        .ok_or_else(|| "Missing DPAPI header".to_string())?;
    let raw_cipher = base64::engine::general_purpose::STANDARD
        .decode(std::str::from_utf8(b64_part).map_err(|e| e.to_string())?.trim())
        .map_err(|e| format!("Invalid DPAPI base64 payload: {e}"))?;

    let mut in_buf = raw_cipher;
    let in_blob = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(in_buf.len()).map_err(|_| "Cipher payload too large".to_string())?,
        pbData: in_buf.as_mut_ptr(),
    };
    let mut out_blob = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: std::ptr::null_mut(),
    };

    let ok = unsafe {
        CryptUnprotectData(
            &in_blob,
            std::ptr::null_mut(),
            std::ptr::null(),
            std::ptr::null_mut(),
            std::ptr::null(),
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut out_blob,
        )
    };
    if ok == 0 || out_blob.pbData.is_null() {
        return Err("Win32 CryptUnprotectData failed".to_string());
    }

    let plain =
        unsafe { std::slice::from_raw_parts(out_blob.pbData, out_blob.cbData as usize).to_vec() };
    unsafe {
        LocalFree(out_blob.pbData as *mut core::ffi::c_void);
    }
    Ok(plain)
}

/// Writes sensitive credential JSON encrypted with OS user-bound DPAPI on Windows and 0600 atomic file mode on Unix.
pub fn write_secret_json_secure<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent dir: {e}"))?;
    }
    let plain =
        serde_json::to_vec(value).map_err(|e| format!("Failed to serialize secret json: {e}"))?;

    #[cfg(windows)]
    let wire_bytes = dpapi_encrypt(&plain)?;

    #[cfg(not(windows))]
    let wire_bytes = plain;

    let tmp = next_temp_path(path);
    let write_res = (|| -> Result<(), String> {
        let mut opts = OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        let mut file = opts
            .open(&tmp)
            .map_err(|e| format!("Failed to open secure temp file: {e}"))?;
        file.write_all(&wire_bytes)
            .map_err(|e| format!("Failed to write secure temp file: {e}"))?;
        let _ = file.sync_all();
        Ok(())
    })();

    if let Err(e) = write_res {
        let _ = fs::remove_file(&tmp);
        return Err(e);
    }

    commit_temp_file(&tmp, path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

/// Reads sensitive credential JSON, transparently migrating legacy plaintext files on Windows to DPAPI.
pub fn read_secret_json_secure<T: DeserializeOwned + Serialize>(
    path: &Path,
) -> Result<Option<T>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read(path).map_err(|e| format!("Failed to read secret file: {e}"))?;
    if raw.is_empty() {
        return Ok(None);
    }

    #[cfg(windows)]
    {
        if raw.starts_with(DPAPI_PREFIX) {
            let plain = dpapi_decrypt(&raw)?;
            let parsed = serde_json::from_slice::<T>(&plain)
                .map_err(|e| format!("Failed to parse decrypted secret json: {e}"))?;
            return Ok(Some(parsed));
        }
        let migrated = serde_json::from_slice::<T>(&raw)
            .map_err(|e| format!("Failed to parse legacy secret json: {e}"))?;
        let _ = write_secret_json_secure(path, &migrated);
        return Ok(Some(migrated));
    }

    #[cfg(not(windows))]
    {
        let parsed = serde_json::from_slice::<T>(&raw)
            .map_err(|e| format!("Failed to parse secret json: {e}"))?;
        Ok(Some(parsed))
    }
}

pub fn load_user_state() -> Result<UserState, String> {
    let _guard = user_state_lock()
        .lock()
        .map_err(|_| "User state lock poisoned".to_string())?;
    let path = shared_data_dir()?.join("user_state.json");
    match read_json::<UserState>(&path) {
        Ok(Some(state)) => Ok(state),
        _ => Ok(UserState::default()),
    }
}

pub fn save_user_state(state: &UserState) -> Result<(), String> {
    let _guard = user_state_lock()
        .lock()
        .map_err(|_| "User state lock poisoned".to_string())?;
    let path = shared_data_dir()?.join("user_state.json");
    write_json_atomic(&path, state)
}

/// Serialized read-modify-write helper preventing lost updates across concurrent tasks.
pub fn update_user_state<F>(mutator: F) -> Result<UserState, String>
where
    F: FnOnce(&mut UserState),
{
    let _guard = user_state_lock()
        .lock()
        .map_err(|_| "User state lock poisoned".to_string())?;
    let path = shared_data_dir()?.join("user_state.json");
    let mut state = match read_json::<UserState>(&path) {
        Ok(Some(s)) => s,
        _ => UserState::default(),
    };
    mutator(&mut state);
    write_json_atomic(&path, &state)?;
    Ok(state)
}

pub fn load_palettes() -> Result<PaletteMap, String> {
    if let Ok(guard) = palette_cache_lock().lock() {
        if let Some(ref map) = *guard {
            return Ok(map.clone());
        }
    }
    let path = shared_data_dir()?.join("palettes.json");
    let loaded = match read_json::<PaletteMap>(&path) {
        Ok(Some(map)) => map,
        _ => PaletteMap::new(),
    };
    if let Ok(mut guard) = palette_cache_lock().lock() {
        *guard = Some(loaded.clone());
    }
    Ok(loaded)
}

pub fn save_palettes(palettes: &PaletteMap) -> Result<(), String> {
    if let Ok(mut guard) = palette_cache_lock().lock() {
        *guard = Some(palettes.clone());
    }
    let path = shared_data_dir()?.join("palettes.json");
    write_json_atomic(&path, palettes)
}

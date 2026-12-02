use crate::models::{PaletteMap, UserState};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

pub const APP_IDENTIFIER: &str = "dev.vaultpulse.fortnite";
pub const STUDIO_IPC_ADDR: &str = "127.0.0.1:45791";

pub fn studio_ipc_socket_path() -> Option<PathBuf> {
    if let Some(rt) = std::env::var_os("XDG_RUNTIME_DIR") {
        let p = PathBuf::from(rt);
        if p.exists() {
            return Some(p.join("vaultpulse-studio.sock"));
        }
    }
    shared_data_dir().ok().map(|d| d.join("vaultpulse-studio.sock"))
}

static PALETTE_MEM_CACHE: OnceLock<Mutex<Option<PaletteMap>>> = OnceLock::new();

fn palette_cache_lock() -> &'static Mutex<Option<PaletteMap>> {
    PALETTE_MEM_CACHE.get_or_init(|| Mutex::new(None))
}

/// Shared cross-process application data directory (matches Tauri app_data_dir on Linux & Windows)
pub fn shared_data_dir() -> Result<PathBuf, String> {
    let base = dirs::data_dir().ok_or_else(|| "Unable to determine OS data_dir".to_string())?;
    let dir = base.join(APP_IDENTIFIER);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create shared data dir: {e}"))?;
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

/// Compact atomic JSON writer (no pretty-print bloat — ~40% smaller files & faster serde parsing)
pub fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent dir: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    let bytes = serde_json::to_vec(value).map_err(|e| format!("Failed to serialize json: {e}"))?;
    fs::write(&tmp, bytes).map_err(|e| format!("Failed to write temp file: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("Failed to commit atomic file: {e}"))?;
    Ok(())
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

pub fn load_user_state() -> Result<UserState, String> {
    let path = shared_data_dir()?.join("user_state.json");
    match read_json::<UserState>(&path) {
        Ok(Some(state)) => Ok(state),
        _ => Ok(UserState::default()),
    }
}

pub fn save_user_state(state: &UserState) -> Result<(), String> {
    let path = shared_data_dir()?.join("user_state.json");
    write_json_atomic(&path, state)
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

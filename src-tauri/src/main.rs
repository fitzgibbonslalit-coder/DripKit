#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "linux")]
fn configure_linux_webkit_gpu() {
    if std::env::var("VAULTPULSE_SOFTWARE_RENDER").as_deref() == Ok("1") {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        return;
    }

    let mesa_json = std::path::Path::new("/usr/share/glvnd/egl_vendor.d/50_mesa.json");
    let mut found_mesa_node: Option<String> = None;

    if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !name.starts_with("renderD") {
                continue;
            }
            let drv_link = entry.path().join("device/driver");
            if let Ok(target) = std::fs::read_link(&drv_link) {
                let drv = target
                    .file_name()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_default();
                if matches!(drv.as_str(), "amdgpu" | "i915" | "xe" | "radeon") {
                    let dev_node = format!("/dev/dri/{name}");
                    if std::path::Path::new(&dev_node).exists() {
                        found_mesa_node = Some(dev_node);
                        break;
                    }
                }
            }
        }
    }

    if let Some(node) = found_mesa_node {
        if mesa_json.exists() {
            std::env::set_var(
                "__EGL_VENDOR_LIBRARY_FILENAMES",
                "/usr/share/glvnd/egl_vendor.d/50_mesa.json",
            );
        }
        std::env::set_var("WEBKIT_DMABUF_RENDERER_DRM_DEVICE", node);
        std::env::remove_var("WEBKIT_DISABLE_DMABUF_RENDERER");
    } else if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        // Pure NVIDIA fallback if no Mesa DRM render node exists
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    configure_linux_webkit_gpu();

    vaultpulse_lib::run()
}

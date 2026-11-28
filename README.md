<div align="center">

# ⚡ DripKit

**Lightweight Fortnite Companion Studio & Native Desktop Wallpaper Widget (Linux & Windows).**

[English](README.md) · [Русский](README.ru.md)

[![Latest Release](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=for-the-badge&color=FF7A00)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/fitzgibbonslalit-coder/DripKit/total?style=for-the-badge&color=00E5FF)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![Support DripKit](https://img.shields.io/badge/%E2%99%A5%20Support%20DripKit-DonationAlerts-FF7A00?style=for-the-badge)](https://www.donationalerts.com/r/monkeyzxc)

<br />

<img src="assets/preview-locker.png" alt="DripKit Locker & Combo Studio" width="900" />

</div>

---

## ✨ Key Features

### 1. Six Full Fortnite Companion Tabs
- **🎨 Locker & Combo Studio:** 3-zone Fortnite layout (`Outfit`, `Back Bling`, `Pickaxe`, `Glider`, `Wrap`), style podium with locked-style indicators, **4-color CIELAB palette matching**, **1920×1080 PNG** combo card export, live lobby & Fortnite (`FN`) preset sync via **EOS Connect + `LockerService v4`**, and safe one-click equip into Fortnite (with 2-step confirmation).
- **🛒 Daily Item Shop:** Live `00:00 UTC` rotation countdown, rare-return tracker (`300+ / 1000+ days`), filters by section, chapter, styles, and locker matches, plus direct V-Bucks purchase with server-side Epic price verification.
- **🏆 Career & Ranked Telemetry:** Season & account level, Victory Crowns, Battle Stars, **Habanero Ranked** (Battle Royale, Zero Build, Reload, Ballistic, Rocket Racing), **BR stats** (Solo / Duo / Squad + K/D), Epic friends list, locker value estimate, and **Player Passport PNG** export.
- **💰 Wallet & Refunds:** Platform-by-platform V-Bucks breakdown, 3 refund tickets & next refill date, daily gifting limit (`x/5`), Support-A-Creator code, `common_core` purchase history, and **Save the World (PvE)** quests.
- **📦 Full Collection Browser:** Complete Battle Royale cosmetics database, **Fortnite Festival Jam Tracks**, and **Rocket Racing** bodies/decals/wheels with sub-millisecond Rust filtering & pagination (`0.2 ms`).
- **🗺️ Map & Patch Hub:** Live island map with POI list, official Epic in-game news, and newly added items from the latest patch.

### 2. Native Wallpaper Widget & Performance
- **🖼️ Native Desktop Wallpaper Widget:** 100% Rust + GTK4 (`gtk4-layer-shell`, `Layer::Bottom`) on **Wayland** (Hyprland, Sway, Niri, KDE Wayland) and Win32 `HWND_BOTTOM` on **Windows**. Stays pinned right above your wallpaper and strictly below open windows — shows the shop timer, V-Bucks balance, wishlist, and rare returns with instant click-to-open via local IPC.
- **⚡ Built with Tauri v2 & Rust:** Hardware **120Hz DMA-BUF GPU acceleration** on Linux (auto-detects Mesa `amdgpu` / `i915` / `xe` with software fallback), local NVMe thumbnail cache (`128×128`), and virtualized grids (~15–24 DOM cards instead of thousands).

### 3. Privacy & Security
- **Direct Epic Sign-In:** Authenticates directly through the official `epicgames.com` login window using local `device_auth` stored **only on your drive** (`0600` permissions).
- **Zero Third-Party Backends:** All requests go directly from your PC to `epicgames.com`, `api.epicgames.dev`, and `fortnite-api.com`.
- **Safe by Design:** Strict built-in CSP; never modifies game files or interacts with anti-cheat.

---

## 📥 Download & Install

1. Open the [**Latest Release**](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest) page.
2. Download the build for your OS:
   - **Windows:** `.exe` / `.msi` installer
   - **Linux:** `.AppImage`, `.deb`, or Arch/CachyOS package (`.pkg.tar.zst`)
3. *(Optional)* Verify the `SHA-256` checksum and VirusTotal scan attached to the release.
4. Launch **DripKit** and sign in via Epic Games to sync your locker.

<details>
<summary><b>Linux dependencies & Hyprland widget setup</b></summary>

**System dependencies:**
- **Arch / CachyOS:** `webkit2gtk-4.1 gtk4 gtk4-layer-shell libappindicator-gtk3 hicolor-icon-theme`
- **Debian / Ubuntu 24.04:** `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev libgtk-4-dev libgtk4-layer-shell-dev`

**Hyprland (`~/.config/hypr/hyprland.conf`):**
```ini
exec-once = dripkit-desktop
layerrule = blur, dripkit-desktop
layerrule = ignorezero, dripkit-desktop
```
*(If using the `v0.2.0` pre-rebrand binary, replace `dripkit-desktop` with `vaultpulse-desktop`.)*

</details>

---

## ☕ Support Development

DripKit is built and maintained independently. If it saves you time or helps you build cleaner combos, voluntary donations directly support development and updates:

[![Support DripKit](https://img.shields.io/badge/%E2%99%A5%20Support%20DripKit-DonationAlerts-FF7A00?style=for-the-badge)](https://www.donationalerts.com/r/monkeyzxc)

Found a bug or want a feature? Open an [**Issue**](https://github.com/fitzgibbonslalit-coder/DripKit/issues).

---

> **Disclaimer (Epic Fan Content Policy):** Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic. DripKit is an unofficial fan-made companion app.

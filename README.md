<div align="center">

<a href="https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest">
  <img src="assets/banner.png" alt="DripKit Banner" width="100%" />
</a>

<br />
<br />

**Lightweight Fortnite Companion Studio & Native Desktop Wallpaper Widget**
<br />
*Built with Tauri v2, Rust & GTK4 — for Linux & Windows*

<br />

[![Release](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=for-the-badge&label=RELEASE&labelColor=0B0E14&color=00E5FF)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/fitzgibbonslalit-coder/DripKit/total?style=for-the-badge&label=DOWNLOADS&labelColor=0B0E14&color=1F2937)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![Platforms](https://img.shields.io/badge/OS-Linux%20%7C%20Windows-1F2937?style=for-the-badge&labelColor=0B0E14)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Support](https://img.shields.io/badge/%E2%99%A5%20SUPPORT-DonationAlerts-FF7A00?style=for-the-badge&labelColor=0B0E14)](https://www.donationalerts.com/r/monkeyzxc)

<br />

<p>
  <a href="#-features">Features</a> &nbsp;·&nbsp;
  <a href="#-wallpaper-widget--speed">Wallpaper Widget</a> &nbsp;·&nbsp;
  <a href="#-download">Download</a> &nbsp;·&nbsp;
  <a href="#-security">Security</a> &nbsp;·&nbsp;
  <a href="README.ru.md">Русская версия</a>
</p>

<br />

<img src="assets/preview-locker.png" alt="DripKit Locker & Combo Studio" width="95%" />

</div>

<br />

---

## ⚡ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 Locker & Combo Studio</h3>
      Original 3-zone Fortnite layout (Outfit, Back Bling, Pickaxe, Glider, Wrap), style podium with locked-style indicators, <b>4-color CIELAB palette matching</b>, <b>1920×1080 PNG</b> export, live <code>EOS + LockerService v4</code> preset sync, and safe one-click equip into Fortnite (2-step confirmation).
    </td>
    <td width="50%" valign="top">
      <h3>🛒 Daily Item Shop</h3>
      Live <code>00:00 UTC</code> reset timer, rare-return tracker (<b>300+ / 1000+ days</b>), filters by section, chapter, styles, and locker matches — plus direct V-Bucks purchase with server-side Epic price verification.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🏆 Career & Ranked Telemetry</h3>
      Season & account level, Victory Crowns, Battle Stars, <b>Habanero Ranked</b> (BR, Zero Build, Reload, Ballistic, Rocket Racing), Solo/Duo/Squad K/D, Epic friends, locker value estimate, and <b>Player Passport PNG</b> export.
    </td>
    <td width="50%" valign="top">
      <h3>💰 Wallet & Refunds</h3>
      Platform-by-platform V-Bucks breakdown, 3 refund tickets & next refill date, daily gifting limit (<code>x/5</code>), Support-A-Creator code, <code>common_core</code> purchase history, and <b>Save the World (PvE)</b> quests.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📦 Full Collection Browser</h3>
      Complete Battle Royale cosmetics database, <b>Fortnite Festival Jam Tracks</b>, and <b>Rocket Racing</b> bodies, decals & wheels with sub-millisecond Rust filtering and pagination (<b>0.2 ms</b>).
    </td>
    <td width="50%" valign="top">
      <h3>🗺️ Map & Patch Hub</h3>
      Up-to-date island map with full POI list, official Epic in-game news feed, and every newly added cosmetic from the latest patch.
    </td>
  </tr>
</table>

---

## 🖥️ Wallpaper Widget & Speed

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <h4>🖼️ Native Wallpaper Widget</h4>
      100% Rust + GTK4 (<code>Layer::Bottom</code>) on Wayland (Hyprland, Sway, Niri, KDE) and Win32 <code>HWND_BOTTOM</code> on Windows. Pinned above your wallpaper and strictly below windows.
    </td>
    <td width="33%" align="center" valign="top">
      <h4>⚡ 120Hz DMA-BUF GPU</h4>
      Hardware-accelerated Tauri v2 rendering on Linux (auto-detects Mesa <code>amdgpu</code> / <code>i915</code> / <code>xe</code> with software fallback) and ~15–24 virtualized DOM cards.
    </td>
    <td width="33%" align="center" valign="top">
      <h4>💾 Local NVMe Cache</h4>
      Custom <code>128×128</code> thumbnail disk caching for instant scrolling through thousands of skins without network lag or memory bloat.
    </td>
  </tr>
</table>

---

## 📥 Download

<div align="center">

| Platform | Package | Notes |
| :--- | :--- | :--- |
| **Windows 10 / 11** | `.exe` / `.msi` | Native installer + Win32 wallpaper widget |
| **Linux (Universal)** | `.AppImage` / `.deb` | 120Hz DMA-BUF GPU + software fallback |
| **Arch / CachyOS** | `.pkg.tar.zst` | Includes studio, GTK4 widget & `.desktop` entry |

<br />

[![Download Latest](https://img.shields.io/badge/DOWNLOAD%20LATEST%20RELEASE-00E5FF?style=for-the-badge&logo=github&logoColor=0B0E14)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)

</div>

<details>
<summary><b>⚙️ Linux Dependencies & Hyprland Config</b></summary>

<br />

**System packages:**
- **Arch / CachyOS:** `webkit2gtk-4.1 gtk4 gtk4-layer-shell libappindicator-gtk3 hicolor-icon-theme`
- **Debian / Ubuntu 24.04:** `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev libgtk-4-dev libgtk4-layer-shell-dev`

**Hyprland (`~/.config/hypr/hyprland.conf`):**
```ini
exec-once = dripkit-desktop
layerrule = blur, dripkit-desktop
layerrule = ignorezero, dripkit-desktop
```

</details>

---

## 🔒 Security

- **Official Epic Login:** Authenticates directly via `epicgames.com` with local `device_auth` saved **only on your drive** (`0600` permissions).
- **Zero Middleman Servers:** All traffic goes straight from your PC to `epicgames.com`, `api.epicgames.dev`, and `fortnite-api.com`.
- **Anti-Cheat Safe:** Strict CSP; never touches game files or memory. Every release ships with `SHA-256` hashes and a VirusTotal link.

---

<div align="center">

### ☕ Support DripKit

DripKit is built and maintained independently. If it saves you time or helps you craft cleaner combos, voluntary donations directly fund future updates.

<br />

[![Support DripKit](https://img.shields.io/badge/%E2%99%A5%20SUPPORT%20ON%20DONATIONALERTS-FF7A00?style=for-the-badge&labelColor=0B0E14)](https://www.donationalerts.com/r/monkeyzxc)

<br />

<sub>
  Found a bug or have an idea? Open an <a href="https://github.com/fitzgibbonslalit-coder/DripKit/issues">Issue</a>.<br /><br />
  Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.
</sub>

</div>

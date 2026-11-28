<div align="center">

<a href="https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest">
  <img src="assets/banner.png" alt="DripKit — Fortnite Companion Studio" width="100%" />
</a>

<br />
<br />

[![Release](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=for-the-badge&label=RELEASE&labelColor=0B0E14&color=00E5FF)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/fitzgibbonslalit-coder/DripKit/total?style=for-the-badge&label=DOWNLOADS&labelColor=0B0E14&color=8B5CF6)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![OS](https://img.shields.io/badge/OS-Linux%20%7C%20Windows-161B24?style=for-the-badge&labelColor=0B0E14)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Support](https://img.shields.io/badge/%E2%99%A5%20SUPPORT-DonationAlerts-FF7B1C?style=for-the-badge&labelColor=0B0E14)](https://www.donationalerts.com/r/monkeyzxc)

<br />

![Tauri v2](https://img.shields.io/badge/Tauri_v2-0B0E14?style=flat-square&logo=tauri&logoColor=00E5FF)
![Rust](https://img.shields.io/badge/Rust-0B0E14?style=flat-square&logo=rust&logoColor=FF7B1C)
![React 19](https://img.shields.io/badge/React_19-0B0E14?style=flat-square&logo=react&logoColor=00E5FF)
![GTK4 Layer Shell](https://img.shields.io/badge/GTK4_Wayland_Widget-0B0E14?style=flat-square&logo=gtk&logoColor=8B5CF6)
![Zero Backend](https://img.shields.io/badge/Zero_Third--Party_Backend-0B0E14?style=flat-square&color=00E676)

<br />

<p>
  <a href="#-core-modules">Modules</a> &nbsp;·&nbsp;
  <a href="#-architecture--performance">Engine & Widget</a> &nbsp;·&nbsp;
  <a href="#-download">Download</a> &nbsp;·&nbsp;
  <a href="#-security--privacy">Security</a> &nbsp;·&nbsp;
  <b><a href="README.ru.md">🇷🇺 Русская версия</a></b>
</p>

<br />

<img src="assets/preview-locker.png" alt="DripKit Locker & CIELAB Combo Studio" width="96%" />

</div>

<br />

> [!TIP]
> **7-Slot One-Click Equip + Shop-to-Locker Matching:** DripKit precomputes **4-color CIELAB** palettes for your entire locker, scores today's **Item Shop** against skins you already own, and equips full 7-slot combos (`Outfit`, `Back Bling`, `Pickaxe`, `Glider`, `Wrap`, `Kicks`, `Contrail` + style variants) straight into Fortnite via **EOS + LockerService v4**.

---

## ⚡ Core Modules

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 Locker & 7-Slot Combo Studio</h3>
      Authentic 3-zone Fortnite layout supporting <b>all 7 cosmetic slots</b> (including <code>Kicks</code> & <code>Contrails</code>) and outfit variant styles with locked-style indicators. Built-in <b>4-color CIELAB</b> combo matcher, live <code>FN</code> preset sync, 2-step confirmed equip into Fortnite, and instant <b>1920×1080 PNG</b> export & clipboard copy.
    </td>
    <td width="50%" valign="top">
      <h3>🛒 Item Shop, History & Locker Match</h3>
      Live <code>00:00 UTC</code> reset timer, rare-return badges (<b>300+ / 1000+ days</b>), local <b>Shop History</b> archive, automatic CIELAB color-match scores showing which shop items match your owned skins, and direct V-Bucks purchase with Epic server-side price verification.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🏆 Career, Habanero Ranked & Friend Duel</h3>
      Season & account level, Victory Crowns, Battle Stars, <b>Habanero Ranked</b> across BR, Zero Build, Reload, Ballistic & Rocket Racing, Solo/Duo/Squad K/D, head-to-head <b>Friend Duel</b> player lookup & comparison, locker value estimate, and <b>Player Passport PNG</b> export.
    </td>
    <td width="50%" valign="top">
      <h3>💰 Wallet, Refunds & Save the World</h3>
      Platform-by-platform V-Bucks breakdown, 3 refund tickets & next refill date, daily gift counter (<code>x/5</code>), one-click <b>Support-A-Creator</b> code switcher, <code>common_core</code> purchase history, and <b>Save the World (PvE)</b> quests.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📦 Collection & Extra Modes</h3>
      Full Battle Royale cosmetics database, <b>Fortnite Festival Jam Tracks</b>, and <b>Rocket Racing</b> bodies, decals & wheels — powered by an in-memory Rust search index with <b>0.2 ms</b> filtering & pagination plus global <code>Ctrl+K</code> Command Palette.
    </td>
    <td width="50%" valign="top">
      <h3>🗺️ Island Map, Calendar & Patch Hub</h3>
      Live island map with full POI breakdown, official Epic in-game news feed, Fortnite event calendar timeline, and every newly added cosmetic from the latest patch.
    </td>
  </tr>
</table>

---

## 🖥️ Architecture & Performance

<table>
  <tr>
    <td width="33%" valign="top">
      <h4>🖼️ Native Wallpaper Widget</h4>
      <b>Linux Wayland:</b> Standalone 100% Rust + GTK4 sidecar (<code>gtk4-layer-shell</code>, <code>Layer::Bottom</code>) for Hyprland, Sway, Niri & KDE — pinned above your wallpaper, strictly below open windows, talking to the Studio over a <code>0600</code> Unix socket.<br /><br />
      <b>Windows:</b> Compact desktop-pinned widget mode via Win32 <code>HWND_BOTTOM</code>.
    </td>
    <td width="33%" valign="top">
      <h4>⚡ 120Hz DMA-BUF GPU</h4>
      Auto-detects Mesa <code>amdgpu</code> / <code>i915</code> / <code>xe</code> DRM render nodes on Linux for silky 120Hz WebKitGTK rendering, with automatic fallback on pure NVIDIA setups (<code>safe</code> mode). Virtualized grids keep only ~15–24 cards mounted in DOM.
    </td>
    <td width="33%" valign="top">
      <h4>💾 Local NVMe Icon Cache</h4>
      Custom async image protocol with background prewarming (10-way semaphore) and a <b>350 MB LRU</b> local disk cache for zero-stutter scrolling across thousands of cosmetics.
    </td>
  </tr>
</table>

---

## 📥 Download

<div align="center">

| Platform | Format | Notes |
| :--- | :--- | :--- |
| **Windows 10 / 11** | `.exe` / `.msi` | Native Tauri installer + Win32 `HWND_BOTTOM` widget mode + System Tray |
| **Linux (Universal)** | `.AppImage` / `.deb` | 120Hz DMA-BUF GPU + software fallback + Wayland/X11 clipboard (`wl-copy`/`xclip`) |
| **Arch / CachyOS** | `.pkg.tar.zst` | Studio + native GTK4 Wayland wallpaper widget + `.desktop` launcher |

<br />

[![Download Latest Release](https://img.shields.io/badge/DOWNLOAD%20LATEST%20RELEASE-00E5FF?style=for-the-badge&logo=github&logoColor=0B0E14)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)

</div>

<details>
<summary><b>⚙️ Linux System Dependencies & Hyprland Config</b></summary>

<br />

**System packages:**
- **Arch / CachyOS:** `webkit2gtk-4.1 gtk4 gtk4-layer-shell libappindicator-gtk3 hicolor-icon-theme wl-clipboard`
- **Debian / Ubuntu 24.04:** `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev libgtk-4-dev libgtk4-layer-shell-dev wl-clipboard`

**Hyprland (`~/.config/hypr/hyprland.conf`):**
```ini
exec-once = dripkit-desktop
layerrule = blur, dripkit-desktop
layerrule = ignorezero, dripkit-desktop
```

</details>

---

## 🔒 Security & Privacy

> [!IMPORTANT]
> **Zero Third-Party Backends & Anti-Cheat Safe.** Sign-in happens exclusively inside the official `epicgames.com` login window (or Epic Device Code flow). Local `device_auth` credentials stay **strictly on your disk** (`0600` file permissions). All API requests go directly from your machine to `epicgames.com`, `api.epicgames.dev`, and `fortnite-api.com`. DripKit never touches game files or memory.

- Strict built-in **Content Security Policy (CSP)**.
- Every public binary release includes **SHA-256** checksums and a **VirusTotal** scan link.

---

<div align="center">

### ☕ Support DripKit

DripKit is built and maintained independently. If it saves you time or levels up your locker combos, voluntary donations directly fund updates and new features.

<br />

[![Support DripKit on DonationAlerts](https://img.shields.io/badge/%E2%99%A5%20SUPPORT%20ON%20DONATIONALERTS-FF7B1C?style=for-the-badge&labelColor=0B0E14)](https://www.donationalerts.com/r/monkeyzxc)

<br />

<sub>
  Found a bug or have an idea? Open an <a href="https://github.com/fitzgibbonslalit-coder/DripKit/issues">Issue</a> · See <a href="CHANGELOG.md">Changelog</a><br /><br />
  Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.
</sub>

</div>

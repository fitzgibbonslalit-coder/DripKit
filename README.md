<div align="center">

<img src="./public/dripkit-icon.png" alt="DripKit Logo" width="116" height="116" />

# DripKit

**Open-Source Fortnite Locker, Perceptual Combo Studio, Item Shop, Ranked Telemetry & HUD Overlay**

[**English**](./README.md) · [**Русский**](./README.ru.md) · [**Releases**](https://github.com/fitzgibbonslalit-coder/DripKit/releases) · [**Support Project**](https://www.donationalerts.com/r/monkeyzxc)

[![Release](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=flat-square&color=FF7B1C&label=release)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/fitzgibbonslalit-coder/DripKit/release.yml?style=flat-square&label=build)](https://github.com/fitzgibbonslalit-coder/DripKit/actions)
[![License: MIT](https://img.shields.io/badge/license-MIT-00E676?style=flat-square)](./LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-00E5FF?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Rust](https://img.shields.io/badge/Rust-1.85+-F74C00?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Donate](https://img.shields.io/badge/DonationAlerts-monkeyzxc-FF7B1C?style=flat-square&logo=heart&logoColor=white)](https://www.donationalerts.com/r/monkeyzxc)

</div>

---

**DripKit** is a lightweight native desktop companion for Fortnite built on **Tauri v2 + React 19 + TypeScript + Rust** for **Windows 10/11** and **Linux**.

It combines a 7-slot Combo Studio powered by perceptual **CIELAB** color matching, live locker equip via official **Epic EOS / LockerService v4**, a daily Item Shop rotation tracker with wishlist budget planning, **Habanero Ranked** & career telemetry with head-to-head friend duels, V-Bucks wallet & refund management, a compact **HUD Overlay**, and optional **Supabase RLS** cloud sync — without touching game files or anti-cheat.

---

## Highlights

| Module | What It Does |
| :--- | :--- |
| **Locker & Combo Studio** | 7 loadout slots (`Character`, `Back Bling`, `Pickaxe`, `Glider`, `Kicks`, `Contrail`, `Wrap`), Edit Style picker with locked-style indicators, perceptual **CIELAB K-Means++** palette matching, accent-color lock, 1080p PNG combo card export, **`DK1` share codes**, Community Hub publishing, and direct **Equip in Fortnite** (`LockerService v4`). |
| **Daily Item Shop** | Live `00:00 UTC` countdown, return-streak rarity badges (`150d+` / `300d+` / `1000d+` vaulted), automatic shop-to-locker color match filter, V-Bucks wishlist budget planner, merged Cloud + Local 90-day rotation archive, and server-verified V-Bucks purchases. |
| **Career, Ranked & Duels** | Season & account level, Victory Crowns, Battle Stars, **Habanero Ranked** gauges (`BR`, `Zero Build`, `Reload`, `Ballistic`, `Rocket Racing`), lifetime K/D & Winrate, live daily session delta (`+Matches`, `+Wins`, `+Kills`), 1080p Account Passport PNG, and **Head-to-Head Friend Duels** with match history. |
| **Wallet, Refunds & STW** | V-Bucks breakdown across platforms, Refund Tickets (`x/3`), daily gift quota (`x/5`), live **Support-A-Creator** switcher, `common_core` purchase history, and **Save the World (PvE)** Founder status & daily V-Bucks quests. |
| **Full Collection** | Instant Rust-paginated search (`<1 ms`) across all Battle Royale cosmetics, **Fortnite Festival Jam Tracks**, and **Rocket Racing** vehicles, filtered by chapter, rarity, series, styles, or Battle Pass exclusives. |
| **Island Map & Radar** | Local-timezone season countdown, live Epic server event flags, interactive high-res Battle Royale map (labeled & blank) with POI search, lobby news, and new patch cosmetics. |
| **Compact HUD Overlay** | Switch anytime via **`Ctrl + Shift + M`**, the top-bar **Overlay** button, or the system tray into a `410×650` floating HUD with **Always-on-Top (`Pin`)** support on Windows & Linux (plus native GTK4 `wlr-layer-shell` wallpaper mode on Wayland). |

---

## Architecture & Security

```mermaid
flowchart LR
  UI["React 19 + TypeScript UI\n(HubView & Compact HUD Overlay)"] <-->|"Typed Tauri v2 IPC\n+ vpimg:// Cache Protocol"| Core["Rust Core (vaultpulse-core)\nCIELAB K-Means++ • Pagination • SWR Cache"]
  Core <-->|"HTTPS Direct"| FNAPI["Fortnite-API.com v1/v2"]
  Core <-->|"OAuth / EOS / MCP / Habanero"| Epic["Official Epic Games Services"]
  Core <-->|"Win32 DPAPI (Windows)\n0600 Atomic File (Linux)"| Disk[("Local Encrypted Storage\nepic_device_auth.json")]
  UI <-->|"Publishable Key + Strict RLS"| Supa[("Supabase Cloud (Optional)\nPresets • Community Combos • Duels")]
```

- **Zero Game-Memory Access:** DripKit never reads or modifies Fortnite process memory, PAK files, or Easy Anti-Cheat. Everything runs over standard HTTPS APIs.
- **OS-Encrypted Epic Credentials:** Your persistent `device_auth` session is encrypted locally via **Win32 DPAPI (`CryptProtectData`)** on Windows and written atomically with **`0600`** owner-only permissions on Linux. Epic tokens are never sent to any third-party backend.
- **3 Sign-In Modes:** 1-click **System Browser Device Code** (`epicgames.com/activate` — works seamlessly with Google, PlayStation, Xbox, Steam, and saved browser 2FA), isolated **In-App WebView2 Window**, or manual **`authorizationCode`** paste.
- **Row-Level Security (RLS) Cloud Sync:** Cloud sync is completely optional. All 6 PostgreSQL tables in Supabase enforce `ENABLE` + `FORCE ROW LEVEL SECURITY` scoped to `(select auth.uid())`.
- **Offline-Resilient SWR Cache:** Local NVMe icon caching (`vpimg://`), batch CIELAB palette pre-computation, and stale-while-revalidate JSON fallbacks keep your locker and combo studio responsive even during API rate limits or network drops.

---

## Installation

### Prebuilt Releases (Recommended)
Download the latest installer for your OS from [**GitHub Releases**](https://github.com/fitzgibbonslalit-coder/DripKit/releases):
- **Windows 10 / 11 (x64):** `.msi` or `.exe` installer
- **Linux (x64):** `.AppImage` or `.deb` package

> **Note on Windows SmartScreen:** Because DripKit is a free open-source project without a paid EV certificate, Windows may show a *"Windows protected your PC"* prompt on first launch — click **More info → Run anyway**.

### Arch Linux / CachyOS (`PKGBUILD`)
```bash
git clone https://github.com/fitzgibbonslalit-coder/DripKit.git
cd DripKit/packaging/arch
makepkg -si
```

---

## Building from Source

### Prerequisites
- **Node.js** `22+`
- **Rust** `stable` (`cargo` + `rustc`)
- **Windows:** Visual Studio 2022 C++ Build Tools + WebView2 Runtime (preinstalled on Windows 10/11)
- **Ubuntu / Debian:**
  ```bash
  sudo apt-get update
  sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libgtk-4-dev libgtk4-layer-shell-dev
  ```

### Quick Start
```bash
git clone https://github.com/fitzgibbonslalit-coder/DripKit.git
cd DripKit

# 1. Install frontend dependencies
npm install

# 2. Configure environment variables (optional for cloud sync)
cp .env.example .env

# 3. Run in development mode (stages sidecar + launches Tauri v2)
npm run tauri:dev

# 4. Build optimized production installers
npm run tauri:build
```

### Keyboard Shortcuts
| Shortcut | Action |
| :--- | :--- |
| `Ctrl + K` | Open Global Command Palette (instant skin, friend duel, or tab jump) |
| `Ctrl + Shift + M` | Toggle between Full Hub (`1280×820`) and Compact HUD Overlay (`410×650`) |
| `Esc` | Close active modal / dialog |

---

## Environment Variables (`.env`)

Copy [`.env.example`](./.env.example) to `.env`. Never commit `.env` or secret (`service_role` / `sb_secret_*`) keys.

| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | Optional | Supabase project URL (`https://<project-ref>.supabase.co`) for Cloud Sync & Community Combos. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Optional | Supabase publishable client key (`sb_publishable_...`), safe for RLS-protected desktop clients. |
| `VITE_SUPABASE_ANON_KEY` | Optional | Legacy fallback if using an older Supabase project with JWT `anon` keys. |
| `VITE_DONATION_ALERTS_URL` | Optional | Support link opened from the header, Settings, and Command Palette. |

---

## API Contract & Hyprland Setup

- **Postman Collection:** [`postman/vaultpulse-api-collection.json`](./postman/vaultpulse-api-collection.json) documents all 29 live requests across Fortnite-API.com v1/v2, Epic OAuth / EOS Connect / MCP / LockerService v4 / Habanero / StatsProxy, and Supabase PostgREST.
- **Hyprland Wayland Wallpaper Rules (`~/.config/hypr/hyprland.conf`):**
  ```ini
  exec-once = vaultpulse-desktop
  layerrule = blur, vaultpulse-desktop
  layerrule = ignorezero, vaultpulse-desktop
  ```

---

## Support the Project

DripKit is 100% free, open-source, and ad-free. If you enjoy using it, you can support development on **DonationAlerts**:

- **Support monkeyzxc:** https://www.donationalerts.com/r/monkeyzxc

---

## License & Legal Disclaimer

Licensed under the [**MIT License**](./LICENSE).

*Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.*

# VaultPulse v0.2.0

**Open-source Fortnite Companion Studio & Native Wayland Wallpaper Widget** (Linux & Windows).  
Полноценный десктопный компаньон в эстетике Fortnite × Stitch: живой шкафчик и конструктор комбо с прямым надеванием на аккаунт через Epic EOS, магазин дня с оценкой редкости, рейтинговая телеметрия (Habanero Ranked + BR K/D), кошелёк V-Bucks с билетами возврата, коллекции Festival/Racing и карта острова.

---

## Возможности / Key Features

### 1. 6 вкладок Fortnite Lobby (`src` + Tauri v2)
- **ШКАФЧИК (`Locker & Combo Studio`)**:
  - Оригинальная 3-зонная раскладка Fortnite: 5 слотов снаряжения (`Персонаж`, `Спина`, `Кирка`, `Дельтаплан`, `Обёртка`), подиум со стилями (и замочками на неразблокированных стилях) + AI-подбор по 4-цветной палитре **CIELAB**, экспорт карточки комбо в **PNG (`1920×1080`)**.
  - Подгрузка **текущего скина из лобби** и **игровых пресетов (`FN`)** через **EOS Connect + `LockerService v4`**, а также безопасное надевание собранного комбо прямо в Fortnite (с 2-ступенчатым подтверждением).
- **МАГАЗИН (`Item Shop`)**:
  - Ежедневный магазин с таймером сброса (`00:00 UTC`), рейтингом редкости возвратов (`300+ / 1000+ дней`), фильтрами по секциям, главам, стилям и совпадениям со шкафчиком, плюс прямой покупкой за V-Bucks с проверкой цены на сервере Epic.
- **ПРОФИЛЬ И РАНГ (`Career & Ranked`)**:
  - Уровень сезона и аккаунта, короны побед, боевые звёзды, **Habanero Ranked** (Battle Royale, Zero Build, Reload, Ballistic, Rocket Racing), **BR-статистика (Solo / Duo / Squad + K/D)**, друзья Epic, оценка стоимости шкафчика и экспорт **Паспорта игрока в PNG**.
- **КОШЕЛЁК (`Wallet & Refunds`)**:
  - Разбивка баланса V-Bucks по платформам, 3 билета возврата и дата следующего, лимит подарков (`x/5`), код автора (Support-A-Creator), история покупок `common_core` и квесты **Save the World (PvE)**.
- **КОЛЛЕКЦИЯ (`Collection`)**:
  - Вся база косметики Battle Royale, **Jam Tracks** (Fortnite Festival) и кузова/декали/колёса **Rocket Racing** с серверной фильтрацией и пагинацией в Rust (`0.2 ms`).
- **КАРТА И ПАТЧ (`Map & Patch`)**:
  - Актуальная карта острова со списком локаций (POI), свежие внутриигровые новости Epic и список новых предметов последнего патча.

### 2. Производительность и архитектура
- **120Hz DMA-BUF GPU ускорение**: автоматическое определение Mesa `amdgpu` / `i915` / `xe` рендер-ноды на гибридных ноутбуках Linux (`./run.sh safe` остаётся как software fallback).
- **Протокол `vpimg://` + NVMe кэш миниатюр**: локальное кэширование `128×128` иконок и оконная виртуализация списков (~15–24 карточки в DOM вместо тысяч нод).
- **Нативный оверлей-виджет `vaultpulse-desktop`** (`crates/vaultpulse-desktop`):
  - **100% Rust + GTK4 + `gtk4-layer-shell` (`Layer::Bottom`)** на Wayland (Hyprland, Sway, Niri, KDE Wayland) с автоконтролем Z-order и на Windows через Win32 `HWND_BOTTOM`.
  - Работает поверх обоев и строго под окнами, показывает таймер шопа, баланс V-Bucks, вишлист и возвраты, открывая нужный предмет в основном окне по локальному IPC.

### 3. Приватность и безопасность
- Вход в Epic Games проходит напрямую через официальное окно авторизации `epicgames.com` с локальным `device_auth` (файл сохраняется **только на вашем диске** с правами `0600`).
- Никаких сторонних бэкенд-серверов: все запросы идут напрямую с вашего ПК к `epicgames.com` / `api.epicgames.dev` / `fortnite-api.com`.
- Встроенный строгий **CSP** в `tauri.conf.json`.

---

## Быстрый старт / Quick Start

### Локальный запуск из репозитория (Linux)
```bash
git clone <repo-url>
cd vaultpulse
npm install

# Сборка оверлея + фронтенда + Tauri-студии (release):
npm run tauri:build

# Или быстрый запуск предсобранных бинарников:
./run.sh          # Студия (Hardware 120Hz GPU) + автозапуск виджета
./run.sh safe     # Режим совместимости без DMA-BUF
./run.sh widget   # Только нативный GTK4-виджет рабочего стола
./run.sh dev      # Горячая перезагрузка (vite + tauri dev)
```

### Arch Linux / CachyOS (`PKGBUILD`)
В репозитории есть готовый [`packaging/arch/PKGBUILD`](packaging/arch/PKGBUILD):
```bash
cd packaging/arch
makepkg -si
```
Устанавливает `/usr/bin/vaultpulse`, `/usr/bin/vaultpulse-desktop`, иконки и `.desktop`-ярлык.

### Hyprland (`~/.config/hypr/hyprland.conf`)
```ini
exec-once = vaultpulse-desktop
layerrule = blur, vaultpulse-desktop
layerrule = ignorezero, vaultpulse-desktop
```

---

## Системные зависимости (Linux)
- **Debian / Ubuntu 24.04**: `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libgtk-4-dev libgtk4-layer-shell-dev`
- **Arch / CachyOS**: `webkit2gtk-4.1 gtk4 gtk4-layer-shell libappindicator-gtk3 hicolor-icon-theme`

---

## Лицензия и дисклеймер (Epic Fan Content Policy)
- Лицензия: [MIT](LICENSE).
- *Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.*
- Неофициальный open-source компаньон; не модифицирует файлы игры и не взаимодействует с античитом.

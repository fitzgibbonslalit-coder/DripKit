# DripKit v0.3.0

**Open-source Fortnite Locker, Perceptual Combo Studio, Item Shop, Cloud Sync & Desktop Widget** (Windows & Linux, Tauri v2 + React 19 + TypeScript + Rust).

Полноценный десктопный компаньон Fortnite: 7-слотовый шкафчик и конструктор комбо с перцептивным подбором цветов в пространстве **CIELAB**, прямым надеванием сетов через **EOS Connect + `LockerService v4`**, ежедневный магазин с архивом ротаций и вишлистом, облачная синхронизация и лента публичных сборок в **Supabase**, рейтинговая телеметрия (**Habanero Ranked + BR K/D + Дуэли друзей**), кошелёк V-Bucks с возвратами и карта острова.

---

## Основные возможности

### 1. 6 разделов главного хаба
- **ШКАФЧИК (`Combo Studio`)**:
  - 7 слотов снаряжения (`Персонаж`, `Спина`, `Кирка`, `Дельтаплан`, `Кроссовки Kicks`, `След падения`, `Обёртка`), выбор и сохранение стилей (`Edit Styles`), подбор по палитре **CIELAB K-Means++**, экспорт 1080p-карточки сета в PNG и буфер обмена.
  - Автономные коды **`DK1-...`** (с полной обратной совместимостью с `VP1-...`), публикация сетов в **Сборки сообщества** и безопасное надевание комбо прямо на сервер Fortnite.
- **МАГАЗИН (`Item Shop`)**:
  - Актуальная витрина Fortnite с таймером обновления (`00:00 UTC`), индексом редкости возвратов (`150+ / 300+ дней`), планировщиком бюджета вишлиста, объединённым облачным и локальным архивом ротаций и покупкой за V-Bucks с проверкой цены.
- **ПРОФИЛЬ И РАНГИ (`Career & Ranked`)**:
  - Уровень сезона и аккаунта, короны побед, **Habanero Ranked**, боевая статистика, трекер текущей сессии, экспорт паспорта игрока в PNG и **Дуэли статистики (`FriendDuelModal`)** с сохранением истории матчей.
- **КОШЕЛЁК (`Wallet & Refunds`)**:
  - Баланс V-Bucks по платформам, билеты возврата (`x/3`), дневной лимит подарков (`x/5`), управление кодом автора (`Support-A-Creator`), история покупок и ежедневные задания **Save the World (PvE)**.
- **КАТАЛОГ (`Collection`)**:
  - Полная база Battle Royale, **Jam Tracks** (Fortnite Festival) и транспорта **Rocket Racing** с мгновенной пагинацией на стороне Rust.
- **КАРТА И НОВОСТИ (`Island & Patch`)**:
  - Радар конца сезона и активных серверных флагов Epic в локальном часовом поясе, интерактивная карта острова с POI, новости лобби и новинки текущего патча.

### 2. Безопасность и надёжность
- **Шифрование сессии Epic Games**: `epic_device_auth.json` шифруется через **Win32 DPAPI (`CryptProtectData`)** на Windows и сохраняется атомарно с правами **`0600`** на Linux.
- **Защита от сбоев сети**: SWR-кэш на диске для магазина, каталога, карты и профиля при обрывах соединения или `429/5xx`, автоматическое переобновление `eg1`/EOS-токенов при `401/403` через singleflight-мьютекс.
- **Supabase RLS**: все 6 таблиц (`user_profiles`, `saved_presets`, `public_combos`, `public_combo_likes`, `shop_history_snapshots`, `friend_duels`) защищены `ENABLE` + `FORCE ROW LEVEL SECURITY`.

---

## Настройка окружения (`.env`)

Скопируйте [`.env.example`](.env.example) в `.env`:

```bash
cp .env.example .env
```

Переменные окружения:
- `VITE_SUPABASE_URL` — URL проекта Supabase (`https://<project-ref>.supabase.co`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` — публичный ключ Supabase (`sb_publishable_...`)
- `VITE_SUPABASE_ANON_KEY` — опциональный fallback для старых проектов с `anon` JWT
- `VITE_DONATION_ALERTS_URL` — ссылка поддержки проекта (`https://www.donationalerts.com/r/monkeyzxc`)

---

## Сборка и запуск

### Windows / Linux (Разработка и Release)
```bash
npm install

# Проверка типов и сборка фронтенда
npm run build

# Запуск в режиме разработки (подготовка sidecar + Tauri v2)
npm run tauri:dev

# Полная релизная сборка инсталляторов (.msi / .exe / .deb / .AppImage)
npm run tauri:build
```

### Arch Linux / CachyOS (`PKGBUILD`)
```bash
cd packaging/arch
makepkg -si
```

---

## Поддержка проекта
Поддержать разработку DripKit можно на **DonationAlerts**: https://www.donationalerts.com/r/monkeyzxc

## Лицензия и дисклеймер
- Лицензия: [MIT](LICENSE).
- *Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.*

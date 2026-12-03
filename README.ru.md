<div align="center">

<img src="./public/dripkit-icon.png" alt="DripKit Logo" width="116" height="116" />

# DripKit

**Открытый десктопный компаньон Fortnite: Шкафчик, Комбо-студия CIELAB, Магазин, Ранги и HUD-оверлей**

[**English**](./README.md) · [**Русский**](./README.ru.md) · [**Скачать релиз**](https://github.com/fitzgibbonslalit-coder/DripKit/releases) · [**Поддержать проект**](https://www.donationalerts.com/r/monkeyzxc)

[![Release](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=flat-square&color=FF7B1C&label=release)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/fitzgibbonslalit-coder/DripKit/release.yml?style=flat-square&label=build)](https://github.com/fitzgibbonslalit-coder/DripKit/actions)
[![License: MIT](https://img.shields.io/badge/license-MIT-00E676?style=flat-square)](./LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-00E5FF?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Rust](https://img.shields.io/badge/Rust-1.85+-F74C00?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Donate](https://img.shields.io/badge/DonationAlerts-monkeyzxc-FF7B1C?style=flat-square&logo=heart&logoColor=white)](https://www.donationalerts.com/r/monkeyzxc)

</div>

---

**DripKit** — быстрый нативный десктопный компаньон для Fortnite на базе **Tauri v2 + React 19 + TypeScript + Rust** для **Windows 10/11** и **Linux**.

Приложение объединяет 7-слотовый конструктор комбо с перцептивным подбором цветов в пространстве **CIELAB**, прямое надевание сетов на аккаунт через **Epic EOS / LockerService v4**, витрину ежедневного магазина с планировщиком вишлиста, рейтинговую телеметрию **Habanero Ranked** и дуэли со статистикой друзей, кошелёк V-Bucks с возвратами, компактный **HUD-оверлей** поверх окон и опциональную облачную синхронизацию **Supabase RLS** — без вмешательства в файлы игры и античит.

---

## Ключевые возможности

| Раздел | Что умеет |
| :--- | :--- |
| **Шкафчик и Комбо-студия** | 7 слотов снаряжения (`Персонаж`, `Спина`, `Кирка`, `Дельтаплан`, `Кроссовки Kicks`, `След падения`, `Обёртка`), выбор стилей (`Edit Styles`) с индикацией закрытых вариантов, автоподбор по палитре **CIELAB K-Means++**, фиксация акцентного цвета, экспорт карточек `1920×1080 PNG`, офлайн-коды **`DK1`**, публикация в ленту сообщества и кнопка **«Надеть в Fortnite»** (`LockerService v4`). |
| **Магазин дня** | Таймер обновления (`00:00 UTC`), бейджи редкости возврата из хранилища (`150д+` / `300д+` / `1000д+`), автофильтр вещей из сегодняшнего шопа под твои скины, калькулятор бюджета вишлиста в V-Bucks, объединённый облачный и локальный архив ротаций (до 90 дней) и покупка предметов с проверкой цены на сервере Epic. |
| **Профиль, Ранги и Дуэли** | Уровень сезона и аккаунта, короны побед, боевые звёзды, шкалы **Habanero Ranked** (`BR`, `Zero Build`, `Reload`, `Ballistic`, `Rocket Racing`), K/D и винрейт, трекер текущей игровой сессии (`+Матчи`, `+Победы`, `+Киллы`), экспорт Паспорта игрока в `1080p PNG` и **Дуэли статистики с друзьями** с журналом матчей. |
| **Кошелёк, Возвраты и PvE** | Разбивка баланса V-Bucks по платформам, билеты возврата (`x/3`), дневной лимит подарков (`x/5`), живая смена кода автора (**Support-A-Creator**), история покупок `common_core` и статус Основателя + дейлики **Сражения с Бурей (STW)**. |
| **Полный каталог** | Мгновенная Rust-пагинация (`<1 мс`) по всей базе Battle Royale, джем-трекам **Fortnite Festival** и транспорту **Rocket Racing** с фильтрами по главам, сериям, стилям и эксклюзивам Боевого пропуска. |
| **Карта и Радар сезона** | Таймер конца сезона в локальном часовом поясе, активные серверные ивенты Epic, интерактивная карта острова (с названиями локаций и чистая), поиск по POI, новости лобби и новинки патча. |
| **Компактный HUD-оверлей** | Мгновенное переключение по **`Ctrl + Shift + M`**, кнопке **«ОВЕРЛЕЙ»** в шапке или из системного трея в компактный виджет `410×650` с закреплением поверх всех окон (**Pin**) на Windows и Linux (плюс нативный обойный режим GTK4 `wlr-layer-shell` на Wayland). |

---

## Архитектура и безопасность

```mermaid
flowchart LR
  UI["React 19 + TypeScript UI\n(Полный Хаб и HUD-оверлей)"] <-->|"Типизированный IPC Tauri v2\n+ протокол кэша vpimg://"| Core["Ядро Rust (vaultpulse-core)\nCIELAB K-Means++ • Пагинация • SWR-кэш"]
  Core <-->|"Прямой HTTPS"| FNAPI["Fortnite-API.com v1/v2"]
  Core <-->|"OAuth / EOS / MCP / Habanero"| Epic["Официальные сервисы Epic Games"]
  Core <-->|"Win32 DPAPI (Windows)\n0600 атомарный файл (Linux)"| Disk[("Локальное шифрование\nepic_device_auth.json")]
  UI <-->|"Publishable Key + строгий RLS"| Supa[("Supabase Cloud (опционально)\nПресеты • Сборки • Дуэли")]
```

- **Нулевое взаимодействие с процессом игры:** DripKit не читает память процесса Fortnite, не трогает PAK-архивы и никак не пересекается с Easy Anti-Cheat. Вся работа идёт по официальным HTTPS-эндпоинтам.
- **Локальное шифрование сессии средствами ОС:** файл `epic_device_auth.json` шифруется через **Win32 DPAPI (`CryptProtectData`)** на Windows и записывается атомарно с правами **`0600`** на Linux. Токены Epic никогда не покидают твой компьютер.
- **3 удобных способа входа в Epic Games:** вход в 1 клик через **основной браузер (`epicgames.com/activate`)** с поддержкой Google, PlayStation, Xbox, Steam и сохранённых кук, изолированное **встроенное окно WebView2** или ручная вставка `authorizationCode`.
- **Защита данных в облаке (Supabase RLS):** облачная синхронизация полностью опциональна; все 6 таблиц в PostgreSQL закрыты политиками `ENABLE` + `FORCE ROW LEVEL SECURITY` с проверкой `(select auth.uid())`.
- **Офлайн-устойчивость:** локальный кэш иконок `vpimg://`, пакетный предрасчёт палитр шкафчика и SWR-фолбэк сохраняют работоспособность приложения даже при обрывах сети или лимитах `429`.

---

## Установка

### Готовые установщики (рекомендуется)
Скачай актуальную сборку для своей системы в разделе [**GitHub Releases**](https://github.com/fitzgibbonslalit-coder/DripKit/releases):
- **Windows 10 / 11 (x64):** установщик `.msi` или `.exe`
- **Linux (x64):** пакет `.AppImage` или `.deb`

> **Примечание про Windows SmartScreen:** так как проект бесплатный и с открытым кодом (без платного коммерческого EV-сертификата), при первом запуске установщика Windows может показать окно *«Система Windows защитила ваш компьютер»* — нажми **«Подробнее» → «Выполнить в любом случае»**.

### Arch Linux / CachyOS (`PKGBUILD`)
```bash
git clone https://github.com/fitzgibbonslalit-coder/DripKit.git
cd DripKit/packaging/arch
makepkg -si
```

---

## Сборка из исходников

### Требования
- **Node.js** `22+`
- **Rust** `stable` (`cargo` + `rustc`)
- **Windows:** Visual Studio 2022 C++ Build Tools + WebView2 Runtime (уже встроен в Windows 10/11)
- **Ubuntu / Debian:**
  ```bash
  sudo apt-get update
  sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libgtk-4-dev libgtk4-layer-shell-dev
  ```

### Команды запуска и сборки
```bash
git clone https://github.com/fitzgibbonslalit-coder/DripKit.git
cd DripKit

# 1. Установка зависимостей фронтенда
npm install

# 2. Настройка переменных окружения (опционально для облака)
cp .env.example .env

# 3. Запуск в режиме разработки (сборка sidecar + Tauri v2)
npm run tauri:dev

# 4. Сборка релизных установщиков (.msi / .exe / .AppImage / .deb)
npm run tauri:build
```

### Горячие клавиши
| Сочетание | Действие |
| :--- | :--- |
| `Ctrl + K` | Глобальная командная палитра (быстрый поиск скина, дуэли с другом или вкладки) |
| `Ctrl + Shift + M` | Переключение между полным хабом (`1280×820`) и компактным HUD-оверлеем (`410×650`) |
| `Esc` | Закрыть открытое модальное окно |

---

## Переменные окружения (`.env`)

Скопируй [`.env.example`](./.env.example) в `.env`. Никогда не коммить `.env` и секретные ключи (`service_role` / `sb_secret_*`).

| Переменная | Обязательна | Назначение |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | Нет | URL проекта Supabase (`https://<project-ref>.supabase.co`) для синхронизации и сборок сообщества. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Нет | Публичный ключ клиента Supabase (`sb_publishable_...`), безопасный при включённом RLS. |
| `VITE_SUPABASE_ANON_KEY` | Нет | Резервный ключ для старых проектов Supabase с форматом JWT `anon`. |
| `VITE_DONATION_ALERTS_URL` | Нет | Ссылка поддержки автора в шапке, настройках и командной палитре. |

---

## API-коллекция и конфиг Hyprland

- **Коллекция Postman:** файл [`postman/vaultpulse-api-collection.json`](./postman/vaultpulse-api-collection.json) содержит все 29 рабочих запросов к Fortnite-API.com v1/v2, Epic OAuth / EOS Connect / MCP / LockerService v4 / Habanero / StatsProxy и Supabase PostgREST.
- **Правила для обойного виджета в Hyprland (`~/.config/hypr/hyprland.conf`):**
  ```ini
  exec-once = vaultpulse-desktop
  layerrule = blur, vaultpulse-desktop
  layerrule = ignorezero, vaultpulse-desktop
  ```

---

## Поддержка разработки

DripKit полностью бесплатен, с открытым исходным кодом и без рекламы. Поддержать автора и развитие проекта можно на **DonationAlerts**:

- **Поддержать monkeyzxc:** https://www.donationalerts.com/r/monkeyzxc

---

## Лицензия и правовой дисклеймер

Распространяется под лицензией [**MIT**](./LICENSE).

*Часть используемых материалов является товарными знаками и/или объектами авторского права Epic Games, Inc. Все права принадлежат Epic. Данный продукт не является официальным и не одобрен Epic Games.*

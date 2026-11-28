<div align="center">

# ⚡ DripKit

**Лёгкий компаньон для Fortnite и нативный обойный виджет рабочего стола (Linux & Windows).**

[English](README.md) · [Русский](README.ru.md)

[![Последний релиз](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=for-the-badge&color=FF7A00)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Скачивания](https://img.shields.io/github/downloads/fitzgibbonslalit-coder/DripKit/total?style=for-the-badge&color=00E5FF)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![Поддержать DripKit](https://img.shields.io/badge/%E2%99%A5%20%D0%9F%D0%BE%D0%B4%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D1%82%D1%8C-DonationAlerts-FF7A00?style=for-the-badge)](https://www.donationalerts.com/r/monkeyzxc)

<br />

<img src="assets/preview-locker.png" alt="DripKit — Шкафчик и конструктор комбо" width="900" />

</div>

---

## ✨ Возможности

### 1. Шесть вкладок Fortnite Lobby
- **🎨 Шкафчик и конструктор комбо:** 3-зонная раскладка Fortnite (`Персонаж`, `Спина`, `Кирка`, `Дельтаплан`, `Обёртка`), подиум со стилями (и замочками на неразблокированных), умный подбор комбо по 4-цветной палитре **CIELAB**, экспорт карточки комбо в **PNG (`1920×1080`)**, подгрузка текущего скина из лобби и пресетов (`FN`) через **EOS Connect + `LockerService v4`**, а также безопасное надевание прямо в Fortnite (с 2-ступенчатым подтверждением).
- **🛒 Магазин дня:** таймер сброса (`00:00 UTC`), рейтинг редкости возвратов (`300+ / 1000+ дней`), фильтры по секциям, главам, стилям и совпадениям со шкафчиком, плюс покупка за V-Bucks с проверкой цены на сервере Epic.
- **🏆 Профиль и ранг:** уровень сезона и аккаунта, короны побед, боевые звёзды, **Habanero Ranked** (Battle Royale, Zero Build, Reload, Ballistic, Rocket Racing), BR-статистика (`Solo / Duo / Squad + K/D`), друзья Epic, оценка стоимости шкафчика и экспорт **Паспорта игрока в PNG**.
- **💰 Кошелёк и возвраты:** баланс V-Bucks по платформам, 3 билета возврата и дата следующего, лимит подарков (`x/5`), код автора (Support-A-Creator), история покупок `common_core` и квесты **Save the World (PvE)**.
- **📦 Коллекция:** вся база косметики Battle Royale, **Jam Tracks** (Fortnite Festival) и кузова/декали/колёса **Rocket Racing** с мгновенной фильтрацией и пагинацией на Rust (`0.2 ms`).
- **🗺️ Карта и патч:** актуальная карта острова со списком POI, свежие новости Epic и новинки последнего патча.

### 2. Нативный виджет и производительность
- **🖼️ Нативный обойный виджет:** написан на **100% Rust + GTK4 (`gtk4-layer-shell`, `Layer::Bottom`)** для **Wayland** (Hyprland, Sway, Niri, KDE Wayland) и через Win32 `HWND_BOTTOM` на **Windows**. Висит прямо поверх обоев и строго под окнами — показывает таймер шопа, баланс V-Bucks, вишлист и редкие возвраты, открывая нужный предмет по клику.
- **⚡ Движок Tauri v2 + Rust:** аппаратное **120Hz DMA-BUF GPU-ускорение** на Linux (с автоопределением Mesa и software-режимом совместимости), локальный NVMe-кэш миниатюр (`128×128`) и виртуализация списков (~15–24 карточки в DOM).

### 3. Приватность и безопасность
- **Прямой вход в Epic Games:** авторизация через официальное окно `epicgames.com` с локальным `device_auth` (**хранится только на вашем ПК** с правами `0600`).
- **Никаких сторонних серверов:** запросы идут напрямую к `epicgames.com`, `api.epicgames.dev` и `fortnite-api.com`.
- **Безопасность:** строгий встроенный CSP; программа не трогает файлы игры и не взаимодействует с античитом.

---

## 📥 Скачать и установить

1. Перейди на страницу [**Последнего релиза**](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest).
2. Скачай сборку под свою систему:
   - **Windows:** установщик `.exe` / `.msi`
   - **Linux:** `.AppImage`, `.deb` или пакет для Arch/CachyOS (`.pkg.tar.zst`)
3. *(По желанию)* Сверь контрольную сумму `SHA-256` и отчёт VirusTotal в описании релиза.
4. Запусти **DripKit** и войди в аккаунт Epic Games для синхронизации шкафчика.

<details>
<summary><b>Зависимости Linux и автозапуск виджета в Hyprland</b></summary>

**Зависимости:**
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

## ☕ Поддержать проект

DripKit развивается в одиночку. Любая добровольная поддержка ускоряет выход новых фич и обновлений:

[![Поддержать DripKit](https://img.shields.io/badge/%E2%99%A5%20%D0%9F%D0%BE%D0%B4%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D1%82%D1%8C-DonationAlerts-FF7A00?style=for-the-badge)](https://www.donationalerts.com/r/monkeyzxc)

Нашёл баг или есть идея? Создай [**Issue**](https://github.com/fitzgibbonslalit-coder/DripKit/issues).

---

> **Дисклеймер (Epic Fan Content Policy):** Часть используемых материалов является товарными знаками и/или объектами авторского права Epic Games, Inc. Все права принадлежат Epic. Этот проект является неофициальным и не одобрен Epic Games.

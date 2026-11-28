<div align="center">

<a href="https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest">
  <img src="assets/banner.png" alt="DripKit — Компаньон для Fortnite" width="100%" />
</a>

<br />
<br />

[![Релиз](https://img.shields.io/github/v/release/fitzgibbonslalit-coder/DripKit?style=for-the-badge&label=%D0%A0%D0%95%D0%9B%D0%98%D0%97&labelColor=0B0E14&color=00E5FF)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Скачивания](https://img.shields.io/github/downloads/fitzgibbonslalit-coder/DripKit/total?style=for-the-badge&label=%D0%A1%D0%9A%D0%90%D0%A7%D0%98%D0%92%D0%90%D0%9D%D0%98%D0%AF&labelColor=0B0E14&color=8B5CF6)](https://github.com/fitzgibbonslalit-coder/DripKit/releases)
[![ОС](https://img.shields.io/badge/%D0%9E%D0%A1-Linux%20%7C%20Windows-161B24?style=for-the-badge&labelColor=0B0E14)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)
[![Поддержать](https://img.shields.io/badge/%E2%99%A5%20%D0%9F%D0%9E%D0%94%D0%94%D0%95%D0%A0%D0%96%D0%90%D0%A2%D0%AC-DonationAlerts-FF7B1C?style=for-the-badge&labelColor=0B0E14)](https://www.donationalerts.com/r/monkeyzxc)

<br />

![Tauri v2](https://img.shields.io/badge/Tauri_v2-0B0E14?style=flat-square&logo=tauri&logoColor=00E5FF)
![Rust](https://img.shields.io/badge/Rust-0B0E14?style=flat-square&logo=rust&logoColor=FF7B1C)
![React 19](https://img.shields.io/badge/React_19-0B0E14?style=flat-square&logo=react&logoColor=00E5FF)
![GTK4 Layer Shell](https://img.shields.io/badge/GTK4_Wayland_Widget-0B0E14?style=flat-square&logo=gtk&logoColor=8B5CF6)
![Zero Backend](https://img.shields.io/badge/Zero_Third--Party_Backend-0B0E14?style=flat-square&color=00E676)

<br />

<p>
  <a href="#-%D0%BE%D1%81%D0%BD%D0%BE%D0%B2%D0%BD%D1%8B%D0%B5-%D0%BC%D0%BE%D0%B4%D1%83%D0%BB%D0%B8">Модули</a> &nbsp;·&nbsp;
  <a href="#-%D0%B0%D1%80%D1%85%D0%B8%D1%82%D0%B5%D0%BA%D1%82%D1%83%D1%80%D0%B0-%D0%B8-%D0%B2%D0%B8%D0%B4%D0%B6%D0%B5%D1%82">Движок и виджет</a> &nbsp;·&nbsp;
  <a href="#-%D1%81%D0%BA%D0%B0%D1%87%D0%B0%D1%82%D1%8C">Скачать</a> &nbsp;·&nbsp;
  <a href="#-%D0%B1%D0%B5%D0%B7%D0%BE%D0%BF%D0%B0%D1%81%D0%BD%D0%BE%D1%81%D1%82%D1%8C-%D0%B8-%D0%BF%D1%80%D0%B8%D0%B2%D0%B0%D1%82%D0%BD%D0%BE%D1%81%D1%82%D1%8C">Безопасность</a> &nbsp;·&nbsp;
  <b><a href="README.md">🇬🇧 English version</a></b>
</p>

<br />

<img src="assets/preview-locker.png" alt="DripKit — Шкафчик и конструктор комбо CIELAB" width="96%" />

</div>

<br />

> [!TIP]
> **Надевание 7 слотов в один клик + матчинг магазина со шкафчиком:** DripKit заранее просчитывает **4-цветные палитры CIELAB** для всего твоего шкафчика, показывает, какие предметы из сегодняшнего **Магазина дня** идеально подходят к твоим скинам, и надевает готовые сеты (`Персонаж`, `Спина`, `Кирка`, `Дельтаплан`, `Обёртка`, `Кроссовки`, `След падения` + стили) прямо в Fortnite через **EOS + LockerService v4**.

---

## ⚡ Основные модули

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 Шкафчик и 7-слотовый конструктор комбо</h3>
      Оригинальная 3-зонная раскладка Fortnite с поддержкой <b>всех 7 слотов</b> (включая <code>Кроссовки (Kicks)</code> и <code>Следы падения</code>) и стилей с индикацией закрытых вариантов. Встроенный <b>4-цветный алгоритм CIELAB</b>, живая синхронизация пресетов <code>FN</code>, безопасное надевание в игру (2-ступенчатое подтверждение) и экспорт в <b>PNG 1920×1080</b> или буфер обмена.
    </td>
    <td width="50%" valign="top">
      <h3>🛒 Магазин дня, история и совпадения</h3>
      Таймер сброса <code>00:00 UTC</code>, бейджи редких возвратов (<b>300+ / 1000+ дней</b>), локальный архив <b>истории магазина</b>, автоматический расчёт совпадений предметов шопа с твоими скинами по палитре CIELAB и прямая покупка за V-Bucks с проверкой цены на сервере Epic.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🏆 Профиль, Habanero Ranked и дуэль друзей</h3>
      Уровень сезона и аккаунта, короны побед, боевые звёзды, <b>Habanero Ranked</b> (BR, Zero Build, Reload, Ballistic, Rocket Racing), статистика Solo/Duo/Squad + K/D, режим <b>дуэли с другом (Friend Duel)</b> с поиском игроков, оценка стоимости шкафчика и экспорт <b>Паспорта игрока в PNG</b>.
    </td>
    <td width="50%" valign="top">
      <h3>💰 Кошелёк, возвраты и PvE (STW)</h3>
      Разбивка баланса V-Bucks по платформам, 3 билета возврата и дата следующего, лимит подарков (<code>x/5</code>), быстрая установка кода автора (<b>Support-A-Creator</b>), история покупок <code>common_core</code> и квесты <b>Save the World</b>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📦 Полная коллекция и режимы</h3>
      Вся база косметики Battle Royale, треки <b>Fortnite Festival (Jam Tracks)</b> и кузова/декали/колёса <b>Rocket Racing</b> — с серверной индексацией и фильтрацией в Rust за <b>0.2 мс</b> плюс глобальная палитра команд <code>Ctrl+K</code>.
    </td>
    <td width="50%" valign="top">
      <h3>🗺️ Карта острова, календарь и патч</h3>
      Актуальная карта с полным списком локаций (POI), лента официальных новостей Epic, внутриигровой календарь событий и новинки последнего патча.
    </td>
  </tr>
</table>

---

## 🖥️ Архитектура и виджет

<table>
  <tr>
    <td width="33%" valign="top">
      <h4>🖼️ Нативный обойный виджет</h4>
      <b>Linux Wayland:</b> Отдельный бинарник на 100% Rust + GTK4 (<code>gtk4-layer-shell</code>, <code>Layer::Bottom</code>) под Hyprland, Sway, Niri и KDE — висит строго поверх обоев и под окнами, общается со студией через Unix-сокет (<code>0600</code>).<br /><br />
      <b>Windows:</b> Компактный режим виджета поверх рабочего стола через Win32 <code>HWND_BOTTOM</code>.
    </td>
    <td width="33%" valign="top">
      <h4>⚡ 120Hz DMA-BUF GPU</h4>
      Автоопределение Mesa DRM-нод (<code>amdgpu</code> / <code>i915</code> / <code>xe</code>) на Linux для плавного 120Hz рендера WebKitGTK с автоматическим откатом на чистой NVIDIA (режим <code>safe</code>). Виртуализация держит в DOM всего ~15–24 карточки вместо тысяч.
    </td>
    <td width="33%" valign="top">
      <h4>💾 Локальный NVMe-кэш иконок</h4>
      Кастомный асинхронный протокол загрузки с фоновым прогревом (10-поточный семафор) и дисковым <b>LRU-кэшем на 350 МБ</b> — тысячи скинов скроллятся без фризов.
    </td>
  </tr>
</table>

---

## 📥 Скачать

<div align="center">

| Платформа | Формат | Особенности |
| :--- | :--- | :--- |
| **Windows 10 / 11** | `.exe` / `.msi` | Нативный установщик + режим виджета `HWND_BOTTOM` + системный трей |
| **Linux (Универсальный)** | `.AppImage` / `.deb` | 120Hz DMA-BUF GPU + режим совместимости + буфер обмена (`wl-copy`/`xclip`) |
| **Arch / CachyOS** | `.pkg.tar.zst` | Студия + нативный GTK4 Wayland-виджет + ярлык `.desktop` |

<br />

[![Скачать последний релиз](https://img.shields.io/badge/%D0%A1%D0%9A%D0%90%D0%A7%D0%90%D0%A2%D0%AC%20%D0%9F%D0%9E%D0%A1%D0%9B%D0%95%D0%94%D0%9D%D0%98%D0%99%20%D0%A0%D0%95%D0%9B%D0%98%D0%97-00E5FF?style=for-the-badge&logo=github&logoColor=0B0E14)](https://github.com/fitzgibbonslalit-coder/DripKit/releases/latest)

</div>

<details>
<summary><b>⚙️ Зависимости Linux и конфиг Hyprland</b></summary>

<br />

**Системные пакеты:**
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

## 🔒 Безопасность и приватность

> [!IMPORTANT]
> **Без сторонних серверов и безопасно для античита.** Авторизация проходит только через официальное окно `epicgames.com` (или Device Code). Локальный `device_auth` хранится **строго на вашем диске** (права `0600`). Все запросы идут напрямую с вашего ПК к `epicgames.com`, `api.epicgames.dev` и `fortnite-api.com`. Программа не трогает файлы и память игры.

- Строгая встроенная политика **Content Security Policy (CSP)**.
- К каждому релизу прикладываются контрольные суммы **SHA-256** и ссылка на отчёт **VirusTotal**.

---

<div align="center">

### ☕ Поддержать DripKit

DripKit развивается в одиночку. Любая добровольная поддержка напрямую ускоряет выход обновлений и новых фич.

<br />

[![Поддержать на DonationAlerts](https://img.shields.io/badge/%E2%99%A5%20%D0%9F%D0%9E%D0%94%D0%94%D0%95%D0%A0%D0%96%D0%90%D0%A2%D0%AC%20%D0%9D%D0%90%20DONATIONALERTS-FF7B1C?style=for-the-badge&labelColor=0B0E14)](https://www.donationalerts.com/r/monkeyzxc)

<br />

<sub>
  Нашёл баг или есть идея? Создай <a href="https://github.com/fitzgibbonslalit-coder/DripKit/issues">Issue</a> · История изменений в <a href="CHANGELOG.md">Changelog</a><br /><br />
  Часть используемых материалов является товарными знаками и/или объектами авторского права Epic Games, Inc. Все права принадлежат Epic. Этот проект является неофициальным и не одобрен Epic Games.
</sub>

</div>

import { useId, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Palette,
  Power,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import type {
  Language,
  PalettePrecomputeReport,
  PlatformInfo,
  StartMode,
  UserState,
} from '../types/fortnite';
import { t } from '../i18n/translations';
import { ModalDialog } from './ui/ModalDialog';

interface SettingsModalProps {
  userState: UserState;
  platformInfo: PlatformInfo;
  cachedPalettesCount: number;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<UserState['settings']>) => void;
  onToggleAutostart: (enabled: boolean) => void;
  onPrecomputePalettes: () => Promise<PalettePrecomputeReport>;
  onImportState: (json: string) => boolean;
  onQuit: () => void;
}

const HYPRLAND_SNIPPET = `# VaultPulse — Native GTK4 Wallpaper Widget (wlr-layer-shell Layer::Bottom)
exec-once = vaultpulse-desktop
layerrule = blur, vaultpulse-desktop
layerrule = ignorezero, vaultpulse-desktop`;

export function SettingsModal({
  userState,
  platformInfo,
  cachedPalettesCount,
  onClose,
  onUpdateSettings,
  onToggleAutostart,
  onPrecomputePalettes,
  onImportState,
  onQuit,
}: SettingsModalProps) {
  const titleId = useId();
  const { settings } = userState;
  const lang: Language = settings.language;
  const fileRef = useRef<HTMLInputElement>(null);
  const [copiedHypr, setCopiedHypr] = useState(false);
  const [precomputing, setPrecomputing] = useState(false);
  const [precomputeMsg, setPrecomputeMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleExport = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            lockerIds: userState.lockerIds,
            wishlistIds: userState.wishlistIds,
            savedCombos: userState.savedCombos,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaultpulse-locker-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportState(String(reader.result ?? ''));
      setStatusMsg({
        ok,
        text: ok ? t(lang, 'importSuccess') : t(lang, 'importError'),
      });
      setTimeout(() => setStatusMsg(null), 3000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const copyHyprland = () => {
    navigator.clipboard?.writeText(HYPRLAND_SNIPPET).catch(() => {});
    setCopiedHypr(true);
    setTimeout(() => setCopiedHypr(false), 1800);
  };

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-lg" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <h1 id={titleId} className="text-base font-bold text-white">
            {t(lang, 'settingsTitle')}
          </h1>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-sm">
          {/* Language */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-300 text-xs font-medium">{t(lang, 'settingsLang')}</span>
            <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-0.5">
              {(['ru', 'en'] as Language[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onUpdateSettings({ language: l })}
                  className={`px-3 py-1 rounded-md text-xs font-semibold uppercase transition cursor-pointer ${
                    settings.language === l
                      ? 'bg-[#FF7B1C] text-[#0B0D11]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {/* Startup mode */}
          <div>
            <div className="text-slate-300 text-xs font-medium mb-2">{t(lang, 'settingsStartMode')}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['widget', 'startWidget'],
                  ['hub', 'startHub'],
                  ['tray', 'startTray'],
                ] as [StartMode, 'startWidget' | 'startHub' | 'startTray'][]
              ).map(([val, labelKey]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateSettings({ startMode: val })}
                  className={`py-2 px-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                    settings.startMode === val
                      ? 'bg-[#00E5FF]/15 border-[#00E5FF]/70 text-[#00E5FF]'
                      : 'bg-[#161B24] border-[#283040] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t(lang, labelKey)}
                </button>
              ))}
            </div>
          </div>

          {/* Checkboxes */}
          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-slate-300">{t(lang, 'settingsAutostart')}</span>
              <input
                type="checkbox"
                checked={settings.autostart}
                onChange={(e) => onToggleAutostart(e.target.checked)}
                className="accent-[#00E5FF] w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-slate-300">{t(lang, 'settingsCloseToTray')}</span>
              <input
                type="checkbox"
                checked={settings.closeToTray}
                onChange={(e) => onUpdateSettings({ closeToTray: e.target.checked })}
                className="accent-[#00E5FF] w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-slate-300">{t(lang, 'settingsAlwaysOnTop')}</span>
              <input
                type="checkbox"
                checked={settings.alwaysOnTop}
                onChange={(e) => onUpdateSettings({ alwaysOnTop: e.target.checked })}
                className="accent-[#00E5FF] w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-slate-300">{t(lang, 'settingsNotifyWishlist')}</span>
              <input
                type="checkbox"
                checked={settings.notifyWishlist}
                onChange={(e) => onUpdateSettings({ notifyWishlist: e.target.checked })}
                className="accent-[#00E5FF] w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          {/* Optional Fortnite-API.com Key (Postman Rate-Limit Hygiene) */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <KeyRound className="w-3.5 h-3.5 text-[#00E5FF]" />
              {lang === 'ru'
                ? 'Ключ Fortnite-API.com (опционально)'
                : 'Fortnite-API.com Key (Optional)'}
            </label>
            <input
              type="password"
              value={settings.fortniteApiKey ?? ''}
              onChange={(e) =>
                onUpdateSettings({ fortniteApiKey: e.target.value.trim() || null })
              }
              placeholder={
                lang === 'ru'
                  ? 'Оставь пустым или вставь ключ dash.fortnite-api.com...'
                  : 'Leave blank or paste dash.fortnite-api.com key...'
              }
              className="w-full px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
            />
            <p className="text-[11px] text-slate-400">
              {lang === 'ru'
                ? 'Используется для повышенных лимитов при загрузке магазина, карты и каталога. Хранится строго локально.'
                : 'Used for higher rate limits on shop, map, and catalog sync. Stored strictly locally.'}
            </p>
          </div>

          {/* Offline Batch CIELAB Palette Pre-Compiler */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Palette className="w-3.5 h-3.5 text-[#00E676]" />
                {lang === 'ru'
                  ? 'Офлайн-кэш палитр шкафчика (CIELAB)'
                  : 'Offline Locker Palette Cache (CIELAB)'}
              </div>
              <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#283040] font-mono text-[10px] text-[#00E5FF]">
                {cachedPalettesCount}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {lang === 'ru'
                ? 'Заранее рассчитывает цветовые палитры K-Means++ для всех предметов твоего шкафчика в локальный кэш для мгновенного 0ms автоподбора.'
                : 'Pre-extracts K-Means++ color palettes for 100% of owned items into local disk cache for instant 0ms matching.'}
            </p>
            <button
              type="button"
              disabled={precomputing || userState.lockerIds.length === 0}
              onClick={async () => {
                setPrecomputing(true);
                setPrecomputeMsg(null);
                try {
                  const rep = await onPrecomputePalettes();
                  setPrecomputeMsg(
                    lang === 'ru'
                      ? `Готово: +${rep.newlyComputed} новых палитр (всего в кэше: ${rep.totalCachedNow})`
                      : `Done: +${rep.newlyComputed} new palettes (total cached: ${rep.totalCachedNow})`
                  );
                } catch (err) {
                  setPrecomputeMsg(String(err));
                } finally {
                  setPrecomputing(false);
                }
              }}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#10131A] hover:bg-[#1A2232] disabled:opacity-45 border border-[#00E676]/45 text-xs font-semibold text-[#5CFFAC] cursor-pointer"
            >
              {precomputing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Palette className="w-3.5 h-3.5" />
              )}
              {precomputing
                ? lang === 'ru'
                  ? 'Рассчитываем палитры шкафчика...'
                  : 'Extracting locker palettes...'
                : lang === 'ru'
                  ? `Предрассчитать весь шкафчик (${userState.lockerIds.length})`
                  : `Precompute Full Locker (${userState.lockerIds.length})`}
            </button>
            {precomputeMsg && <div className="text-xs text-[#00E676]">{precomputeMsg}</div>}
          </div>

          {/* Backup JSON */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3">
            <div className="text-xs font-semibold text-slate-300 mb-2">{t(lang, 'settingsBackup')}</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#10131A] border border-[#283040] hover:border-[#00E5FF]/50 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00E5FF]" />
                {t(lang, 'exportJson')}
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#10131A] border border-[#283040] hover:border-[#FF7B1C]/50 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#FF7B1C]" />
                {t(lang, 'importJson')}
              </button>
              <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleFileChange} />
            </div>
            {statusMsg && (
              <div className={`mt-2 text-xs ${statusMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {statusMsg.text}
              </div>
            )}
          </div>

          {/* Hyprland Rules Helper (shown on Linux / Hyprland) */}
          {platformInfo.os === 'linux' && (
            <div className="rounded-xl bg-cyan-950/25 border border-cyan-500/30 p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                  {t(lang, 'hyprlandTitle')}
                </div>
                <button
                  type="button"
                  onClick={copyHyprland}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 text-[11px] text-cyan-200 cursor-pointer"
                >
                  {copiedHypr ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedHypr ? t(lang, 'copied') : t(lang, 'copySnippet')}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mb-2">{t(lang, 'hyprlandDesc')}</p>
              <pre className="text-[10px] font-mono bg-slate-950/85 text-cyan-100/90 p-2.5 rounded-lg overflow-x-auto border border-slate-800">
                {HYPRLAND_SNIPPET}
              </pre>
            </div>
          )}

          {/* Legal & Privacy Notice (Epic Fan Content Policy + Local 0600 Auth) */}
          <div className="rounded-xl bg-[#0B0E14] border border-[#283040] p-3 text-[11px] leading-relaxed text-slate-400">
            {lang === 'ru'
              ? 'VaultPulse v0.2.0 (MIT Open-Source). Токены авторизации хранятся исключительно локально на твоём устройстве (права 0600) и никогда не передаются третьим лицам. Часть используемых материалов является товарными знаками и/или объектами авторского права Epic Games, Inc. Все права принадлежат Epic. Данный продукт не является официальным и не одобрен Epic Games.'
              : 'VaultPulse v0.2.0 (MIT Open-Source). Auth credentials are stored strictly locally on your device (0600 permissions) and never sent to third-party servers. Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.'}
          </div>

          {/* Quit button */}
          <button
            type="button"
            onClick={onQuit}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold transition cursor-pointer"
          >
            <Power className="w-3.5 h-3.5" />
            {t(lang, 'quitApp')}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}

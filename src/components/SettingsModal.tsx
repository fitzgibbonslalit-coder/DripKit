import { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  Palette,
  Power,
  ShieldCheck,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import type {
  Language,
  PalettePrecomputeReport,
  PlatformInfo,
  SavedCombo,
  StartMode,
  UserState,
} from '../types/fortnite';
import type { CloudUserSummary } from '../types/supabase';
import { t } from '../i18n/translations';
import {
  DONATION_ALERTS_URL,
  getCloudUser,
  isSupabaseConfigured,
  pullStateFromCloud,
  signInCloudPassword,
  signOutCloud,
  signUpCloudPassword,
  subscribeCloudAuth,
  syncStateToCloud,
  verifyCloudSignupOtp,
} from '../utils/supabaseClient';
import { openExternalUrl } from '../utils/tauriBridge';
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
  onApplyCloudPull?: (pulled: {
    lockerIds: string[];
    wishlistIds: string[];
    savedCombos: SavedCombo[];
  }) => void;
  onQuit: () => void;
}

const HYPRLAND_SNIPPET = `# DripKit — Native GTK4 Wallpaper Widget (wlr-layer-shell Layer::Bottom)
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
  onApplyCloudPull,
  onQuit,
}: SettingsModalProps) {
  const titleId = useId();
  const { settings } = userState;
  const lang: Language = settings.language;
  const ru = lang === 'ru';
  const fileRef = useRef<HTMLInputElement>(null);

  const [copiedHypr, setCopiedHypr] = useState(false);
  const [precomputing, setPrecomputing] = useState(false);
  const [precomputeMsg, setPrecomputeMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Supabase Cloud Auth & Sync State
  const cloudAvailable = isSupabaseConfigured();
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'otp'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudFeedback, setCloudFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    void getCloudUser().then((u) => {
      if (mounted) setCloudUser(u);
    });
    const unsub = subscribeCloudAuth((u) => {
      if (mounted) setCloudUser(u);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const showCloudMsg = (ok: boolean, text: string) => {
    setCloudFeedback({ ok, text });
    setTimeout(() => setCloudFeedback(null), 4800);
  };

  const handleCloudAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAvailable || cloudBusy) return;
    setCloudBusy(true);
    setCloudFeedback(null);
    try {
      if (authMode === 'otp') {
        const verified = await verifyCloudSignupOtp(email, otpToken);
        setCloudUser(verified);
        setOtpToken('');
        setPassword('');
        setAuthMode('signin');
        await syncStateToCloud(userState);
        showCloudMsg(
          true,
          ru
            ? 'Почта подтверждена, профиль синхронизирован с облаком DripKit!'
            : 'Email verified and synced with DripKit Cloud!'
        );
      } else if (authMode === 'signup') {
        const res = await signUpCloudPassword(email, password);
        if (res.confirmationRequired) {
          setAuthMode('otp');
          showCloudMsg(
            true,
            ru
              ? 'Код подтверждения отправлен на почту — введи 6-значный код ниже.'
              : 'Verification code sent to your email — enter the 6-digit code below.'
          );
        } else if (res.user) {
          setCloudUser(res.user);
          setPassword('');
          await syncStateToCloud(userState);
          showCloudMsg(
            true,
            ru ? 'Аккаунт DripKit Cloud создан и синхронизирован!' : 'DripKit Cloud account created & synced!'
          );
        }
      } else {
        const signedIn = await signInCloudPassword(email, password);
        setCloudUser(signedIn);
        setPassword('');
        showCloudMsg(
          true,
          ru ? `Вход выполнен: ${signedIn.email ?? signedIn.id}` : `Signed in as ${signedIn.email ?? signedIn.id}`
        );
      }
    } catch (err) {
      showCloudMsg(false, err instanceof Error ? err.message : String(err));
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudPush = async () => {
    if (cloudBusy) return;
    setCloudBusy(true);
    setCloudFeedback(null);
    try {
      const res = await syncStateToCloud(userState);
      showCloudMsg(
        true,
        ru
          ? `Выгружено в облако: ${userState.lockerIds.length} предм., ${res.syncedPresets} пресетов`
          : `Synced to cloud: ${userState.lockerIds.length} items, ${res.syncedPresets} presets`
      );
    } catch (err) {
      showCloudMsg(false, err instanceof Error ? err.message : String(err));
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudPull = async () => {
    if (cloudBusy) return;
    setCloudBusy(true);
    setCloudFeedback(null);
    try {
      const pulled = await pullStateFromCloud();
      if (!pulled) {
        showCloudMsg(false, ru ? 'Нет активной облачной сессии' : 'No active cloud session');
        return;
      }
      onApplyCloudPull?.({
        lockerIds: pulled.lockerIds,
        wishlistIds: pulled.wishlistIds,
        savedCombos: pulled.savedCombos,
      });
      showCloudMsg(
        true,
        ru
          ? `Загружено из облака: ${pulled.lockerIds.length} предм., ${pulled.savedCombos.length} пресетов`
          : `Pulled from cloud: ${pulled.lockerIds.length} items, ${pulled.savedCombos.length} presets`
      );
    } catch (err) {
      showCloudMsg(false, err instanceof Error ? err.message : String(err));
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    if (cloudBusy) return;
    setCloudBusy(true);
    try {
      await signOutCloud();
      setCloudUser(null);
      showCloudMsg(true, ru ? 'Вы вышли из DripKit Cloud' : 'Signed out of DripKit Cloud');
    } catch (err) {
      showCloudMsg(false, err instanceof Error ? err.message : String(err));
    } finally {
      setCloudBusy(false);
    }
  };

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
    a.download = `dripkit-locker-${new Date().toISOString().slice(0, 10)}.json`;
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
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-xl" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#161B24] border-b border-[#283040]">
          <div className="flex items-center gap-2">
            <h1 id={titleId} className="font-display text-sm font-bold uppercase tracking-wider text-white">
              {t(lang, 'settingsTitle')}
            </h1>
            <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#283040] font-mono text-[10px] text-[#00E5FF]">
              v0.3.0
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ru ? 'Закрыть' : 'Close'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#0B0E14] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-sm">
          {/* Support Author on DonationAlerts */}
          <div className="rounded-xl bg-gradient-to-r from-[#23140B] via-[#181B26] to-[#111927] border border-[#FF7B1C]/45 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FF7B1C]/20 border border-[#FF7B1C]/55 flex items-center justify-center shrink-0">
                <HeartHandshake className="w-4 h-4 text-[#FF7B1C]" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs font-bold uppercase tracking-wider text-white">
                  {ru ? 'Поддержать разработку DripKit' : 'Support DripKit Development'}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {ru
                    ? 'Проект бесплатный и без рекламы — поддержать автора на DonationAlerts'
                    : 'Free & ad-free companion — support monkeyzxc on DonationAlerts'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void openExternalUrl(DONATION_ALERTS_URL)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF7B1C] hover:bg-[#FF8F3D] text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wide shrink-0 transition cursor-pointer"
            >
              <span>DonationAlerts</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* DripKit Cloud Sync (Supabase) */}
          <div className="rounded-xl bg-[#161B24] border border-[#00E5FF]/35 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-white">
                <Cloud className="w-4 h-4 text-[#00E5FF]" />
                <span>{ru ? 'Облачная синхронизация DripKit Cloud' : 'DripKit Cloud Sync (Supabase)'}</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                  cloudUser
                    ? 'bg-[#00E676]/15 border-[#00E676]/50 text-[#5CFFAC]'
                    : cloudAvailable
                      ? 'bg-[#0B0E14] border-[#283040] text-slate-300'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                }`}
              >
                {cloudUser
                  ? ru
                    ? 'ПОДКЛЮЧЕНО'
                    : 'SYNC ACTIVE'
                  : cloudAvailable
                    ? ru
                      ? 'ГОТОВО К ВХОДУ'
                      : 'READY'
                    : 'OFFLINE'}
              </span>
            </div>

            {!cloudAvailable ? (
              <p className="text-[11px] text-slate-400">
                {ru
                  ? 'Укажи VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY в файле .env для включения облачного бэкапа пресетов и дуэлей.'
                  : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env to enable cloud preset and duel sync.'}
              </p>
            ) : cloudUser ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs">
                  <div className="truncate text-slate-200 font-mono">
                    {cloudUser.email ?? cloudUser.id}
                  </div>
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleCloudSignOut()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-slate-400 hover:text-rose-300 hover:bg-[#161B24] cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    {ru ? 'Выйти' : 'Sign out'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleCloudPush()}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/55 text-xs font-semibold text-[#00E5FF] disabled:opacity-45 cursor-pointer"
                  >
                    {cloudBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5" />
                    )}
                    {ru ? 'Выгрузить в облако' : 'Push to Cloud'}
                  </button>
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleCloudPull()}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#10131A] hover:bg-[#1A2232] border border-[#283040] hover:border-[#00E676]/55 text-xs font-semibold text-slate-100 disabled:opacity-45 cursor-pointer"
                  >
                    {cloudBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudDownload className="w-3.5 h-3.5 text-[#00E676]" />
                    )}
                    {ru ? 'Загрузить из облака' : 'Pull from Cloud'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleCloudAuthSubmit(e)} className="space-y-2">
                <p className="text-[11px] text-slate-400">
                  {ru
                    ? 'Синхронизируй пресеты комбо, вишлист, лайки публичных сборок и историю дуэлей между ПК через защищённый RLS-профиль.'
                    : 'Sync saved presets, wishlist, community likes, and friend duel history across devices with RLS protection.'}
                </p>

                {authMode === 'otp' ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={otpToken}
                        onChange={(e) => setOtpToken(e.target.value)}
                        placeholder={ru ? 'Код из письма (6–8 цифр)...' : 'Email verification code...'}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#00E5FF]/60 font-mono text-xs text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={cloudBusy || !otpToken.trim()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00E676] text-[#0B0D11] font-display text-xs font-bold uppercase disabled:opacity-45 cursor-pointer"
                      >
                        {cloudBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MailCheck className="w-3.5 h-3.5" />
                        )}
                        {ru ? 'Подтвердить' : 'Verify'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAuthMode('signin')}
                      className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      {ru ? '← Назад ко входу' : '← Back to sign in'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={ru ? 'Пароль (мин. 6 симв.)' : 'Password (min 6 chars)'}
                        className="px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#283040] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setAuthMode('signin')}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            authMode === 'signin'
                              ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {ru ? 'Вход' : 'Sign In'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthMode('signup')}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            authMode === 'signup'
                              ? 'bg-[#FF7B1C]/20 text-[#FF9E58]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {ru ? 'Регистрация' : 'Sign Up'}
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={cloudBusy || !email.trim() || password.length < 6}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00E5FF] hover:bg-[#33ECFF] disabled:opacity-40 text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
                      >
                        {cloudBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {authMode === 'signup'
                          ? ru
                            ? 'Создать профиль'
                            : 'Create Account'
                          : ru
                            ? 'Войти в Cloud'
                            : 'Sign In'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            {cloudFeedback && (
              <div
                role="status"
                className={`text-xs font-medium ${
                  cloudFeedback.ok ? 'text-[#5CFFAC]' : 'text-rose-400'
                }`}
              >
                {cloudFeedback.text}
              </div>
            )}
          </div>

          {/* Language & Startup Mode */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-200 text-xs font-medium">{t(lang, 'settingsLang')}</span>
              <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#283040] p-0.5">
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

            <div>
              <div className="text-slate-200 text-xs font-medium mb-2">{t(lang, 'settingsStartMode')}</div>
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
                        : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t(lang, labelKey)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-[#283040]/70">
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
          </div>

          {/* Optional Fortnite-API.com Key */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <KeyRound className="w-3.5 h-3.5 text-[#00E5FF]" />
              {ru ? 'Ключ Fortnite-API.com (опционально)' : 'Fortnite-API.com Key (Optional)'}
            </label>
            <input
              type="password"
              value={settings.fortniteApiKey ?? ''}
              onChange={(e) =>
                onUpdateSettings({ fortniteApiKey: e.target.value.trim() || null })
              }
              placeholder={
                ru
                  ? 'Оставь пустым или вставь ключ dash.fortnite-api.com...'
                  : 'Leave blank or paste dash.fortnite-api.com key...'
              }
              className="w-full px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
            />
            <p className="text-[11px] text-slate-400">
              {ru
                ? 'Повышает лимиты при загрузке магазина, карты, джем-треков и каталога. Хранится строго локально.'
                : 'Unlocks higher rate limits for shop, map, jam tracks, and catalog requests. Stored strictly locally.'}
            </p>
          </div>

          {/* Offline Batch CIELAB Palette Pre-Compiler */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Palette className="w-3.5 h-3.5 text-[#00E676]" />
                {ru
                  ? 'Офлайн-кэш палитр шкафчика (CIELAB)'
                  : 'Offline Locker Palette Cache (CIELAB)'}
              </div>
              <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#283040] font-mono text-[10px] text-[#00E5FF]">
                {cachedPalettesCount}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {ru
                ? 'Предварительно рассчитывает доминирующие цвета K-Means++ для всех предметов шкафчика в локальный кэш для мгновенного автоподбора.'
                : 'Pre-extracts K-Means++ perceptual color palettes for owned items into local disk cache for instant 0ms matching.'}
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
                    ru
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
                ? ru
                  ? 'Рассчитываем палитры шкафчика...'
                  : 'Extracting locker palettes...'
                : ru
                  ? `Предрассчитать весь шкафчик (${userState.lockerIds.length})`
                  : `Precompute Full Locker (${userState.lockerIds.length})`}
            </button>
            {precomputeMsg && <div className="text-xs text-[#5CFFAC]">{precomputeMsg}</div>}
          </div>

          {/* Backup JSON */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5">
            <div className="text-xs font-semibold text-slate-200 mb-2">{t(lang, 'settingsBackup')}</div>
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
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
            {statusMsg && (
              <div className={`mt-2 text-xs ${statusMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {statusMsg.text}
              </div>
            )}
          </div>

          {/* Hyprland Rules Helper (shown on Linux / Hyprland) */}
          {platformInfo.os === 'linux' && (
            <div className="rounded-xl bg-cyan-950/25 border border-cyan-500/30 p-3.5">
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

          {/* Legal & Security Notice */}
          <div className="rounded-xl bg-[#0B0E14] border border-[#283040] p-3 text-[11px] leading-relaxed text-slate-400 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#00E676] shrink-0 mt-0.5" />
            <div>
              {ru
                ? 'DripKit v0.3.0 (MIT Open-Source). Сессия Epic Games зашифрована средствами ОС (Win32 DPAPI на Windows / 0600 на Linux) и никогда не покидает твоё устройство. Часть используемых материалов является товарными знаками и/или объектами авторского права Epic Games, Inc. Все права принадлежат Epic. Продукт не является официальным и не одобрен Epic Games.'
                : 'DripKit v0.3.0 (MIT Open-Source). Epic Games session credentials are OS-encrypted locally (Win32 DPAPI on Windows / 0600 on Linux) and never sent to third-party servers. Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic.'}
            </div>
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

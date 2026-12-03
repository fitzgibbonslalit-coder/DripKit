import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AppWindow,
  Check,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { EpicDeviceCodeSession, EpicSyncResult, Language } from '../types/fortnite';
import { copyTextReliable } from '../utils/comboShareCode';
import {
  epicLoginWithAuthCode,
  epicOpenAuthCodePage,
  epicOpenLoginWindow,
  epicPollDeviceLogin,
  epicStartDeviceLogin,
  openExternalUrl,
} from '../utils/tauriBridge';
import { ModalDialog } from './ui/ModalDialog';

interface EpicLoginModalProps {
  lang: Language;
  onClose: () => void;
  onAuthorized: (result: EpicSyncResult) => void;
  onErrorToast: (msg: string) => void;
}

type LoginTab = 'browser' | 'webview' | 'code';

export function EpicLoginModal({
  lang,
  onClose,
  onAuthorized,
  onErrorToast,
}: EpicLoginModalProps) {
  const titleId = useId();
  const ru = lang === 'ru';

  const [tab, setTab] = useState<LoginTab>('browser');
  const [deviceSession, setDeviceSession] = useState<EpicDeviceCodeSession | null>(null);
  const [startingDevice, setStartingDevice] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [openingWebview, setOpeningWebview] = useState(false);

  const [authCodeInput, setAuthCodeInput] = useState('');
  const [submittingCode, setSubmittingCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const clearTimers = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const startBrowserDeviceFlow = useCallback(async () => {
    if (startingDevice) return;
    clearTimers();
    setStartingDevice(true);
    setErrorMsg(null);
    try {
      const session = await epicStartDeviceLogin();
      if (!mountedRef.current) return;
      setDeviceSession(session);
      setSecondsLeft(session.expiresIn || 600);

      countdownRef.current = setInterval(() => {
        setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);

      const intervalMs = Math.max(2500, (session.interval || 3) * 1000);
      pollTimerRef.current = setInterval(() => {
        void (async () => {
          try {
            const st = await epicPollDeviceLogin(session.deviceCode, lang);
            if (!mountedRef.current) return;
            if (st.status === 'authorized') {
              clearTimers();
              onAuthorized(st.result);
              onClose();
            } else if (st.status === 'expired') {
              clearTimers();
              setDeviceSession(null);
              setErrorMsg(st.message);
            }
          } catch {
            // transient network hiccup during poll; keep polling
          }
        })();
      }, intervalMs);
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current) setStartingDevice(false);
    }
  }, [startingDevice, clearTimers, lang, onAuthorized, onClose]);

  const handleOpenEmbeddedWindow = async () => {
    if (openingWebview) return;
    setOpeningWebview(true);
    setErrorMsg(null);
    try {
      await epicOpenLoginWindow(lang);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      onErrorToast(msg);
    } finally {
      if (mountedRef.current) setOpeningWebview(false);
    }
  };

  const handleManualCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authCodeInput.trim() || submittingCode) return;
    setSubmittingCode(true);
    setErrorMsg(null);
    try {
      const res = await epicLoginWithAuthCode(authCodeInput.trim(), lang);
      if (!mountedRef.current) return;
      clearTimers();
      onAuthorized(res);
      onClose();
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current) setSubmittingCode(false);
    }
  };

  const handleCopyUserCode = async () => {
    if (!deviceSession) return;
    const ok = await copyTextReliable(deviceSession.userCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => {
        if (mountedRef.current) setCopiedCode(false);
      }, 1800);
    }
  };

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-lg" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#161B24] border-b border-[#283040]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#FF7B1C]/20 border border-[#FF7B1C]/55 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-[#FF7B1C]" />
            </div>
            <h1
              id={titleId}
              className="font-display text-sm font-bold uppercase tracking-wider text-white"
            >
              {ru ? 'Подключение аккаунта Epic Games' : 'Connect Epic Games Account'}
            </h1>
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

        {/* Method Tabs */}
        <div className="px-5 pt-3.5">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0B0E14] border border-[#283040]">
            <button
              type="button"
              onClick={() => {
                setTab('browser');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg font-display text-[11px] font-bold uppercase transition cursor-pointer ${
                tab === 'browser'
                  ? 'bg-[#FF7B1C] text-[#0B0D11]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{ru ? 'Браузер (1 клик)' : 'Browser 1-Click'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('webview');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg font-display text-[11px] font-bold uppercase transition cursor-pointer ${
                tab === 'webview'
                  ? 'bg-[#00E5FF] text-[#0B0D11]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <AppWindow className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{ru ? 'Окно в приложении' : 'In-App Window'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('code');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg font-display text-[11px] font-bold uppercase transition cursor-pointer ${
                tab === 'code'
                  ? 'bg-[#00E676] text-[#0B0D11]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{ru ? 'По коду JSON' : 'Auth Code'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          {/* TAB 1: Browser 1-Click Device Code (Works with Google / Xbox / PSN / Saved Sessions!) */}
          {tab === 'browser' && (
            <div className="space-y-3.5">
              <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-2">
                <div className="font-display text-xs font-bold uppercase text-white">
                  {ru
                    ? 'Рекомендуемый способ — вход через твой основной браузер'
                    : 'Recommended — Sign in via your default browser'}
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {ru
                    ? 'Открывает официальную страницу активации epicgames.com в твоём обычном браузере (поддерживает вход через Google, PlayStation, Xbox, Steam и сохранённые пароли). Как только нажмёшь «Подтвердить» в браузере — DripKit автоматически подхватит шкафчик.'
                    : 'Opens the official epicgames.com activation page in your system browser (supports Google, PlayStation, Xbox, Steam, and saved sessions). As soon as you confirm in browser, DripKit syncs automatically.'}
                </p>
              </div>

              {!deviceSession ? (
                <button
                  type="button"
                  disabled={startingDevice}
                  onClick={() => void startBrowserDeviceFlow()}
                  className="btn-shimmer w-full py-3 px-4 rounded-xl bg-[#FF7B1C] hover:bg-[#FF8E3B] disabled:opacity-50 text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  {startingDevice ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ExternalLink className="w-4 h-4" />
                  )}
                  {startingDevice
                    ? ru
                      ? 'Генерируем код Epic Games...'
                      : 'Requesting Epic device code...'
                    : ru
                      ? 'Войти через браузер в 1 клик'
                      : 'Sign In via Browser (1-Click)'}
                </button>
              ) : (
                <div className="rounded-xl bg-[#0B0E14] border border-[#00E5FF]/55 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-display font-bold uppercase tracking-wider text-slate-400">
                      {ru ? 'Код подтверждения устройства' : 'Device Confirmation Code'}
                    </span>
                    <span className="font-mono text-[11px] text-[#00E5FF]">
                      {Math.floor(secondsLeft / 60)}:
                      {String(secondsLeft % 60).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#161B24] border border-[#283040]">
                    <span className="font-mono text-xl font-black tracking-[0.22em] text-white">
                      {deviceSession.userCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyUserCode()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] hover:border-[#00E5FF]/60 text-[11px] text-slate-200 cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-[#00E676]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#00E5FF]" />
                      )}
                      {copiedCode ? (ru ? 'Скопировано' : 'Copied') : ru ? 'Копировать' : 'Copy'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 text-[#5CFFAC] font-medium">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>
                        {ru
                          ? 'Ожидаем нажатия «Подтвердить» в браузере...'
                          : 'Waiting for confirmation in your browser...'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void openExternalUrl(deviceSession.verificationUriComplete)
                        }
                        title={ru ? 'Открыть вкладку ещё раз' : 'Re-open browser tab'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#161B24] border border-[#283040] hover:border-[#FF7B1C]/60 text-[11px] text-slate-200 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3 text-[#FF7B1C]" />
                        {ru ? 'Открыть снова' : 'Re-open'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void startBrowserDeviceFlow()}
                        title={ru ? 'Получить новый код' : 'Generate new code'}
                        className="p-1.5 rounded-lg bg-[#161B24] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Embedded WebView2 Window */}
          {tab === 'webview' && (
            <div className="space-y-3.5">
              <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-2">
                <div className="font-display text-xs font-bold uppercase text-white">
                  {ru ? 'Встроенное окно входа Epic Games' : 'Embedded Epic Games Window'}
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {ru
                    ? 'Открывает отдельное изолированное окно WebView2 с формой входа по почте и паролю Epic Games и автоматически перехватывает код авторизации.'
                    : 'Opens an isolated WebView2 window directly on epicgames.com/id/login and automatically captures your authorization code.'}
                </p>
              </div>

              <button
                type="button"
                disabled={openingWebview}
                onClick={() => void handleOpenEmbeddedWindow()}
                className="w-full py-3 px-4 rounded-xl bg-[#00E5FF] hover:bg-[#33ECFF] disabled:opacity-50 text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                {openingWebview ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <AppWindow className="w-4 h-4" />
                )}
                {ru ? 'Открыть встроенное окно входа' : 'Open In-App Login Window'}
              </button>
            </div>
          )}

          {/* TAB 3: Manual 32-char authorizationCode / JSON Paste */}
          {tab === 'code' && (
            <form onSubmit={(e) => void handleManualCodeSubmit(e)} className="space-y-3">
              <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-2">
                <div className="font-display text-xs font-bold uppercase text-white">
                  {ru ? 'Ручной вход по authorizationCode' : 'Manual authorizationCode Sign-In'}
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {ru
                    ? '1. Нажми кнопку ниже, чтобы открыть страницу кода в браузере.\n2. Скопируй весь JSON-ответ (или значение authorizationCode) и вставь в поле.'
                    : '1. Click below to open the Epic code page in your browser.\n2. Copy the JSON response (or 32-char authorizationCode) and paste it below.'}
                </p>
                <button
                  type="button"
                  onClick={() => void epicOpenAuthCodePage()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#00E5FF]/55 text-[#00E5FF] font-display text-[11px] font-bold uppercase cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {ru ? '1. Открыть страницу кода Epic' : '1. Open Epic Code Page'}
                </button>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={authCodeInput}
                  onChange={(e) => setAuthCodeInput(e.target.value)}
                  placeholder={
                    ru
                      ? 'Вставь JSON {"authorizationCode":"..."} или 32-символьный код...'
                      : 'Paste JSON {"authorizationCode":"..."} or 32-char code...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border border-[#283040] font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E676]"
                />
                <button
                  type="submit"
                  disabled={submittingCode || !authCodeInput.trim()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#00E676] disabled:opacity-45 text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submittingCode && <Loader2 className="w-4 h-4 animate-spin" />}
                  {ru ? '2. Подключить шкафчик' : '2. Connect Locker'}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/45 text-rose-200 text-xs">
              {errorMsg}
            </div>
          )}

          <div className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-[#283040]/70">
            {ru
              ? 'Сессия шифруется локально на твоём ПК (Win32 DPAPI / 0600) и отправляется только напрямую на официальные серверы Epic Games.'
              : 'Your session is encrypted locally on your PC (Win32 DPAPI / 0600) and communicates exclusively with official Epic Games servers.'}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LazyMotion, domMax } from 'motion/react';
import { Check, Loader2, X } from 'lucide-react';
import type {
  CosmeticItem,
  EpicFriendItem,
  EpicFullDashboard,
  EpicSyncResult,
  EquipVariantChoice,
  IpcCommand,
  Language,
  NewCosmeticsResponse,
  PaletteMap,
  PlatformInfo,
  SavedCombo,
  SessionDeltaSummary,
  ShopItem,
  ShopLockerMatch,
  ShopResponse,
  UserState,
  WindowMode,
} from './types/fortnite';
import type { CloudUserSummary } from './types/supabase';
import {
  computeShopMatchesNative,
  DEFAULT_USER_STATE,
  epicLogout,
  epicResyncLocker,
  equipComboInFortnite,
  extractPalettes,
  fetchEpicFullDashboard,
  fetchLockerItems,
  fetchNewCosmetics,
  fetchShop,
  getPlatformInfo,
  getStartupCommand,
  hideToTray,
  isNativeDesktopWidgetRunning,
  isTauriEnv,
  listenEpicAuthEvents,
  listenSystemEvents,
  loadAllCachedPalettes,
  loadUserState,
  precomputeLockerPalettes,
  purchaseShopCosmetic,
  quitApp,
  saveUserState,
  sendDesktopNotification,
  setAlwaysOnTop,
  setAutostart,
  setWindowMode,
  toggleNativeDesktopWidget,
} from './utils/tauriBridge';
import {
  deletePresetFromCloud,
  getCloudUser,
  isSupabaseConfigured,
  pullStateFromCloud,
  subscribeCloudAuth,
  syncStateToCloud,
  syncTodayShopToCloud,
} from './utils/supabaseClient';
import { getPaletteSourceUrl } from './utils/rarityVisuals';
import { computeShopMatchesForLocker } from './utils/colorMatch';
import { HubView, type HubTab } from './components/HubView';
import { WidgetView } from './components/WidgetView';
import { playUiSound } from './utils/soundFx';
import { t } from './i18n/translations';

const CosmeticModal = lazy(() =>
  import('./components/CosmeticModal').then((mod) => ({ default: mod.CosmeticModal }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((mod) => ({ default: mod.CommandPaletteModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((mod) => ({ default: mod.SettingsModal }))
);
const EpicLoginModal = lazy(() =>
  import('./components/EpicLoginModal').then((mod) => ({ default: mod.EpicLoginModal }))
);

function getTodaySessionKey(accountId: string): string {
  const todayStr = new Date().toLocaleDateString('sv-SE');
  return `dripkit_session_${accountId}_${todayStr}`;
}

function getLegacySessionKey(accountId: string): string {
  const todayStr = new Date().toLocaleDateString('sv-SE');
  return `vaultpulse_session_${accountId}_${todayStr}`;
}

function buildSessionBaseline(dash: EpicFullDashboard): SessionDeltaSummary {
  const overall = dash.brStats.find((s) => s.modeId === 'all') ?? dash.brStats[0];
  const rankedProgressByTrack: Record<string, { division: number; progressPct: number }> = {};
  for (const tr of dash.rankedTracks) {
    rankedProgressByTrack[tr.trackId] = {
      division: tr.division,
      progressPct: tr.progressPct,
    };
  }
  return {
    accountId: dash.accountId,
    dateStr: new Date().toLocaleDateString('sv-SE'),
    startedAt: Date.now(),
    matches: overall?.matches ?? 0,
    wins: overall?.wins ?? 0,
    kills: overall?.kills ?? 0,
    deaths: overall?.deaths ?? 0,
    seasonLevel: dash.seasonLevel,
    rankedProgressByTrack,
  };
}

export default function App() {
  const [userState, setUserState] = useState<UserState>(DEFAULT_USER_STATE);
  const [stateLoaded, setStateLoaded] = useState(false);
  const [windowMode, setWindowModeState] = useState<WindowMode>('hub');
  const [hubTab, setHubTab] = useState<HubTab>('combo');
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo>({
    os: 'windows',
    isWayland: false,
    isHyprland: false,
    desktop: 'windows',
    desktopWidgetAvailable: false,
  });
  const [nativeWidgetRunning, setNativeWidgetRunning] = useState(false);

  const [shop, setShop] = useState<ShopResponse | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [newCosmetics, setNewCosmetics] = useState<NewCosmeticsResponse | null>(null);
  const [lockerItems, setLockerItems] = useState<CosmeticItem[]>([]);
  const [epicDashboard, setEpicDashboard] = useState<EpicFullDashboard | null>(null);
  const [palettes, setPalettes] = useState<PaletteMap>({});
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(null);

  const [loadingShop, setLoadingShop] = useState(false);
  const [loadingLocker, setLoadingLocker] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [syncingEpic, setSyncingEpic] = useState(false);
  const [toast, setToast] = useState<{ kind: 'sync' | 'ok' | 'err'; text: string } | null>(null);

  const [selectedModal, setSelectedModal] = useState<{
    item: CosmeticItem;
    shopEntry?: ShopItem;
  } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showEpicLogin, setShowEpicLogin] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [pendingDuelFriend, setPendingDuelFriend] = useState<EpicFriendItem | null>(null);
  const [sessionBaseline, setSessionBaseline] = useState<SessionDeltaSummary | null>(null);
  const [comboInitialEquipItem, setComboInitialEquipItem] = useState<CosmeticItem | null>(null);
  const [pendingInspectId, setPendingInspectId] = useState<string | null>(null);

  const inflightPaletteIds = useRef<Set<string>>(new Set());
  const palettesRef = useRef<PaletteMap>(palettes);
  palettesRef.current = palettes;

  const syncedShopDayRef = useRef<string | null>(null);
  const cloudInitialPulledForUserRef = useRef<string | null>(null);

  const lang: Language = userState.settings.language;
  const soundFxRef = useRef(userState.settings.soundFx);
  soundFxRef.current = userState.settings.soundFx;

  const showTempToast = useCallback((kind: 'sync' | 'ok' | 'err', text: string, ms = 4000) => {
    setToast({ kind, text });
    if (ms > 0) {
      setTimeout(() => setToast(null), ms);
    }
  }, []);

  const switchWindowMode = useCallback((nextMode: WindowMode) => {
    setWindowModeState(nextMode);
    void setWindowMode(nextMode);
    playUiSound('tab', soundFxRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key.toLowerCase() === 'm' || e.code === 'KeyM')) {
        e.preventDefault();
        setWindowModeState((prev) => {
          const next: WindowMode = prev === 'widget' ? 'hub' : 'widget';
          void setWindowMode(next);
          return next;
        });
        playUiSound('tab', soundFxRef.current);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        playUiSound('tab', soundFxRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDesktopIpcCommand = useCallback((cmd: IpcCommand) => {
    setWindowModeState('hub');
    if (
      cmd.tab === 'combo' ||
      cmd.action === 'open_combo' ||
      cmd.tab === 'studio3d' ||
      cmd.action === 'open_3d'
    ) {
      setHubTab('combo');
    } else if (cmd.tab === 'shop') {
      setHubTab('shop');
    } else if (cmd.tab === 'new') {
      setHubTab('island');
    } else if (cmd.tab === 'locker') {
      setHubTab('locker');
    }
    if (cmd.itemId) {
      setPendingInspectId(cmd.itemId);
    }
  }, []);

  const loadLockerSlice = useCallback(
    async (language: Language, lockerIds: string[], wishlistIds: string[]) => {
      const combined = Array.from(new Set([...lockerIds, ...wishlistIds]));
      if (combined.length === 0) {
        setLockerItems([]);
        return;
      }
      setLoadingLocker(true);
      try {
        const items = await fetchLockerItems(language, combined);
        setLockerItems(items);
      } catch {
        // non-fatal
      } finally {
        setLoadingLocker(false);
      }
    },
    []
  );

  const loadDashboard = useCallback(async (language: Language, force = false) => {
    setLoadingDashboard(true);
    try {
      const dash = await fetchEpicFullDashboard(language, force);
      setEpicDashboard(dash);
    } catch {
      // non-fatal if session expired
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  const applyEpicSyncResult = useCallback(
    (res: EpicSyncResult) => {
      setSyncingEpic(false);
      setShowEpicLogin(false);
      playUiSound('combo', soundFxRef.current);
      setUserState((prev) => ({
        ...prev,
        lockerIds: res.syncedLockerIds,
        epicAccount: res.account,
      }));
      void loadDashboard(lang, true);
      showTempToast(
        'ok',
        lang === 'ru'
          ? `Аккаунт ${res.account.displayName} подключён: ${res.account.syncedCount} предметов!`
          : `Connected ${res.account.displayName}: ${res.account.syncedCount} items!`,
        4500
      );
    },
    [lang, loadDashboard, showTempToast]
  );

  // Listen to native Epic OAuth window callback events
  useEffect(() => {
    let unlisteners: (() => void)[] = [];
    let active = true;

    (async () => {
      const subs = await listenEpicAuthEvents(
        () => {
          if (!active) return;
          setShowEpicLogin(false);
          setSyncingEpic(true);
          setToast({
            kind: 'sync',
            text:
              lang === 'ru'
                ? 'Вход выполнен! Синхронизируем шкафчик, ранги и кошелёк...'
                : 'Signed in! Syncing your locker, ranks & wallet...',
          });
        },
        (res: EpicSyncResult) => {
          if (!active) return;
          applyEpicSyncResult(res);
        },
        (msg: string) => {
          if (!active) return;
          setSyncingEpic(false);
          showTempToast('err', msg, 5000);
        }
      );
      unlisteners = subs;
    })();

    return () => {
      active = false;
      unlisteners.forEach((fn) => fn());
    };
  }, [lang, applyEpicSyncResult, showTempToast]);

  useEffect(() => {
    let active = true;
    let unlisteners: (() => void)[] = [];

    (async () => {
      const [loadedState, cachedPal, plat, widgetRunning, startupCmd] = await Promise.all([
        loadUserState().catch(() => DEFAULT_USER_STATE),
        loadAllCachedPalettes().catch(() => ({})),
        getPlatformInfo().catch(() => ({
          os: 'windows',
          isWayland: false,
          isHyprland: false,
          desktop: 'windows',
          desktopWidgetAvailable: false,
        })),
        isNativeDesktopWidgetRunning().catch(() => false),
        getStartupCommand().catch(() => null),
      ]);

      if (!active) return;
      setUserState(loadedState);
      if (loadedState.settings.startMode === 'widget') {
        setWindowModeState('widget');
      }
      setPalettes(cachedPal);
      setPlatformInfo(plat);
      setNativeWidgetRunning(widgetRunning);
      setStateLoaded(true);

      if (startupCmd) {
        handleDesktopIpcCommand(startupCmd);
      }

      unlisteners = await listenSystemEvents(
        (mode) => setWindowModeState(mode),
        () => void loadCoreData(loadedState.settings.language, true),
        handleDesktopIpcCommand
      );
    })();

    return () => {
      active = false;
      unlisteners.forEach((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleDesktopIpcCommand]);

  // Subscribe to DripKit Cloud (Supabase) auth state
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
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

  const persistState = useCallback((updater: (prev: UserState) => UserState) => {
    setUserState((prev) => {
      const next = updater(prev);
      void saveUserState(next).catch(() => {});
      return next;
    });
  }, []);

  const handleApplyCloudPull = useCallback(
    (pulled: { lockerIds: string[]; wishlistIds: string[]; savedCombos: SavedCombo[] }) => {
      persistState((prev) => {
        const mergedLocker = Array.from(new Set([...prev.lockerIds, ...pulled.lockerIds]));
        const mergedWishlist = Array.from(new Set([...prev.wishlistIds, ...pulled.wishlistIds]));
        const existingIds = new Set(prev.savedCombos.map((c) => c.id));
        const extraCombos = pulled.savedCombos.filter((c) => !existingIds.has(c.id));
        return {
          ...prev,
          lockerIds: mergedLocker,
          wishlistIds: mergedWishlist,
          savedCombos: [...prev.savedCombos, ...extraCombos].slice(0, 200),
        };
      });
    },
    [persistState]
  );

  // Pull cloud presets/wishlist once when user signs into DripKit Cloud
  useEffect(() => {
    if (!stateLoaded || !cloudUser) return;
    if (cloudInitialPulledForUserRef.current === cloudUser.id) return;
    cloudInitialPulledForUserRef.current = cloudUser.id;
    void pullStateFromCloud()
      .then((pulled) => {
        if (pulled) {
          handleApplyCloudPull(pulled);
        }
      })
      .catch(() => {});
  }, [stateLoaded, cloudUser, handleApplyCloudPull]);

  // Debounced background push to DripKit Cloud when userState changes while signed in
  useEffect(() => {
    if (!stateLoaded || !cloudUser) return;
    const tId = setTimeout(() => {
      void syncStateToCloud(userState).catch(() => {});
    }, 2200);
    return () => clearTimeout(tId);
  }, [
    stateLoaded,
    cloudUser,
    userState.lockerIds,
    userState.wishlistIds,
    userState.savedCombos,
    userState.epicAccount,
    userState.settings.language,
  ]);

  // Gently load Epic Full Dashboard 1.4s after startup if Epic account is linked + 3-min telemetry auto-refresh
  useEffect(() => {
    if (!stateLoaded || !userState.epicAccount) return;
    const tId = setTimeout(() => {
      void loadDashboard(lang, false);
    }, 1400);
    const pollId = setInterval(() => {
      void loadDashboard(lang, true);
    }, 180_000);
    return () => {
      clearTimeout(tId);
      clearInterval(pollId);
    };
  }, [stateLoaded, Boolean(userState.epicAccount), lang, loadDashboard]);

  // Initialize or restore daily Live Session Delta baseline
  useEffect(() => {
    if (!epicDashboard) return;
    setSessionBaseline((prev) => {
      if (prev && prev.accountId === epicDashboard.accountId) return prev;
      const key = getTodaySessionKey(epicDashboard.accountId);
      const legacyKey = getLegacySessionKey(epicDashboard.accountId);
      try {
        const raw = localStorage.getItem(key) ?? localStorage.getItem(legacyKey);
        if (raw) {
          const parsed = JSON.parse(raw) as SessionDeltaSummary;
          if (parsed && parsed.accountId === epicDashboard.accountId) return parsed;
        }
      } catch {
        // ignore invalid JSON
      }
      const fresh = buildSessionBaseline(epicDashboard);
      try {
        localStorage.setItem(key, JSON.stringify(fresh));
      } catch {
        // ignore storage quota
      }
      return fresh;
    });
  }, [epicDashboard]);

  const handleResetSessionBaseline = useCallback(() => {
    if (!epicDashboard) return;
    const fresh = buildSessionBaseline(epicDashboard);
    setSessionBaseline(fresh);
    try {
      localStorage.setItem(getTodaySessionKey(epicDashboard.accountId), JSON.stringify(fresh));
    } catch {
      // ignore
    }
    showTempToast(
      'ok',
      lang === 'ru' ? 'Отсчёт сессии обновлён!' : 'Live session baseline reset!'
    );
  }, [epicDashboard, lang, showTempToast]);

  useEffect(() => {
    if (
      (hubTab === 'career' || hubTab === 'wallet') &&
      userState.epicAccount &&
      !epicDashboard &&
      !loadingDashboard
    ) {
      void loadDashboard(lang, false);
    }
  }, [hubTab, userState.epicAccount, epicDashboard, loadingDashboard, lang, loadDashboard]);

  useEffect(() => {
    if (!pendingInspectId) return;
    const fromShop = shop?.items.find((s) => s.item.id === pendingInspectId)?.item;
    const fromNew = newCosmetics?.items.find((c) => c.id === pendingInspectId);
    const fromLocker = lockerItems.find((c) => c.id === pendingInspectId);
    const target = fromShop || fromNew || fromLocker;
    if (target) {
      setComboInitialEquipItem(target);
      setHubTab('combo');
      setPendingInspectId(null);
    } else if (stateLoaded) {
      void fetchLockerItems(lang, [pendingInspectId]).then((res) => {
        if (res[0]) {
          setComboInitialEquipItem(res[0]);
          setHubTab('combo');
          setPendingInspectId(null);
        }
      });
    }
  }, [pendingInspectId, shop, newCosmetics, lockerItems, stateLoaded, lang]);

  const requestPalettes = useCallback(async (reqs: { id: string; url: string }[]) => {
    const cur = palettesRef.current;
    const filtered = reqs.filter(
      (r) => r.url && !cur[r.id] && !inflightPaletteIds.current.has(r.id)
    );
    if (filtered.length === 0) return;
    filtered.forEach((r) => inflightPaletteIds.current.add(r.id));
    try {
      const fresh = await extractPalettes(filtered);
      if (Object.keys(fresh).length > 0) {
        setPalettes((prev) => ({ ...prev, ...fresh }));
      }
    } catch {
      // ignore
    } finally {
      filtered.forEach((r) => inflightPaletteIds.current.delete(r.id));
    }
  }, []);

  const loadCoreData = useCallback(async (language: Language, force = false) => {
    setLoadingShop(true);
    setShopError(null);
    try {
      const [shopRes, newRes] = await Promise.allSettled([
        fetchShop(language, force),
        fetchNewCosmetics(language, force),
      ]);

      if (shopRes.status === 'fulfilled') {
        setShop(shopRes.value);
        if (syncedShopDayRef.current !== shopRes.value.date) {
          syncedShopDayRef.current = shopRes.value.date;
          void syncTodayShopToCloud(shopRes.value);
        }
      } else {
        setShopError(
          shopRes.reason instanceof Error ? shopRes.reason.message : String(shopRes.reason)
        );
      }

      if (newRes.status === 'fulfilled') {
        setNewCosmetics(newRes.value);
      }
    } finally {
      setLoadingShop(false);
    }
  }, []);

  useEffect(() => {
    let lastUtcDate = new Date().getUTCDate();
    const timer = setInterval(() => {
      const curUtcDate = new Date().getUTCDate();
      if (curUtcDate !== lastUtcDate) {
        lastUtcDate = curUtcDate;
        void loadCoreData(lang, true);
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [lang, loadCoreData]);

  useEffect(() => {
    if (!stateLoaded) return;
    void loadCoreData(lang, false);
  }, [stateLoaded, lang, loadCoreData]);

  useEffect(() => {
    if (!stateLoaded) return;
    void loadLockerSlice(lang, userState.lockerIds, userState.wishlistIds);
  }, [stateLoaded, lang, userState.lockerIds, userState.wishlistIds, loadLockerSlice]);

  const ownedSet = useMemo(() => new Set(userState.lockerIds), [userState.lockerIds]);
  const wishlistSet = useMemo(() => new Set(userState.wishlistIds), [userState.wishlistIds]);

  const lockerOutfits = useMemo(() => {
    const map = new Map<string, CosmeticItem>();
    for (const c of lockerItems) {
      if (ownedSet.has(c.id) && c.itemType === 'outfit') map.set(c.id, c);
    }
    for (const s of shop?.items ?? []) {
      if (ownedSet.has(s.item.id) && s.item.itemType === 'outfit') map.set(s.item.id, s.item);
    }
    return Array.from(map.values());
  }, [lockerItems, shop, ownedSet]);

  useEffect(() => {
    const cur = palettesRef.current;
    const needed: { id: string; url: string }[] = [];
    const seen = new Set<string>();
    const enqueue = (item: CosmeticItem) => {
      if (seen.has(item.id) || cur[item.id]) return;
      const url = getPaletteSourceUrl(item);
      if (!url) return;
      seen.add(item.id);
      needed.push({ id: item.id, url });
    };

    lockerOutfits.slice(0, 28).forEach(enqueue);
    if (shop) {
      shop.items.slice(0, 32).forEach((s) => enqueue(s.item));
    }

    if (needed.length > 0) void requestPalettes(needed);
  }, [shop, lockerOutfits, requestPalettes]);

  useEffect(() => {
    if (!stateLoaded || !shop || !userState.settings.notifyWishlist) return;
    if (userState.lastNotifiedShopDate === shop.date) return;
    const hits = shop.items.filter((s) => wishlistSet.has(s.item.id));
    if (hits.length === 0) return;
    const names = hits
      .slice(0, 3)
      .map((h) => h.item.name)
      .join(', ');
    void sendDesktopNotification(
      'DripKit — Wishlist Hit!',
      `${t(lang, 'wishlistHitBanner')} ${names}`
    );
    persistState((prev) => ({ ...prev, lastNotifiedShopDate: shop.date }));
  }, [
    stateLoaded,
    shop,
    wishlistSet,
    userState.settings.notifyWishlist,
    userState.lastNotifiedShopDate,
    lang,
    persistState,
  ]);

  const [shopMatches, setShopMatches] = useState<ShopLockerMatch[]>([]);

  useEffect(() => {
    if (!shop || lockerOutfits.length === 0) {
      setShopMatches([]);
      return;
    }
    let cancelled = false;
    if (isTauriEnv()) {
      void computeShopMatchesNative(shop.items, lockerOutfits, userState.lockerIds)
        .then((res) => {
          if (!cancelled) setShopMatches(res);
        })
        .catch(() => {
          if (!cancelled) {
            setShopMatches(
              computeShopMatchesForLocker(shop.items, lockerOutfits, ownedSet, palettes)
            );
          }
        });
    } else {
      setShopMatches(computeShopMatchesForLocker(shop.items, lockerOutfits, ownedSet, palettes));
    }
    return () => {
      cancelled = true;
    };
  }, [shop, lockerOutfits, userState.lockerIds, ownedSet, palettes]);

  const handleOpenEpicLogin = useCallback(() => {
    playUiSound('equip', soundFxRef.current);
    setShowEpicLogin(true);
  }, []);

  const handleResyncEpic = useCallback(async () => {
    if (syncingEpic) return;
    setSyncingEpic(true);
    try {
      const res = await epicResyncLocker(lang);
      playUiSound('combo', soundFxRef.current);
      setUserState((prev) => ({
        ...prev,
        lockerIds: res.syncedLockerIds,
        epicAccount: res.account,
      }));
      void loadDashboard(lang, true);
      showTempToast(
        'ok',
        lang === 'ru'
          ? `Профиль обновлён: ${res.account.syncedCount} предметов!`
          : `Locker refreshed: ${res.account.syncedCount} items!`
      );
    } catch {
      void handleOpenEpicLogin();
    } finally {
      setSyncingEpic(false);
    }
  }, [syncingEpic, lang, loadDashboard, handleOpenEpicLogin, showTempToast]);

  const handleEquipInFortnite = useCallback(
    async (slots: {
      outfitId: string | null;
      backpackId: string | null;
      pickaxeId: string | null;
      gliderId: string | null;
      wrapId: string | null;
      shoeId?: string | null;
      contrailId?: string | null;
      outfitVariants?: EquipVariantChoice[];
    }) => {
      try {
        const msg = await equipComboInFortnite(slots);
        showTempToast('ok', msg);
        void loadDashboard(lang, true);
      } catch (e) {
        showTempToast('err', String(e), 5000);
      }
    },
    [lang, loadDashboard, showTempToast]
  );

  const handlePurchaseShopItem = useCallback(
    async (cosmeticId: string, price: number) => {
      const newBalance = await purchaseShopCosmetic(cosmeticId, price);
      playUiSound('combo', soundFxRef.current);
      setUserState((prev) => ({
        ...prev,
        lockerIds: prev.lockerIds.includes(cosmeticId)
          ? prev.lockerIds
          : [...prev.lockerIds, cosmeticId],
        epicAccount: prev.epicAccount
          ? { ...prev.epicAccount, vbucksBalance: newBalance }
          : prev.epicAccount,
      }));
      void loadDashboard(lang, true);
      showTempToast(
        'ok',
        lang === 'ru'
          ? `Предмет куплен на аккаунт! Остаток: ${newBalance.toLocaleString()} V`
          : `Purchased! Remaining balance: ${newBalance.toLocaleString()} V`
      );
    },
    [lang, loadDashboard, showTempToast]
  );

  const handleLogoutEpic = useCallback(async () => {
    await epicLogout().catch(() => {});
    setEpicDashboard(null);
    setSessionBaseline(null);
    setUserState((prev) => ({ ...prev, epicAccount: null }));
  }, []);

  const handleToggleOwned = useCallback(
    (id: string) => {
      playUiSound('equip', soundFxRef.current);
      persistState((prev) => {
        const exists = prev.lockerIds.includes(id);
        return {
          ...prev,
          lockerIds: exists ? prev.lockerIds.filter((x) => x !== id) : [...prev.lockerIds, id],
        };
      });
    },
    [persistState]
  );

  const handleToggleWishlist = useCallback(
    (id: string) => {
      playUiSound('style', soundFxRef.current);
      persistState((prev) => {
        const exists = prev.wishlistIds.includes(id);
        return {
          ...prev,
          wishlistIds: exists
            ? prev.wishlistIds.filter((x) => x !== id)
            : [...prev.wishlistIds, id],
        };
      });
    },
    [persistState]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserState['settings']>) => {
      if (typeof patch.alwaysOnTop === 'boolean') {
        void setAlwaysOnTop(patch.alwaysOnTop);
      }
      persistState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [persistState]
  );

  const handleToggleAutostart = useCallback(
    async (enabled: boolean) => {
      try {
        const actual = await setAutostart(enabled);
        handleUpdateSettings({ autostart: actual });
      } catch {
        handleUpdateSettings({ autostart: enabled });
      }
    },
    [handleUpdateSettings]
  );

  const handleToggleDesktopWidget = useCallback(async () => {
    try {
      const running = await toggleNativeDesktopWidget(!nativeWidgetRunning);
      setNativeWidgetRunning(running);
      playUiSound('equip', soundFxRef.current);
    } catch {
      // ignore
    }
  }, [nativeWidgetRunning]);

  const handleImportState = useCallback(
    (raw: string): boolean => {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return false;
        const lockerIds = Array.isArray(parsed.lockerIds)
          ? parsed.lockerIds.filter((x: unknown): x is string => typeof x === 'string')
          : userState.lockerIds;
        const wishlistIds = Array.isArray(parsed.wishlistIds)
          ? parsed.wishlistIds.filter((x: unknown): x is string => typeof x === 'string')
          : userState.wishlistIds;
        const savedCombos = Array.isArray(parsed.savedCombos)
          ? (parsed.savedCombos as SavedCombo[])
          : userState.savedCombos;

        persistState((prev) => ({
          ...prev,
          lockerIds,
          wishlistIds,
          savedCombos,
        }));
        return true;
      } catch {
        return false;
      }
    },
    [userState.lockerIds, userState.wishlistIds, userState.savedCombos, persistState]
  );

  const handleSaveCombo = useCallback(
    (combo: SavedCombo) => {
      persistState((prev) => ({
        ...prev,
        savedCombos: [combo, ...prev.savedCombos].slice(0, 200),
      }));
    },
    [persistState]
  );

  const handleImportCombos = useCallback(
    (incoming: SavedCombo[]) => {
      if (incoming.length === 0) return;
      persistState((prev) => {
        const sig = (c: SavedCombo) =>
          `${c.outfitId}|${c.backpackId ?? ''}|${c.pickaxeId ?? ''}|${c.gliderId ?? ''}|${c.shoeId ?? ''}|${c.contrailId ?? ''}|${c.wrapId ?? ''}`;
        const existingSigs = new Set(prev.savedCombos.map(sig));
        const fresh: SavedCombo[] = [];
        for (const c of incoming) {
          const s = sig(c);
          if (!existingSigs.has(s)) {
            existingSigs.add(s);
            fresh.push(c);
          }
        }
        return {
          ...prev,
          savedCombos: [...fresh, ...prev.savedCombos].slice(0, 200),
        };
      });
    },
    [persistState]
  );

  const handlePrecomputePalettes = useCallback(async () => {
    const rep = await precomputeLockerPalettes(lang, userState.lockerIds);
    const allCached = await loadAllCachedPalettes().catch(() => null);
    if (allCached) setPalettes(allCached);
    return rep;
  }, [lang, userState.lockerIds]);

  const handleUpdateCombo = useCallback(
    (id: string, patch: Partial<SavedCombo>) => {
      persistState((prev) => ({
        ...prev,
        savedCombos: prev.savedCombos.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },
    [persistState]
  );

  const handleDeleteCombo = useCallback(
    (id: string) => {
      persistState((prev) => ({
        ...prev,
        savedCombos: prev.savedCombos.filter((c) => c.id !== id),
      }));
      void deletePresetFromCloud(id);
    },
    [persistState]
  );

  const handleSelectItem = useCallback(
    (item: CosmeticItem, shopEntry?: ShopItem) => {
      setSelectedModal({ item, shopEntry });
      if (!palettesRef.current[item.id]) {
        const url = getPaletteSourceUrl(item);
        if (url) void requestPalettes([{ id: item.id, url }]);
      }
    },
    [requestPalettes]
  );

  const handleToggleSound = useCallback(() => {
    handleUpdateSettings({ soundFx: !userState.settings.soundFx });
  }, [handleUpdateSettings, userState.settings.soundFx]);

  const handleHideToTray = useCallback(() => {
    void hideToTray();
  }, []);

  const handleCloseWindow = useCallback(() => {
    if (userState.settings.closeToTray) {
      void hideToTray();
    } else {
      void quitApp();
    }
  }, [userState.settings.closeToTray]);

  const handleToggleLang = useCallback(() => {
    handleUpdateSettings({ language: lang === 'ru' ? 'en' : 'ru' });
  }, [handleUpdateSettings, lang]);

  const handleRefresh = useCallback(() => {
    void loadCoreData(lang, true);
    void loadLockerSlice(lang, userState.lockerIds, userState.wishlistIds);
    if (userState.epicAccount) {
      void loadDashboard(lang, true);
    }
  }, [
    loadCoreData,
    loadLockerSlice,
    loadDashboard,
    lang,
    userState.lockerIds,
    userState.wishlistIds,
    userState.epicAccount,
  ]);

  const handleRefreshDashboard = useCallback(() => {
    void loadDashboard(lang, true);
  }, [loadDashboard, lang]);

  const handleOpenSettings = useCallback(() => {
    setShowSettings(true);
  }, []);

  const handleNotifyToast = useCallback(
    (kind: 'ok' | 'err', text: string) => {
      showTempToast(kind, text);
    },
    [showTempToast]
  );

  const handleOpenCommandPalette = useCallback(() => {
    setCommandPaletteOpen(true);
  }, []);

  const handleConsumedDuelFriend = useCallback(() => {
    setPendingDuelFriend(null);
  }, []);

  return (
    <LazyMotion features={domMax} strict>
      <div className="h-screen w-screen overflow-hidden bg-[#0B0E14]">
        {windowMode === 'widget' ? (
          <WidgetView
            lang={lang}
            alwaysOnTop={userState.settings.alwaysOnTop}
            epicAccount={userState.epicAccount}
            epicDashboard={epicDashboard}
            sessionBaseline={sessionBaseline}
            shop={shop}
            newCosmetics={newCosmetics}
            shopMatches={shopMatches}
            ownedSet={ownedSet}
            wishlistSet={wishlistSet}
            loadingShop={loadingShop}
            onExpandHub={(targetTab) => {
              if (targetTab) setHubTab(targetTab);
              switchWindowMode('hub');
            }}
            onToggleAlwaysOnTop={() =>
              handleUpdateSettings({ alwaysOnTop: !userState.settings.alwaysOnTop })
            }
            onRefresh={handleRefresh}
            onHideToTray={handleHideToTray}
            onOpenEpicLogin={handleOpenEpicLogin}
            onToggleWishlist={handleToggleWishlist}
            onOpenItemInStudio={(item) => {
              setComboInitialEquipItem(item);
              setHubTab('combo');
              switchWindowMode('hub');
            }}
            onInspectItemInHub={(item, shopEntry) => {
              switchWindowMode('hub');
              handleSelectItem(item, shopEntry);
            }}
          />
        ) : (
          <HubView
            lang={lang}
            soundEnabled={userState.settings.soundFx}
            activeTab={hubTab}
            epicAccount={userState.epicAccount}
            epicDashboard={epicDashboard}
            loadingDashboard={loadingDashboard}
            syncingEpic={syncingEpic}
            shop={shop}
            shopError={shopError}
            newCosmetics={newCosmetics}
            lockerItems={lockerItems}
            ownedIds={userState.lockerIds}
            wishlistIds={userState.wishlistIds}
            shopMatches={shopMatches}
            palettes={palettes}
            ownedSet={ownedSet}
            wishlistSet={wishlistSet}
            savedCombos={userState.savedCombos}
            comboInitialEquipItem={comboInitialEquipItem}
            platformInfo={platformInfo}
            nativeWidgetRunning={nativeWidgetRunning}
            loadingShop={loadingShop}
            loadingLocker={loadingLocker}
            onChangeTab={setHubTab}
            onOpenEpicLogin={handleOpenEpicLogin}
            onResyncEpic={handleResyncEpic}
            onRefreshDashboard={handleRefreshDashboard}
            onEquipInFortnite={handleEquipInFortnite}
            sessionBaseline={sessionBaseline}
            onResetSessionBaseline={handleResetSessionBaseline}
            onNotifyToast={handleNotifyToast}
            onOpenCommandPalette={handleOpenCommandPalette}
            pendingDuelFriend={pendingDuelFriend}
            onConsumedDuelFriend={handleConsumedDuelFriend}
            onLogoutEpic={handleLogoutEpic}
            onEnterWidgetMode={() => switchWindowMode('widget')}
            onToggleNativeDesktopWidget={handleToggleDesktopWidget}
            onToggleSound={handleToggleSound}
            onHideToTray={handleHideToTray}
            closeToTray={userState.settings.closeToTray}
            onCloseWindow={handleCloseWindow}
            onToggleLang={handleToggleLang}
            onRefresh={handleRefresh}
            onOpenSettings={handleOpenSettings}
            onSelectItem={handleSelectItem}
            onToggleOwned={handleToggleOwned}
            onToggleWishlist={handleToggleWishlist}
            onRequestPalettes={requestPalettes}
            onSaveCombo={handleSaveCombo}
            onImportCombos={handleImportCombos}
            onUpdateCombo={handleUpdateCombo}
            onDeleteCombo={handleDeleteCombo}
            onInspectById={setPendingInspectId}
          />
        )}

        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl border shadow-2xl flex items-center gap-2.5 text-xs font-display font-bold animate-modal-in ${
              toast.kind === 'ok'
                ? 'bg-[#101A17] border-[#00E676]/60 text-[#5CFFAC]'
                : toast.kind === 'err'
                  ? 'bg-[#1F1216] border-rose-500/60 text-rose-200'
                  : 'bg-[#101622] border-[#00E5FF]/60 text-[#00E5FF]'
            }`}
          >
            {toast.kind === 'sync' && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            {toast.kind === 'ok' && <Check className="w-4 h-4 text-[#00E676] shrink-0" />}
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <Suspense fallback={null}>
          {selectedModal && (
            <CosmeticModal
              item={selectedModal.item}
              shopEntry={selectedModal.shopEntry}
              palette={palettes[selectedModal.item.id]}
              lang={lang}
              isOwned={ownedSet.has(selectedModal.item.id)}
              isWishlisted={wishlistSet.has(selectedModal.item.id)}
              epicAccount={userState.epicAccount}
              unlockedTags={epicDashboard?.unlockedVariants[selectedModal.item.id]}
              onClose={() => setSelectedModal(null)}
              onToggleOwned={() => handleToggleOwned(selectedModal.item.id)}
              onToggleWishlist={() => handleToggleWishlist(selectedModal.item.id)}
              onPurchaseWithVbucks={handlePurchaseShopItem}
              onTryInCombo={() => {
                const item = selectedModal.item;
                playUiSound('equip', userState.settings.soundFx);
                setComboInitialEquipItem(item);
                setSelectedModal(null);
                setHubTab('combo');
              }}
            />
          )}

          {commandPaletteOpen && (
            <CommandPaletteModal
              lang={lang}
              lockerItems={lockerItems}
              shopItems={shop?.items ?? []}
              friends={epicDashboard?.friends ?? []}
              onClose={() => setCommandPaletteOpen(false)}
              onNavigateTab={(tab) => setHubTab(tab)}
              onRefreshAll={handleRefresh}
              onSelectCosmetic={(item, shopEntry) => handleSelectItem(item, shopEntry)}
              onDuelFriend={(fr) => {
                setPendingDuelFriend(fr);
                setHubTab('career');
              }}
            />
          )}

          {showEpicLogin && (
            <EpicLoginModal
              lang={lang}
              onClose={() => setShowEpicLogin(false)}
              onAuthorized={applyEpicSyncResult}
              onErrorToast={(msg) => showTempToast('err', msg, 5000)}
            />
          )}

          {showSettings && (
            <SettingsModal
              userState={userState}
              platformInfo={platformInfo}
              cachedPalettesCount={Object.keys(palettes).length}
              onClose={() => setShowSettings(false)}
              onUpdateSettings={handleUpdateSettings}
              onToggleAutostart={(v) => void handleToggleAutostart(v)}
              onPrecomputePalettes={handlePrecomputePalettes}
              onImportState={handleImportState}
              onApplyCloudPull={handleApplyCloudPull}
              onQuit={() => void quitApp()}
            />
          )}
        </Suspense>
      </div>
    </LazyMotion>
  );
}

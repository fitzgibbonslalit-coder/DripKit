import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type {
  CarCosmeticItem,
  CatalogPageResponse,
  CatalogQueryParams,
  CatalogResponse,
  CosmeticItem,
  EpicDeviceCodeSession,
  EpicFullDashboard,
  EpicPollStatus,
  EpicSyncResult,
  EquipVariantChoice,
  FortniteCalendarPayload,
  FriendComparisonProfile,
  IpcCommand,
  IslandNewsPayload,
  JamTrackItem,
  Language,
  NewCosmeticsResponse,
  PaletteMap,
  PalettePrecomputeReport,
  PlatformInfo,
  ShopHistoryDay,
  ShopItem,
  ShopLockerMatch,
  ShopResponse,
  UserState,
  WindowMode,
} from '../types/fortnite';
import { toCachedImgUrl } from './rarityVisuals';

export const isTauriEnv = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const DEFAULT_USER_STATE: UserState = {
  lockerIds: [],
  wishlistIds: [],
  savedCombos: [],
  settings: {
    language: 'ru',
    startMode: 'hub',
    alwaysOnTop: false,
    closeToTray: true,
    notifyWishlist: true,
    autostart: false,
    soundFx: true,
    fortniteApiKey: null,
  },
  lastNotifiedShopDate: null,
};

const LOCAL_STORAGE_KEY = 'dripkit_browser_state_v3';
const LEGACY_STORAGE_KEY = 'vaultpulse_browser_state_v2';

function detectBrowserPlatform(): string {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

export async function fetchShop(language: Language, forceRefresh = false): Promise<ShopResponse> {
  if (!isTauriEnv()) {
    const resp = await fetch(
      `https://fortnite-api.com/v2/shop?language=${language}&responseFlags=4`
    );
    if (!resp.ok) throw new Error(`Shop HTTP ${resp.status}`);
    return {
      date: new Date().toISOString(),
      vbuckIcon: null,
      language,
      fetchedAt: Math.floor(Date.now() / 1000),
      totalEntries: 0,
      items: [],
    };
  }
  return invoke<ShopResponse>('get_shop', { language, forceRefresh });
}

export async function fetchNewCosmetics(
  language: Language,
  forceRefresh = false
): Promise<NewCosmeticsResponse> {
  if (!isTauriEnv()) {
    return {
      build: 'Web Preview',
      date: new Date().toISOString(),
      language,
      fetchedAt: Math.floor(Date.now() / 1000),
      items: [],
    };
  }
  return invoke<NewCosmeticsResponse>('get_new_cosmetics', { language, forceRefresh });
}

export async function fetchCatalog(
  language: Language,
  forceRefresh = false
): Promise<CatalogResponse> {
  if (!isTauriEnv()) {
    return { language, fetchedAt: Math.floor(Date.now() / 1000), total: 0, items: [] };
  }
  return invoke<CatalogResponse>('get_catalog', { language, forceRefresh });
}

export async function fetchLockerItems(
  language: Language,
  ids: string[]
): Promise<CosmeticItem[]> {
  if (!isTauriEnv() || ids.length === 0) return [];
  return invoke<CosmeticItem[]>('get_locker_items', { language, ids });
}

export async function queryCatalogPage(
  params: CatalogQueryParams,
  ownedIds: string[],
  wishlistIds: string[]
): Promise<CatalogPageResponse> {
  if (!isTauriEnv()) {
    return {
      total: 0,
      poolTotal: 0,
      items: [],
      typeCounts: {},
      rarityCounts: {},
      chapters: [],
      exclusiveOwnedCount: 0,
      rarestOwnedName: null,
      rarestOwnedDays: 0,
    };
  }
  return invoke<CatalogPageResponse>('query_catalog_page', {
    params,
    ownedIds,
    wishlistIds,
  });
}

export async function fetchCosmeticById(
  language: Language,
  id: string
): Promise<CosmeticItem | null> {
  if (!isTauriEnv()) return null;
  return invoke<CosmeticItem | null>('get_cosmetic_by_id', { language, id });
}

export async function fetchEpicFullDashboard(
  language: Language,
  forceRefresh = false
): Promise<EpicFullDashboard> {
  if (!isTauriEnv()) {
    throw new Error('Epic telemetry requires the DripKit desktop runtime.');
  }
  return invoke<EpicFullDashboard>('get_epic_full_dashboard', { language, forceRefresh });
}

export async function equipComboInFortnite(slots: {
  outfitId: string | null;
  backpackId: string | null;
  pickaxeId: string | null;
  gliderId: string | null;
  wrapId: string | null;
  shoeId?: string | null;
  contrailId?: string | null;
  outfitVariants?: EquipVariantChoice[];
}): Promise<string> {
  if (!isTauriEnv()) {
    throw new Error('Equipping cosmetics requires the DripKit desktop runtime.');
  }
  return invoke<string>('equip_combo_in_fortnite', slots);
}

export async function lookupPlayerProfile(params: {
  accountId?: string;
  displayName?: string;
}): Promise<FriendComparisonProfile> {
  if (!isTauriEnv()) {
    throw new Error('Epic player lookup requires the DripKit desktop runtime.');
  }
  return invoke<FriendComparisonProfile>('lookup_player_profile', params);
}

export async function fetchFortniteCalendar(
  forceRefresh = false
): Promise<FortniteCalendarPayload> {
  if (!isTauriEnv()) {
    return {
      fetchedAt: Math.floor(Date.now() / 1000),
      seasonNumber: 0,
      seasonBegin: null,
      seasonEnd: null,
      dailyStoreEnd: null,
      stwWeeklyStoreEnd: null,
      activeEvents: [],
    };
  }
  return invoke<FortniteCalendarPayload>('get_fortnite_calendar', { forceRefresh });
}

export async function copyPngBlobOrDataUrl(canvas: HTMLCanvasElement): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  // Use Web Clipboard API first on Windows/macOS so transient user activation is preserved
  // without serializing multi-megabyte byte arrays over IPC.
  const isLinuxDesktop =
    typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('linux');

  if (
    !isLinuxDesktop &&
    blob &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return;
    } catch {
      // Fall through to native Tauri clipboard command if available
    }
  }

  if (isTauriEnv()) {
    try {
      if (blob) {
        const buf = await blob.arrayBuffer();
        const pngBytes = Array.from(new Uint8Array(buf));
        await invoke('copy_png_to_clipboard', { pngBytes, pngBase64: null });
        return;
      }
      const dataUrl = canvas.toDataURL('image/png');
      await invoke('copy_png_to_clipboard', { pngBytes: null, pngBase64: dataUrl });
      return;
    } catch {
      // Fall back to Web Clipboard API below
    }
  }

  if (
    blob &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined'
  ) {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return;
  }
  throw new Error('Clipboard image write unavailable');
}

export async function computeShopMatchesNative(
  shopItems: ShopItem[],
  lockerOutfits: CosmeticItem[],
  ownedIds: string[]
): Promise<ShopLockerMatch[]> {
  if (!isTauriEnv() || shopItems.length === 0 || lockerOutfits.length === 0) return [];
  return invoke<ShopLockerMatch[]>('compute_shop_matches', {
    shopItems,
    lockerOutfits,
    ownedIds,
  });
}

export async function loadCanvasImageFast(
  id: string,
  url: string
): Promise<HTMLImageElement | null> {
  if (!url) return null;
  if (isTauriEnv()) {
    const vpUrl = toCachedImgUrl(id, url);
    const viaProtocol = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = vpUrl;
    });
    if (viaProtocol) return viaProtocol;
  }
  try {
    const dataUrl = await fetchImageDataUrl(id, url);
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

export async function setSupportACreator(slug: string): Promise<string> {
  if (!isTauriEnv()) {
    throw new Error('Setting Support-A-Creator requires the DripKit desktop runtime.');
  }
  return invoke<string>('set_sac_code', { slug });
}

export async function purchaseShopCosmetic(
  cosmeticId: string,
  expectedPrice: number
): Promise<number> {
  if (!isTauriEnv()) {
    throw new Error('Purchasing cosmetics requires the DripKit desktop runtime.');
  }
  return invoke<number>('purchase_shop_cosmetic', { cosmeticId, expectedPrice });
}

export async function fetchJamTracks(
  language: Language,
  ownedIds: string[]
): Promise<JamTrackItem[]> {
  if (!isTauriEnv()) return [];
  return invoke<JamTrackItem[]>('get_jam_tracks', { language, ownedIds });
}

export async function fetchCarCosmetics(
  language: Language,
  ownedIds: string[]
): Promise<CarCosmeticItem[]> {
  if (!isTauriEnv()) return [];
  return invoke<CarCosmeticItem[]>('get_car_cosmetics', { language, ownedIds });
}

export async function fetchIslandAndNews(
  language: Language,
  forceRefresh = false
): Promise<IslandNewsPayload> {
  if (!isTauriEnv()) {
    return {
      fetchedAt: Math.floor(Date.now() / 1000),
      mapImagePois: null,
      mapImageBlank: null,
      pois: [],
      news: [],
    };
  }
  return invoke<IslandNewsPayload>('get_island_and_news', { language, forceRefresh });
}

export async function extractPalettes(
  items: { id: string; url: string }[]
): Promise<PaletteMap> {
  if (!isTauriEnv() || items.length === 0) return {};
  return invoke<PaletteMap>('extract_palettes', { items });
}

export async function loadAllCachedPalettes(): Promise<PaletteMap> {
  if (!isTauriEnv()) return {};
  return invoke<PaletteMap>('load_all_cached_palettes');
}

export async function fetchShopHistory(): Promise<ShopHistoryDay[]> {
  if (!isTauriEnv()) return [];
  return invoke<ShopHistoryDay[]>('get_shop_history');
}

export async function precomputeLockerPalettes(
  language: Language,
  ownedIds: string[]
): Promise<PalettePrecomputeReport> {
  if (!isTauriEnv()) {
    return { totalCandidates: 0, alreadyCached: 0, newlyComputed: 0, totalCachedNow: 0 };
  }
  return invoke<PalettePrecomputeReport>('precompute_locker_palettes', {
    language,
    ownedIds,
  });
}

export async function epicOpenLoginWindow(language: Language): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('epic_open_login_window', { language });
}

export async function listenEpicAuthEvents(
  onStarted: () => void,
  onComplete: (res: EpicSyncResult) => void,
  onError: (msg: string) => void
): Promise<UnlistenFn[]> {
  if (!isTauriEnv()) return [];
  const u1 = await listen('epic:sync-started', () => onStarted());
  const u2 = await listen<EpicSyncResult>('epic:sync-complete', (e) => onComplete(e.payload));
  const u3 = await listen<string>('epic:sync-error', (e) => onError(e.payload));
  return [u1, u2, u3];
}

export async function epicOpenAuthCodePage(): Promise<string> {
  if (!isTauriEnv()) return '';
  return invoke<string>('epic_open_auth_code_page');
}

export async function epicLoginWithAuthCode(
  codeInput: string,
  language: Language
): Promise<EpicSyncResult> {
  if (!isTauriEnv()) {
    throw new Error('Epic login requires the DripKit desktop runtime.');
  }
  return invoke<EpicSyncResult>('epic_login_with_auth_code', { codeInput, language });
}

export async function epicStartDeviceLogin(): Promise<EpicDeviceCodeSession> {
  if (!isTauriEnv()) {
    throw new Error('Epic device login requires the DripKit desktop runtime.');
  }
  return invoke<EpicDeviceCodeSession>('epic_start_device_login');
}

export async function epicPollDeviceLogin(
  deviceCode: string,
  language: Language
): Promise<EpicPollStatus> {
  if (!isTauriEnv()) {
    throw new Error('Epic device login requires the DripKit desktop runtime.');
  }
  return invoke<EpicPollStatus>('epic_poll_device_login', { deviceCode, language });
}

export async function epicResyncLocker(language: Language): Promise<EpicSyncResult> {
  if (!isTauriEnv()) {
    throw new Error('Epic resync requires the DripKit desktop runtime.');
  }
  return invoke<EpicSyncResult>('epic_resync_locker', { language });
}

export async function epicLogout(): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('epic_logout');
}

export async function openExternalUrl(url: string): Promise<void> {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) {
    throw new Error('Only HTTPS external links are permitted');
  }
  if (!isTauriEnv()) {
    window.open(trimmed, '_blank', 'noopener,noreferrer');
    return;
  }
  await invoke('open_external_url', { url: trimmed });
}

export async function fetchImageDataUrl(id: string, url: string): Promise<string> {
  if (!isTauriEnv()) return url;
  return invoke<string>('fetch_image_data_url', { id, url });
}

export async function getStartupCommand(): Promise<IpcCommand | null> {
  if (!isTauriEnv()) return null;
  return invoke<IpcCommand | null>('get_startup_command');
}

export async function toggleNativeDesktopWidget(enable: boolean): Promise<boolean> {
  if (!isTauriEnv()) return false;
  return invoke<boolean>('toggle_native_desktop_widget', { enable });
}

export async function isNativeDesktopWidgetRunning(): Promise<boolean> {
  if (!isTauriEnv()) return false;
  return invoke<boolean>('is_native_desktop_widget_running');
}

export async function loadUserState(): Promise<UserState> {
  if (!isTauriEnv()) {
    try {
      const raw =
        localStorage.getItem(LOCAL_STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) return { ...DEFAULT_USER_STATE, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_USER_STATE;
  }
  return invoke<UserState>('load_user_state');
}

export async function saveUserState(state: UserState): Promise<void> {
  if (!isTauriEnv()) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    return;
  }
  await invoke('save_user_state', { state });
}

export async function setWindowMode(mode: WindowMode): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('set_window_mode', { mode });
}

export async function setAlwaysOnTop(pinned: boolean): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('set_always_on_top', { pinned });
}

export async function hideToTray(): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('hide_to_tray');
}

export async function quitApp(): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('quit_app');
}

export async function setAutostart(enabled: boolean): Promise<boolean> {
  if (!isTauriEnv()) return enabled;
  return invoke<boolean>('set_autostart', { enabled });
}

export async function sendDesktopNotification(title: string, body: string): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    await invoke('send_desktop_notification', { title, body });
  } catch {
    // ignore
  }
}

export async function getPlatformInfo(): Promise<PlatformInfo> {
  if (!isTauriEnv()) {
    const os = detectBrowserPlatform();
    return {
      os,
      isWayland: false,
      isHyprland: false,
      desktop: 'web',
      desktopWidgetAvailable: false,
    };
  }
  return invoke<PlatformInfo>('get_platform_info');
}

export async function startWindowDragging(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    await getCurrentWindow().startDragging();
  } catch {
    // ignore
  }
}

export async function listenSystemEvents(
  onMode: (mode: WindowMode) => void,
  onRefresh: () => void,
  onDesktopCommand: (cmd: IpcCommand) => void
): Promise<UnlistenFn[]> {
  if (!isTauriEnv()) return [];
  const u1 = await listen<string>('tray:set-mode', (e) => {
    if (e.payload === 'widget' || e.payload === 'hub') onMode(e.payload);
  });
  const u2 = await listen('tray:refresh', () => onRefresh());
  const u3 = await listen<IpcCommand>('desktop-widget:command', (e) => {
    onDesktopCommand(e.payload);
  });
  return [u1, u2, u3];
}

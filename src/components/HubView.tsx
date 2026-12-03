import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { m } from 'motion/react';
import {
  AlertCircle,
  Car,
  Crown,
  Flame,
  Heart,
  HeartHandshake,
  History,
  Layers,
  Loader2,
  LogOut,
  Minus,
  Monitor,
  Music,
  PictureInPicture2,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CarCosmeticItem,
  CatalogPageResponse,
  CosmeticItem,
  EpicAccountSummary,
  EpicFriendItem,
  EpicFullDashboard,
  EquipVariantChoice,
  IslandNewsPayload,
  JamTrackItem,
  Language,
  NewCosmeticsResponse,
  PaletteMap,
  PlatformInfo,
  SavedCombo,
  SessionDeltaSummary,
  ShopItem,
  ShopLockerMatch,
  ShopResponse,
} from '../types/fortnite';
import { ComboStudioTab } from './ComboStudioTab';
import { VbuckIcon } from './VbuckIcon';
import { VirtualCosmeticGrid, type GridCardEntry } from './VirtualCosmeticGrid';
import { t } from '../i18n/translations';
import { DONATION_ALERTS_URL } from '../utils/supabaseClient';
import {
  fetchCarCosmetics,
  fetchIslandAndNews,
  fetchJamTracks,
  openExternalUrl,
  queryCatalogPage,
  startWindowDragging,
} from '../utils/tauriBridge';
import {
  estimateCosmeticVbucks,
  formatShopResetCompact,
  getRaritySortRank,
  normalizeRarityKey,
  RARITY_FILTER_DEFS,
} from '../utils/rarityVisuals';
import { playUiSound } from '../utils/soundFx';

const CareerRankedTab = lazy(() =>
  import('./CareerRankedTab').then((mod) => ({ default: mod.CareerRankedTab }))
);
const WalletRefundsTab = lazy(() =>
  import('./WalletRefundsTab').then((mod) => ({ default: mod.WalletRefundsTab }))
);
const IslandNewsTab = lazy(() =>
  import('./IslandNewsTab').then((mod) => ({ default: mod.IslandNewsTab }))
);
const ExtraModesGrid = lazy(() =>
  import('./ExtraModesGrid').then((mod) => ({ default: mod.ExtraModesGrid }))
);
const ShopHistoryModal = lazy(() =>
  import('./ShopHistoryModal').then((mod) => ({ default: mod.ShopHistoryModal }))
);

export type HubTab = 'combo' | 'shop' | 'career' | 'wallet' | 'locker' | 'island';

const PAGE_CHUNK = 120;

const ShopCountdownTimer = memo(function ShopCountdownTimer({ lang }: { lang: Language }) {
  const [text, setText] = useState<string>(() => formatShopResetCompact(lang));
  useEffect(() => {
    setText(formatShopResetCompact(lang));
    const id = setInterval(() => {
      setText(formatShopResetCompact(lang));
    }, 20_000);
    return () => clearInterval(id);
  }, [lang]);
  return <span className="font-mono font-bold text-[#00E5FF] tabular-nums">{text}</span>;
});

interface HubViewProps {
  lang: Language;
  soundEnabled: boolean;
  activeTab: HubTab;
  epicAccount?: EpicAccountSummary | null;
  epicDashboard: EpicFullDashboard | null;
  loadingDashboard: boolean;
  syncingEpic: boolean;
  shop: ShopResponse | null;
  shopError?: string | null;
  newCosmetics: NewCosmeticsResponse | null;
  lockerItems: CosmeticItem[];
  ownedIds: string[];
  wishlistIds: string[];
  shopMatches: ShopLockerMatch[];
  palettes: PaletteMap;
  ownedSet: Set<string>;
  wishlistSet: Set<string>;
  savedCombos: SavedCombo[];
  comboInitialEquipItem: CosmeticItem | null;
  platformInfo: PlatformInfo;
  nativeWidgetRunning: boolean;
  loadingShop: boolean;
  loadingLocker: boolean;
  onChangeTab: (tab: HubTab) => void;
  onOpenEpicLogin: () => void;
  onResyncEpic: () => void;
  onRefreshDashboard: () => void;
  onEquipInFortnite: (slots: {
    outfitId: string | null;
    backpackId: string | null;
    pickaxeId: string | null;
    gliderId: string | null;
    wrapId: string | null;
    shoeId?: string | null;
    contrailId?: string | null;
    outfitVariants?: EquipVariantChoice[];
  }) => Promise<void>;
  sessionBaseline: SessionDeltaSummary | null;
  onResetSessionBaseline: () => void;
  onNotifyToast: (kind: 'ok' | 'err', text: string) => void;
  onOpenCommandPalette: () => void;
  pendingDuelFriend: EpicFriendItem | null;
  onConsumedDuelFriend: () => void;
  onLogoutEpic: () => void;
  onEnterWidgetMode: () => void;
  onToggleNativeDesktopWidget: () => void;
  onToggleSound: () => void;
  onHideToTray: () => void;
  closeToTray: boolean;
  onCloseWindow: () => void;
  onToggleLang: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onSelectItem: (item: CosmeticItem, shopEntry?: ShopItem) => void;
  onToggleOwned: (id: string) => void;
  onToggleWishlist: (id: string) => void;
  onRequestPalettes: (items: { id: string; url: string }[]) => void;
  onSaveCombo: (combo: SavedCombo) => void;
  onImportCombos: (combos: SavedCombo[]) => void;
  onUpdateCombo: (id: string, patch: Partial<SavedCombo>) => void;
  onDeleteCombo: (id: string) => void;
  onInspectById: (id: string) => void;
}

const ITEM_TYPE_DEFS: { id: string; ru: string; en: string; always?: boolean }[] = [
  { id: 'all', ru: 'ВСЕ', en: 'ALL', always: true },
  { id: 'outfit', ru: 'ПЕРСОНАЖИ', en: 'OUTFITS', always: true },
  { id: 'backpack', ru: 'СПИНА', en: 'BACK BLINGS', always: true },
  { id: 'pickaxe', ru: 'КИРКИ', en: 'PICKAXES', always: true },
  { id: 'glider', ru: 'ДЕЛЬТАПЛАНЫ', en: 'GLIDERS', always: true },
  { id: 'wrap', ru: 'ОБЁРТКИ', en: 'WRAPS', always: true },
  { id: 'emote', ru: 'ЭМОЦИИ', en: 'EMOTES', always: true },
  { id: 'shoe', ru: 'ОБУВЬ', en: 'KICKS' },
  { id: 'sidekick', ru: 'СПУТНИКИ', en: 'COMPANIONS' },
  { id: 'contrail', ru: 'СЛЕДЫ', en: 'CONTRAILS' },
];

export const HubView = memo(function HubView({
  lang,
  soundEnabled,
  activeTab,
  epicAccount,
  epicDashboard,
  loadingDashboard,
  syncingEpic,
  shop,
  shopError,
  newCosmetics,
  lockerItems,
  ownedIds,
  wishlistIds,
  shopMatches,
  palettes,
  ownedSet,
  wishlistSet,
  savedCombos,
  comboInitialEquipItem,
  platformInfo,
  nativeWidgetRunning,
  loadingShop,
  loadingLocker,
  onChangeTab,
  onOpenEpicLogin,
  onResyncEpic,
  onRefreshDashboard,
  onEquipInFortnite,
  sessionBaseline,
  onResetSessionBaseline,
  onNotifyToast,
  onOpenCommandPalette,
  pendingDuelFriend,
  onConsumedDuelFriend,
  onLogoutEpic,
  onEnterWidgetMode,
  onToggleNativeDesktopWidget,
  onToggleSound,
  onHideToTray,
  closeToTray,
  onCloseWindow,
  onToggleLang,
  onRefresh,
  onOpenSettings,
  onSelectItem,
  onToggleOwned,
  onToggleWishlist,
  onRequestPalettes,
  onSaveCombo,
  onImportCombos,
  onUpdateCombo,
  onDeleteCombo,
  onInspectById,
}: HubViewProps) {
  const [query, setQuery] = useState('');
  const [shopHistoryOpen, setShopHistoryOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [shopSectionFilter, setShopSectionFilter] = useState<string>('all');
  const [onlyWithStyles, setOnlyWithStyles] = useState(false);
  const [onlyExclusive, setOnlyExclusive] = useState(false);
  const [onlyVaulted300, setOnlyVaulted300] = useState(false);

  const [shopSort, setShopSort] = useState<
    'rarest' | 'match' | 'rarity' | 'price_asc' | 'price_desc' | 'section'
  >('rarest');
  const [lockerSort, setLockerSort] = useState<
    'rarity' | 'vault_days' | 'newest' | 'oldest_og' | 'styles' | 'name'
  >('rarity');
  const [onlyWishlist, setOnlyWishlist] = useState(false);
  const [lockerFilter, setLockerFilter] = useState<
    'owned' | 'favorites' | 'archived' | 'wishlist' | 'all'
  >('owned');
  const [collectionDomain, setCollectionDomain] = useState<'br' | 'tracks' | 'cars'>('br');
  const [islandSubTab, setIslandSubTab] = useState<'map_news' | 'new_patch'>('map_news');

  // Extra modes lazy state
  const [jamTracks, setJamTracks] = useState<JamTrackItem[] | null>(null);
  const [cars, setCars] = useState<CarCosmeticItem[] | null>(null);
  const [loadingExtra, setLoadingExtra] = useState(false);
  const [extraError, setExtraError] = useState<string | null>(null);
  const [islandPayload, setIslandPayload] = useState<IslandNewsPayload | null>(null);
  const [loadingIsland, setLoadingIsland] = useState(false);
  const [islandError, setIslandError] = useState<string | null>(null);

  const [lockerPageMeta, setLockerPageMeta] = useState<CatalogPageResponse | null>(null);
  const [lockerPages, setLockerPages] = useState<Record<number, CosmeticItem[]>>({});
  const [loadingLockerPage, setLoadingLockerPage] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const inflightPagesRef = useRef<Set<string>>(new Set());
  const queryEpochRef = useRef(0);

  const deferredQuery = useDeferredValue(query);
  const ru = lang === 'ru';

  const hasActiveFilters =
    query.trim().length > 0 ||
    typeFilter !== 'all' ||
    rarityFilter !== 'all' ||
    chapterFilter !== 'all' ||
    shopSectionFilter !== 'all' ||
    onlyWithStyles ||
    onlyExclusive ||
    onlyVaulted300 ||
    onlyWishlist;

  const resetFilters = useCallback(() => {
    setQuery('');
    setTypeFilter('all');
    setRarityFilter('all');
    setChapterFilter('all');
    setShopSectionFilter('all');
    setOnlyWithStyles(false);
    setOnlyExclusive(false);
    setOnlyVaulted300(false);
    setOnlyWishlist(false);
  }, []);

  const loadExtraMode = useCallback(
    (domain: 'tracks' | 'cars') => {
      setLoadingExtra(true);
      setExtraError(null);
      if (domain === 'tracks') {
        fetchJamTracks(lang, ownedIds)
          .then(setJamTracks)
          .catch((err) => setExtraError(err instanceof Error ? err.message : String(err)))
          .finally(() => setLoadingExtra(false));
      } else {
        fetchCarCosmetics(lang, ownedIds)
          .then(setCars)
          .catch((err) => setExtraError(err instanceof Error ? err.message : String(err)))
          .finally(() => setLoadingExtra(false));
      }
    },
    [lang, ownedIds]
  );

  useEffect(() => {
    if (activeTab !== 'locker') return;
    if (collectionDomain === 'tracks' && !jamTracks && !loadingExtra) {
      loadExtraMode('tracks');
    } else if (collectionDomain === 'cars' && !cars && !loadingExtra) {
      loadExtraMode('cars');
    }
  }, [activeTab, collectionDomain, jamTracks, cars, loadingExtra, loadExtraMode]);

  const loadIsland = useCallback(
    (force = false) => {
      setLoadingIsland(true);
      setIslandError(null);
      fetchIslandAndNews(lang, force)
        .then(setIslandPayload)
        .catch((err) => setIslandError(err instanceof Error ? err.message : String(err)))
        .finally(() => setLoadingIsland(false));
    },
    [lang]
  );

  useEffect(() => {
    if (activeTab === 'island' && !islandPayload && !loadingIsland) {
      loadIsland(false);
    }
  }, [activeTab, islandPayload, loadingIsland, loadIsland]);

  const matchLookup = useMemo(() => {
    const map = new Map<string, ShopLockerMatch>();
    for (const m of shopMatches) {
      map.set(m.shopItem.item.id, m);
    }
    return map;
  }, [shopMatches]);

  const shopById = useMemo(() => {
    const m = new Map<string, ShopItem>();
    for (const s of shop?.items ?? []) m.set(s.item.id, s);
    return m;
  }, [shop]);

  const lockerItemById = useMemo(() => {
    const m = new Map<string, CosmeticItem>();
    for (const c of lockerItems) m.set(c.id, c);
    return m;
  }, [lockerItems]);

  const wishlistBudget = useMemo(() => {
    let totalNeeded = 0;
    const inShopHits: ShopItem[] = [];
    for (const id of wishlistIds) {
      const shopEntry = shopById.get(id);
      if (shopEntry) {
        totalNeeded += shopEntry.finalPrice;
        inShopHits.push(shopEntry);
      } else {
        const item = lockerItemById.get(id);
        totalNeeded += item ? estimateCosmeticVbucks(item) : 1200;
      }
    }
    const wallet = epicDashboard?.vbucksTotal ?? epicAccount?.vbucksBalance ?? 0;
    const deficit = Math.max(0, totalNeeded - wallet);
    const coveragePct =
      totalNeeded > 0 ? Math.max(0, Math.min(100, Math.round((wallet / totalNeeded) * 100))) : 100;
    return { totalNeeded, wallet, deficit, coveragePct, inShopHits };
  }, [
    wishlistIds,
    shopById,
    lockerItemById,
    epicDashboard?.vbucksTotal,
    epicAccount?.vbucksBalance,
  ]);

  const shopSections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of shop?.items ?? []) {
      if (s.sectionName) {
        counts.set(s.sectionName, (counts.get(s.sectionName) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries());
  }, [shop]);

  const effectiveCatalogPool = useMemo(() => {
    if (lockerFilter === 'favorites') {
      return { pool: 'custom' as const, ids: epicDashboard?.favoriteIds ?? [] };
    }
    if (lockerFilter === 'archived') {
      return { pool: 'custom' as const, ids: epicDashboard?.archivedIds ?? [] };
    }
    return { pool: lockerFilter, ids: [] as string[] };
  }, [lockerFilter, epicDashboard?.favoriteIds, epicDashboard?.archivedIds]);

  const lockerQuerySignature = `${lang}|${effectiveCatalogPool.pool}|${effectiveCatalogPool.ids.length}|${deferredQuery.trim()}|${typeFilter}|${rarityFilter}|${chapterFilter}|${onlyWithStyles}|${onlyExclusive}|${onlyVaulted300}|${lockerSort}|${ownedIds.length}|${wishlistIds.length}`;

  const runCatalogFirstPageQuery = useCallback(() => {
    if (activeTab !== 'locker' || collectionDomain !== 'br') return;
    const epoch = ++queryEpochRef.current;
    inflightPagesRef.current.clear();
    setLoadingLockerPage(true);
    setCatalogError(null);

    queryCatalogPage(
      {
        language: lang,
        pool: effectiveCatalogPool.pool,
        customPoolIds: effectiveCatalogPool.ids,
        query: deferredQuery,
        itemType: typeFilter,
        rarity: rarityFilter,
        chapter: chapterFilter,
        onlyStyles: onlyWithStyles,
        onlyExclusive,
        onlyVaulted300,
        sort: lockerSort,
        offset: 0,
        limit: PAGE_CHUNK,
      },
      ownedIds,
      wishlistIds
    )
      .then((res) => {
        if (queryEpochRef.current !== epoch) return;
        setLockerPageMeta(res);
        setLockerPages({ 0: res.items });
      })
      .catch((err) => {
        if (queryEpochRef.current === epoch) {
          setCatalogError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (queryEpochRef.current === epoch) setLoadingLockerPage(false);
      });
  }, [
    activeTab,
    collectionDomain,
    lang,
    effectiveCatalogPool,
    deferredQuery,
    typeFilter,
    rarityFilter,
    chapterFilter,
    onlyWithStyles,
    onlyExclusive,
    onlyVaulted300,
    lockerSort,
    ownedIds,
    wishlistIds,
  ]);

  useEffect(() => {
    runCatalogFirstPageQuery();
  }, [lockerQuerySignature, runCatalogFirstPageQuery]);

  const ensureLockerRange = useCallback(
    (startIndex: number, endIndex: number) => {
      const epoch = queryEpochRef.current;
      const startPage = Math.floor(startIndex / PAGE_CHUNK);
      const endPage = Math.floor(Math.max(0, endIndex - 1) / PAGE_CHUNK);

      for (let p = startPage; p <= endPage; p++) {
        if (lockerPages[p]) continue;
        const flightKey = `${epoch}:${p}`;
        if (inflightPagesRef.current.has(flightKey)) continue;
        inflightPagesRef.current.add(flightKey);

        queryCatalogPage(
          {
            language: lang,
            pool: effectiveCatalogPool.pool,
            customPoolIds: effectiveCatalogPool.ids,
            query: deferredQuery,
            itemType: typeFilter,
            rarity: rarityFilter,
            chapter: chapterFilter,
            onlyStyles: onlyWithStyles,
            onlyExclusive,
            onlyVaulted300,
            sort: lockerSort,
            offset: p * PAGE_CHUNK,
            limit: PAGE_CHUNK,
          },
          ownedIds,
          wishlistIds
        )
          .then((res) => {
            if (queryEpochRef.current !== epoch) return;
            setLockerPages((prev) => ({ ...prev, [p]: res.items }));
          })
          .catch(() => {})
          .finally(() => {
            inflightPagesRef.current.delete(flightKey);
          });
      }
    },
    [
      lockerPages,
      lang,
      effectiveCatalogPool,
      deferredQuery,
      typeFilter,
      rarityFilter,
      chapterFilter,
      onlyWithStyles,
      onlyExclusive,
      onlyVaulted300,
      lockerSort,
      ownedIds,
      wishlistIds,
    ]
  );

  const poolFacets = useMemo(() => {
    if (activeTab === 'locker' && lockerPageMeta) {
      return {
        poolTotal: lockerPageMeta.poolTotal,
        typeCounts: new Map<string, number>(Object.entries(lockerPageMeta.typeCounts)),
        rarityCounts: new Map<string, number>(Object.entries(lockerPageMeta.rarityCounts)),
        sortedChapters: lockerPageMeta.chapters,
      };
    }

    const base =
      activeTab === 'shop'
        ? (shop?.items ?? [])
            .filter((e) => shopSectionFilter === 'all' || e.sectionName === shopSectionFilter)
            .map((e) => e.item)
        : activeTab === 'island' && islandSubTab === 'new_patch'
          ? newCosmetics?.items ?? []
          : [];

    const typeCounts = new Map<string, number>();
    const rarityCounts = new Map<string, number>();
    const chapters = new Set<string>();

    for (const item of base) {
      typeCounts.set(item.itemType, (typeCounts.get(item.itemType) ?? 0) + 1);
      if (typeFilter === 'all' || item.itemType === typeFilter) {
        const rk = normalizeRarityKey(item.rarity);
        rarityCounts.set(rk, (rarityCounts.get(rk) ?? 0) + 1);
      }
      if (item.chapter) chapters.add(item.chapter);
    }

    return {
      poolTotal: base.length,
      typeCounts,
      rarityCounts,
      sortedChapters: Array.from(chapters).sort((a, b) => Number(a) - Number(b)),
    };
  }, [activeTab, islandSubTab, lockerPageMeta, shop, shopSectionFilter, newCosmetics, typeFilter]);

  const matchesCommonFilters = useCallback(
    (item: CosmeticItem, q: string, extraSection?: string): boolean => {
      if (typeFilter !== 'all' && item.itemType !== typeFilter) return false;
      if (rarityFilter !== 'all' && normalizeRarityKey(item.rarity) !== rarityFilter) return false;
      if (chapterFilter !== 'all' && item.chapter !== chapterFilter) return false;
      if (onlyWithStyles && item.variants.length === 0) return false;
      if (onlyExclusive && item.rarityStats.appearances > 0) return false;
      if (
        onlyVaulted300 &&
        (item.rarityStats.appearances === 0 ||
          Math.max(item.rarityStats.daysSinceLastSeen, item.rarityStats.returnGapDays) < 300)
      ) {
        return false;
      }
      if (q) {
        const hit =
          item.name.toLowerCase().includes(q) ||
          (item.setName?.toLowerCase().includes(q) ?? false) ||
          item.rarityDisplay.toLowerCase().includes(q) ||
          (extraSection ? extraSection.toLowerCase().includes(q) : false);
        if (!hit) return false;
      }
      return true;
    },
    [typeFilter, rarityFilter, chapterFilter, onlyWithStyles, onlyExclusive, onlyVaulted300]
  );

  const filteredShopEntries = useMemo<GridCardEntry[]>(() => {
    if (activeTab !== 'shop') return [];
    const items = shop?.items ?? [];
    const q = deferredQuery.trim().toLowerCase();
    const out = items.filter((entry) => {
      if (onlyWishlist && !wishlistSet.has(entry.item.id)) return false;
      if (shopSectionFilter === '__matches__' && !matchLookup.has(entry.item.id)) return false;
      if (shopSectionFilter === '__vault150__' && entry.item.rarityStats.returnGapDays < 150) {
        return false;
      }
      if (
        shopSectionFilter !== 'all' &&
        shopSectionFilter !== '__matches__' &&
        shopSectionFilter !== '__vault150__' &&
        entry.sectionName !== shopSectionFilter
      ) {
        return false;
      }
      return matchesCommonFilters(entry.item, q, entry.sectionName);
    });

    out.sort((a, b) => {
      if (shopSort === 'match' || shopSectionFilter === '__matches__') {
        const ma = matchLookup.get(a.item.id)?.match.score ?? -1;
        const mb = matchLookup.get(b.item.id)?.match.score ?? -1;
        if (mb !== ma) return mb - ma;
      } else if (shopSort === 'rarity') {
        const ra = getRaritySortRank(a.item.rarity);
        const rb = getRaritySortRank(b.item.rarity);
        if (rb !== ra) return rb - ra;
      } else if (shopSort === 'price_asc') {
        return a.finalPrice - b.finalPrice;
      } else if (shopSort === 'price_desc') {
        return b.finalPrice - a.finalPrice;
      } else if (shopSort === 'section') {
        const cmp = a.sectionName.localeCompare(b.sectionName);
        if (cmp !== 0) return cmp;
      }
      return b.item.rarityStats.returnGapDays - a.item.rarityStats.returnGapDays;
    });

    return out.map((entry) => ({
      item: entry.item,
      shopEntry: entry,
      match: matchLookup.get(entry.item.id),
    }));
  }, [
    activeTab,
    shop,
    deferredQuery,
    onlyWishlist,
    wishlistSet,
    shopSectionFilter,
    matchesCommonFilters,
    shopSort,
    matchLookup,
  ]);

  const filteredNewEntries = useMemo<GridCardEntry[]>(() => {
    const items = newCosmetics?.items ?? [];
    const q = deferredQuery.trim().toLowerCase();
    return items
      .filter((item) => matchesCommonFilters(item, q))
      .map((item) => ({ item, shopEntry: shopById.get(item.id) }));
  }, [newCosmetics, deferredQuery, matchesCommonFilters, shopById]);

  const getShopEntryAt = useCallback(
    (idx: number) => filteredShopEntries[idx],
    [filteredShopEntries]
  );
  const getNewEntryAt = useCallback((idx: number) => filteredNewEntries[idx], [filteredNewEntries]);
  const getLockerEntryAt = useCallback(
    (idx: number): GridCardEntry | undefined => {
      const p = Math.floor(idx / PAGE_CHUNK);
      const offset = idx % PAGE_CHUNK;
      const item = lockerPages[p]?.[offset];
      if (!item) return undefined;
      return { item, shopEntry: shopById.get(item.id) };
    },
    [lockerPages, shopById]
  );

  const showCosmeticFilterBar =
    activeTab === 'shop' ||
    (activeTab === 'locker' && collectionDomain === 'br') ||
    (activeTab === 'island' && islandSubTab === 'new_patch');

  const activeResultCount =
    activeTab === 'shop'
      ? filteredShopEntries.length
      : activeTab === 'island'
        ? filteredNewEntries.length
        : lockerPageMeta?.total ?? 0;

  const filteredTracks = useMemo(() => {
    const list = jamTracks ?? [];
    const q = deferredQuery.trim().toLowerCase();
    return list.filter((tr) => {
      if (lockerFilter === 'owned' && !tr.isOwned) return false;
      if (q) {
        return tr.title.toLowerCase().includes(q) || tr.artist.toLowerCase().includes(q);
      }
      return true;
    });
  }, [jamTracks, deferredQuery, lockerFilter]);

  const filteredCars = useMemo(() => {
    const list = cars ?? [];
    const q = deferredQuery.trim().toLowerCase();
    return list.filter((c) => {
      if (lockerFilter === 'owned' && !c.isOwned) return false;
      if (q) return c.name.toLowerCase().includes(q);
      return true;
    });
  }, [cars, deferredQuery, lockerFilter]);

  return (
    <div className="h-full w-full flex flex-col stitch-backdrop border border-[#283040] overflow-hidden">
      {/* DRIPKIT LOBBY TOP BAR */}
      <header
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          startWindowDragging();
        }}
        className="flex items-center justify-between gap-2 px-3.5 h-[52px] bg-[#10131A] border-b border-[#283040] cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-3 h-full min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="/dripkit-icon.png"
              alt="DripKit"
              className="w-8 h-8 object-contain drop-shadow-[0_2px_10px_rgba(0,229,255,0.28)]"
            />
            <div>
              <div className="font-display text-xs font-bold tracking-widest text-white leading-none">
                DRIPKIT
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                <span>{ru ? 'ШОП:' : 'SHOP:'}</span>
                <ShopCountdownTimer lang={lang} />
              </div>
            </div>
          </div>

          {/* 6 Fortnite Lobby Navigation Tabs */}
          <nav className="flex items-center h-full gap-0.5 min-w-0 overflow-x-auto">
            {(
              [
                ['combo', ru ? 'ШКАФЧИК' : 'LOCKER', null],
                ['shop', ru ? 'МАГАЗИН' : 'SHOP', shop?.items.length ?? null],
                [
                  'career',
                  ru ? 'ПРОФИЛЬ' : 'CAREER',
                  epicDashboard?.seasonLevel ? `LVL ${epicDashboard.seasonLevel}` : null,
                ],
                [
                  'wallet',
                  ru ? 'КОШЕЛЁК' : 'WALLET',
                  epicDashboard ? `${epicDashboard.refundCredits}/3` : null,
                ],
                ['locker', ru ? 'КАТАЛОГ' : 'CATALOG', ownedSet.size > 0 ? String(ownedSet.size) : null],
                ['island', ru ? 'КАРТА' : 'MAP', null],
              ] as const
            ).map(([tabId, label, badge]) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => {
                    playUiSound('tab', soundEnabled);
                    onChangeTab(tabId);
                  }}
                  className={`relative h-full px-2.5 xl:px-3 flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                    active ? 'text-white bg-[#161B24]/85' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{label}</span>
                  {badge !== null && (
                    <span
                      className={`px-1.5 py-0.2 rounded text-[9px] font-mono tabular-nums ${
                        active
                          ? 'bg-[#FF7B1C] text-[#0B0D11] font-bold'
                          : 'bg-[#161B24] text-slate-400 border border-[#283040]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                  {active && (
                    <m.span
                      layoutId="hub-active-tab"
                      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                      className="absolute bottom-0 inset-x-0 h-[3px] bg-gradient-to-r from-[#FF7B1C] to-[#00E5FF] shadow-[0_0_10px_rgba(0,229,255,0.6)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Wallet + Account + Support + Window Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              playUiSound('tab', soundEnabled);
              onOpenCommandPalette();
            }}
            title={ru ? 'Быстрый поиск по приложению (Ctrl+K)' : 'Quick Command Palette (Ctrl+K)'}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/60 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#00E5FF]" />
            <kbd className="hidden xl:inline font-mono text-[10px] text-slate-400">Ctrl+K</kbd>
          </button>

          <button
            type="button"
            onClick={() => void openExternalUrl(DONATION_ALERTS_URL)}
            title={
              ru
                ? 'Поддержать разработку DripKit на DonationAlerts'
                : 'Support DripKit on DonationAlerts'
            }
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#1A1410] border border-[#FF7B1C]/45 hover:border-[#FF7B1C] text-[#FF9E58] hover:text-white font-display text-[10px] font-bold uppercase transition cursor-pointer"
          >
            <HeartHandshake className="w-3.5 h-3.5 text-[#FF7B1C]" />
            <span className="hidden 2xl:inline">{ru ? 'ПОДДЕРЖАТЬ' : 'SUPPORT'}</span>
          </button>

          {epicAccount ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeTab('wallet')}
                title={ru ? 'Открыть кошелёк и билеты возврата' : 'Open Wallet & Refunds'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/60 cursor-pointer"
              >
                <VbuckIcon className="w-4 h-4" />
                <span className="font-mono text-xs font-bold text-[#F0F3F8] tabular-nums">
                  {(epicDashboard?.vbucksTotal ?? epicAccount.vbucksBalance).toLocaleString()}
                </span>
              </button>

              <div className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg bg-[#161B24] border border-[#00E676]/45 text-xs">
                <UserCheck className="w-3.5 h-3.5 text-[#00E676] shrink-0" />
                <span
                  onClick={() => onChangeTab('career')}
                  className="font-display font-bold text-white max-w-[115px] truncate cursor-pointer hover:text-[#00E5FF]"
                >
                  {epicAccount.displayName}
                </span>
                <button
                  type="button"
                  onClick={onResyncEpic}
                  disabled={syncingEpic}
                  title={ru ? 'Синхронизировать профиль' : 'Re-sync Fortnite profile'}
                  className="p-1 rounded hover:bg-white/10 text-[#00E5FF] cursor-pointer ml-0.5"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingEpic ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onLogoutEpic}
                  title={ru ? 'Выйти из аккаунта' : 'Sign out'}
                  className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={syncingEpic}
              onClick={onOpenEpicLogin}
              className="btn-shimmer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF7B1C] hover:bg-[#FF8B38] text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
            >
              {syncingEpic ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {ru ? 'ВХОД...' : 'SYNCING...'}
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  {ru ? 'ВОЙТИ В EPIC' : 'EPIC LOGIN'}
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onEnterWidgetMode}
            title={
              ru
                ? 'Свернуть в компактный HUD-оверлей (Ctrl+Shift+M)'
                : 'Switch to Compact HUD Overlay (Ctrl+Shift+M)'
            }
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#161B24] border border-[#00E5FF]/45 hover:border-[#00E5FF] text-[#00E5FF] hover:text-white font-display text-[10px] font-bold uppercase transition cursor-pointer"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{ru ? 'ОВЕРЛЕЙ' : 'OVERLAY'}</span>
          </button>

          {platformInfo.desktopWidgetAvailable && (
            <button
              type="button"
              onClick={onToggleNativeDesktopWidget}
              title={ru ? 'Фоновый Wayland-виджет на обоях' : 'Wayland Wallpaper Widget'}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg font-display text-[10px] font-bold uppercase border cursor-pointer ${
                nativeWidgetRunning
                  ? 'bg-[#09291B] border-[#00E676]/60 text-[#5CFFAC]'
                  : 'bg-[#161B24] border-[#283040] text-slate-300 hover:border-[#00E5FF]/50'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              {nativeWidgetRunning ? 'WLP ON' : 'WLP'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161B24] cursor-pointer"
            title="Sound FX"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#00E5FF]" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="px-2 py-1 rounded-lg font-display text-[11px] font-bold uppercase bg-[#161B24] border border-[#283040] text-slate-200 cursor-pointer"
          >
            {lang}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            title={t(lang, 'refresh')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161B24] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loadingShop ? 'animate-spin text-[#00E5FF]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title={t(lang, 'settings')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161B24] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onHideToTray}
            title={t(lang, 'hideToTray')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161B24] cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseWindow}
            title={
              closeToTray
                ? ru
                  ? 'Закрыть в системный трей'
                  : 'Close to system tray'
                : ru
                  ? 'Выйти из DripKit'
                  : 'Quit DripKit'
            }
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-200 hover:bg-rose-500/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-h-0 flex flex-col p-3.5 overflow-hidden">
        {/* Collection Domain Switcher */}
        {activeTab === 'locker' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 shrink-0">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#10131A] border border-[#283040]">
              {(
                [
                  ['br', ru ? 'КОРОЛЕВСКАЯ БИТВА' : 'BATTLE ROYALE', Sparkles],
                  ['tracks', ru ? 'ДЖЕМ-ТРЕКИ (FESTIVAL)' : 'JAM TRACKS', Music],
                  ['cars', ru ? 'МАШИНЫ (RACING)' : 'VEHICLES', Car],
                ] as const
              ).map(([domId, lbl, Icon]) => (
                <button
                  key={domId}
                  type="button"
                  onClick={() => setCollectionDomain(domId)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-display text-[11px] font-bold uppercase cursor-pointer ${
                    collectionDomain === domId
                      ? 'bg-[#FF7B1C] text-[#0B0D11]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#10131A] border border-[#283040]">
              {(
                [
                  ['owned', ru ? `МОИ (${ownedSet.size})` : `OWNED (${ownedSet.size})`],
                  ...(epicDashboard &&
                  epicDashboard.favoriteIds.length > 0 &&
                  collectionDomain === 'br'
                    ? [
                        [
                          'favorites',
                          ru
                            ? `ИЗБРАННОЕ (${epicDashboard.favoriteIds.length})`
                            : `FAVORITES (${epicDashboard.favoriteIds.length})`,
                        ] as const,
                      ]
                    : []),
                  ...(epicDashboard &&
                  epicDashboard.archivedIds.length > 0 &&
                  collectionDomain === 'br'
                    ? [
                        [
                          'archived',
                          ru
                            ? `АРХИВ (${epicDashboard.archivedIds.length})`
                            : `ARCHIVED (${epicDashboard.archivedIds.length})`,
                        ] as const,
                      ]
                    : []),
                  ...(collectionDomain === 'br'
                    ? [
                        [
                          'wishlist',
                          ru ? `ВИШЛИСТ (${wishlistSet.size})` : `WISHLIST (${wishlistSet.size})`,
                        ] as const,
                      ]
                    : []),
                  ['all', ru ? 'ВСЕ В ИГРЕ' : 'ALL IN GAME'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setLockerFilter(v as typeof lockerFilter)}
                  className={`px-2.5 py-1 rounded-md font-display text-[11px] font-bold uppercase cursor-pointer ${
                    lockerFilter === v
                      ? 'bg-[#161B24] text-[#00E676] border border-[#00E676]/50'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Island Tab Switcher */}
        {activeTab === 'island' && (
          <div className="flex items-center justify-between gap-2 pb-2.5 shrink-0">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#10131A] border border-[#283040]">
              <button
                type="button"
                onClick={() => setIslandSubTab('map_news')}
                className={`px-3 py-1.5 rounded-md font-display text-[11px] font-bold uppercase cursor-pointer ${
                  islandSubTab === 'map_news'
                    ? 'bg-[#00E5FF] text-[#0B0D11]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {ru ? 'КАРТА И НОВОСТИ ЛОББИ' : 'ISLAND MAP & NEWS'}
              </button>
              <button
                type="button"
                onClick={() => setIslandSubTab('new_patch')}
                className={`px-3 py-1.5 rounded-md font-display text-[11px] font-bold uppercase cursor-pointer ${
                  islandSubTab === 'new_patch'
                    ? 'bg-[#FF7B1C] text-[#0B0D11]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {ru ? 'НОВИНКИ ТЕКУЩЕГО ПАТЧА' : 'NEW IN PATCH'} ({newCosmetics?.items.length ?? 0})
              </button>
            </div>
            {newCosmetics?.build && (
              <span className="text-[11px] font-mono text-[#00E5FF]">{newCosmetics.build}</span>
            )}
          </div>
        )}

        {/* SHARED COSMETIC FILTER BAR */}
        {showCosmeticFilterBar && (
          <div className="flex flex-col gap-2 pb-2.5 shrink-0">
            {activeTab === 'shop' && shopSections.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setShopSectionFilter('all')}
                  className={`px-3 py-1 rounded-lg font-display text-[11px] font-bold uppercase border shrink-0 cursor-pointer ${
                    shopSectionFilter === 'all'
                      ? 'bg-[#FF7B1C] border-[#FF7B1C] text-[#0B0D11]'
                      : 'bg-[#10131A] border-[#283040] text-slate-300 hover:border-[#3B465C]'
                  }`}
                >
                  {ru ? 'ВЕСЬ МАГАЗИН' : 'ALL SECTIONS'} ({shop?.items.length ?? 0})
                </button>

                {shopMatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setShopSectionFilter(
                        shopSectionFilter === '__matches__' ? 'all' : '__matches__'
                      )
                    }
                    className={`px-3 py-1 rounded-lg font-display text-[11px] font-bold uppercase border shrink-0 cursor-pointer ${
                      shopSectionFilter === '__matches__'
                        ? 'bg-[#00E676] border-[#00E676] text-[#0B0D11]'
                        : 'bg-[#092418] border-[#00E676]/50 text-[#5CFFAC]'
                    }`}
                  >
                    {ru ? 'ПОД МОИ СКИНЫ' : 'FOR MY LOCKER'} ({shopMatches.length})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setShopSectionFilter(
                      shopSectionFilter === '__vault150__' ? 'all' : '__vault150__'
                    )
                  }
                  className={`px-3 py-1 rounded-lg font-display text-[11px] font-bold uppercase border shrink-0 cursor-pointer ${
                    shopSectionFilter === '__vault150__'
                      ? 'bg-[#FF6E00] border-[#FF6E00] text-[#0B0D11]'
                      : 'bg-[#2A1508] border-[#FF6E00]/50 text-[#FF9E58]'
                  }`}
                >
                  {ru ? 'РЕДКИЕ 150Д+' : 'VAULTED 150D+'}
                </button>

                {shopSections.map(([secName, cnt]) => {
                  const active = shopSectionFilter === secName;
                  return (
                    <button
                      key={secName}
                      type="button"
                      onClick={() => setShopSectionFilter(active ? 'all' : secName)}
                      className={`px-2.5 py-1 rounded-lg font-display text-[11px] font-bold uppercase border shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#00E5FF] border-[#00E5FF] text-[#0B0D11]'
                          : 'bg-[#10131A] border-[#283040] text-slate-300 hover:border-[#3B465C]'
                      }`}
                    >
                      {secName} <span className="font-mono opacity-75">{cnt}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative min-w-[200px] max-w-xs flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    ru ? 'Поиск предмета, сета или серии...' : 'Search item, set, or series...'
                  }
                  className="w-full pl-9 pr-8 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {ITEM_TYPE_DEFS.filter(
                  (def) => def.always || (poolFacets.typeCounts.get(def.id) ?? 0) > 0
                ).map((def) => {
                  const cnt =
                    def.id === 'all'
                      ? poolFacets.poolTotal
                      : poolFacets.typeCounts.get(def.id) ?? 0;
                  const active = typeFilter === def.id;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => setTypeFilter(def.id)}
                      className={`px-2.5 py-1.5 rounded-lg font-display text-[11px] font-bold uppercase border transition-colors cursor-pointer flex items-center gap-1 ${
                        active
                          ? 'bg-[#182234] border-[#00E5FF] text-[#00E5FF]'
                          : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>{ru ? def.ru : def.en}</span>
                      {cnt > 0 && (
                        <span className="text-[10px] font-mono opacity-75 tabular-nums">{cnt}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'shop' && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={shopSort}
                    onChange={(e) => setShopSort(e.target.value as typeof shopSort)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-slate-200 focus:outline-none focus:border-[#00E5FF]"
                  >
                    <option value="rarest">{t(lang, 'sortRarest')}</option>
                    <option value="match">{t(lang, 'sortLockerMatch')}</option>
                    <option value="rarity">{ru ? 'По редкости' : 'By Rarity'}</option>
                    <option value="price_asc">{t(lang, 'sortPriceAsc')}</option>
                    <option value="price_desc">{t(lang, 'sortPriceDesc')}</option>
                    <option value="section">{t(lang, 'sortSection')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setOnlyWishlist((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-display text-[11px] font-bold uppercase border cursor-pointer ${
                      onlyWishlist
                        ? 'bg-[#361227] border-[#EC4899] text-pink-200'
                        : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-pink-200'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${onlyWishlist ? 'fill-[#EC4899]' : ''}`} />
                    {ru ? 'ВИШЛИСТ' : 'WISHLIST'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playUiSound('tab', soundEnabled);
                      setShopHistoryOpen(true);
                    }}
                    title={
                      ru
                        ? 'Архив прошлых ротаций магазина (облако + локально)'
                        : 'Shop Rotation History Archive'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#10131A] hover:bg-[#161B24] border border-[#00E5FF]/45 font-display text-[11px] font-bold uppercase text-[#00E5FF] cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    {ru ? 'АРХИВ' : 'HISTORY'}
                  </button>
                </div>
              )}

              {activeTab === 'locker' && (
                <select
                  value={lockerSort}
                  onChange={(e) => setLockerSort(e.target.value as typeof lockerSort)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-slate-200 focus:outline-none focus:border-[#00E5FF]"
                >
                  <option value="rarity">{ru ? 'По редкости и сериям' : 'By Rarity & Series'}</option>
                  <option value="vault_days">
                    {ru ? 'Редкие (дни без шопа)' : 'Days Unseen in Shop'}
                  </option>
                  <option value="newest">{ru ? 'Сначала новые' : 'Newest Added'}</option>
                  <option value="oldest_og">
                    {ru ? 'Сначала OG (Глава 1 →)' : 'Oldest (Chapter 1 →)'}
                  </option>
                  <option value="styles">{ru ? 'Больше стилей' : 'Most Edit Styles'}</option>
                  <option value="name">{ru ? 'По алфавиту (А–Я)' : 'Alphabetical (A–Z)'}</option>
                </select>
              )}
            </div>

            {/* Rarity & Series Chips + Chapter + Special Toggles */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setRarityFilter('all')}
                  className={`px-2.5 py-1 rounded-lg font-display text-[11px] font-bold uppercase border shrink-0 cursor-pointer ${
                    rarityFilter === 'all'
                      ? 'bg-[#161B24] border-[#00E5FF] text-white'
                      : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ru ? 'ВСЕ РЕДКОСТИ' : 'ALL RARITIES'}
                </button>

                {RARITY_FILTER_DEFS.filter(
                  (def) => (poolFacets.rarityCounts.get(def.id) ?? 0) > 0 || rarityFilter === def.id
                ).map((def) => {
                  const cnt = poolFacets.rarityCounts.get(def.id) ?? 0;
                  const active = rarityFilter === def.id;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => setRarityFilter(active ? 'all' : def.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#1A2232] text-white'
                          : 'bg-[#10131A] border-[#283040] text-slate-300 hover:border-[#3B465C]'
                      }`}
                      style={active ? { borderColor: def.dot } : undefined}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: def.dot }}
                      />
                      <span>{ru ? def.ru : def.en}</span>
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {cnt}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {poolFacets.sortedChapters.length > 0 && (
                  <select
                    value={chapterFilter}
                    onChange={(e) => setChapterFilter(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-[#10131A] border border-[#283040] text-[11px] text-slate-200 focus:outline-none focus:border-[#00E5FF]"
                  >
                    <option value="all">{ru ? 'Все главы' : 'All Chapters'}</option>
                    {poolFacets.sortedChapters.map((ch) => (
                      <option key={ch} value={ch}>
                        {ru
                          ? `Глава ${ch}${ch === '1' ? ' (OG)' : ''}`
                          : `Chapter ${ch}${ch === '1' ? ' (OG)' : ''}`}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setOnlyWithStyles((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    onlyWithStyles
                      ? 'bg-[#182234] border-[#00E5FF] text-[#00E5FF]'
                      : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  {ru ? 'Стили' : 'Styles'}
                </button>

                {activeTab === 'locker' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyExclusive((v) => !v);
                      if (!onlyExclusive) setOnlyVaulted300(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      onlyExclusive
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-amber-200'
                    }`}
                  >
                    <Crown className="w-3 h-3" />
                    {ru ? 'БП / Эксклюзив' : 'Exclusives'}
                  </button>
                )}

                {activeTab !== 'island' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyVaulted300((v) => !v);
                      if (!onlyVaulted300) setOnlyExclusive(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      onlyVaulted300
                        ? 'bg-[#2A1508] border-[#FF7B1C] text-[#FF9E58]'
                        : 'bg-[#10131A] border-[#283040] text-slate-400 hover:text-[#FF9E58]'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    300{ru ? 'д+' : 'd+'}
                  </button>
                )}

                <span className="text-[11px] font-mono text-slate-400 tabular-nums px-1">
                  {activeResultCount}
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {ru ? 'Сброс' : 'Reset'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* WISHLIST V-BUCKS BUDGET PLANNER BAR */}
        {wishlistIds.length > 0 &&
          ((activeTab === 'shop' && (onlyWishlist || wishlistBudget.inShopHits.length > 0)) ||
            (activeTab === 'locker' && collectionDomain === 'br' && lockerFilter === 'wishlist')) && (
            <div className="shrink-0 mb-2.5 rounded-xl bg-[#161B24] border border-[#EC4899]/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 animate-stagger-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <Heart className="w-4 h-4 text-[#EC4899] fill-[#EC4899] shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-xs font-bold uppercase text-white">
                      {ru ? 'БЮДЖЕТ ВИШЛИСТА' : 'WISHLIST BUDGET PLANNER'} ({wishlistIds.length})
                    </span>
                    {wishlistBudget.inShopHits.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#09291B] border border-[#00E676]/60 text-[10px] font-display font-bold uppercase text-[#5CFFAC]">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-radar-ping absolute inline-flex h-full w-full rounded-full bg-[#00E676] opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00E676]" />
                        </span>
                        {ru
                          ? `СЕГОДНЯ В МАГАЗИНЕ: ${wishlistBudget.inShopHits.length}`
                          : `IN SHOP TODAY: ${wishlistBudget.inShopHits.length}`}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                    {ru ? 'Кошелёк:' : 'Wallet:'}{' '}
                    <b className="text-[#00E5FF]">{wishlistBudget.wallet.toLocaleString()} V</b> •{' '}
                    {ru ? 'Цель:' : 'Goal:'}{' '}
                    <b className="text-white">~{wishlistBudget.totalNeeded.toLocaleString()} V</b> •{' '}
                    {wishlistBudget.deficit > 0 ? (
                      <span className="text-[#FF7B1C]">
                        {ru
                          ? `Не хватает ${wishlistBudget.deficit.toLocaleString()} V`
                          : `Need ${wishlistBudget.deficit.toLocaleString()} V more`}
                      </span>
                    ) : (
                      <span className="text-[#00E676]">
                        {ru ? 'Хватает на весь вишлист!' : 'Fully covered!'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 min-w-[180px]">
                <div className="w-36 h-2 rounded-full bg-[#0B0E14] border border-[#283040] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#EC4899] to-[#00E676] animate-bar-grow"
                    style={{ width: `${wishlistBudget.coveragePct}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-bold text-[#00E5FF] tabular-nums">
                  {wishlistBudget.coveragePct}%
                </span>
              </div>
            </div>
          )}

        {/* 1. LOCKER & COMBO STUDIO */}
        {activeTab === 'combo' && (
          <ComboStudioTab
            lang={lang}
            soundEnabled={soundEnabled}
            epicAccount={epicAccount}
            lockerItems={lockerItems}
            shopItems={shop?.items ?? []}
            ownedSet={ownedSet}
            palettes={palettes}
            savedCombos={savedCombos}
            initialEquipItem={comboInitialEquipItem}
            activeLobbyLoadout={epicDashboard?.activeLoadout}
            gamePresets={epicDashboard?.gamePresets}
            unlockedVariants={epicDashboard?.unlockedVariants}
            loadingLocker={loadingLocker}
            onOpenEpicLogin={onOpenEpicLogin}
            onEquipInFortnite={onEquipInFortnite}
            onNotifyToast={onNotifyToast}
            onRequestPalettes={onRequestPalettes}
            onSaveCombo={onSaveCombo}
            onImportCombos={onImportCombos}
            onUpdateCombo={onUpdateCombo}
            onDeleteCombo={onDeleteCombo}
            onSelectItem={onSelectItem}
          />
        )}

        {/* 2. ITEM SHOP */}
        {activeTab === 'shop' &&
          (loadingShop && !shop ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              {t(lang, 'loadingShop')}
            </div>
          ) : !shop && shopError ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertCircle className="w-8 h-8 text-rose-400" />
              <div className="max-w-md space-y-1">
                <div className="font-display text-sm font-bold uppercase text-white">
                  {ru ? 'Не удалось загрузить магазин Fortnite' : 'Failed to load Fortnite Item Shop'}
                </div>
                <div className="text-xs text-slate-400">{shopError}</div>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00E5FF] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t(lang, 'errorRetry')}
              </button>
            </div>
          ) : filteredShopEntries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
              <span>
                {ru
                  ? 'По выбранным фильтрам в магазине ничего не найдено'
                  : 'No shop items match active filters'}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-1.5 rounded-lg bg-[#161B24] border border-[#283040] text-slate-200 hover:border-[#00E5FF]/55 cursor-pointer"
                >
                  {ru ? 'Сбросить фильтры' : 'Reset filters'}
                </button>
              )}
            </div>
          ) : (
            <VirtualCosmeticGrid
              totalCount={filteredShopEntries.length}
              getEntryAt={getShopEntryAt}
              resetKey={`shop|${shopSectionFilter}|${shopSort}|${onlyWishlist}|${typeFilter}|${rarityFilter}|${chapterFilter}|${onlyWithStyles}|${onlyVaulted300}|${deferredQuery}`}
              lang={lang}
              inShopToday
              ownedSet={ownedSet}
              wishlistSet={wishlistSet}
              palettes={palettes}
              onSelectItem={onSelectItem}
              onToggleOwned={onToggleOwned}
              onToggleWishlist={onToggleWishlist}
            />
          ))}

        {/* 3. CAREER & RANKED */}
        {activeTab === 'career' && (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              </div>
            }
          >
            <CareerRankedTab
              lang={lang}
              dashboard={epicDashboard}
              loading={loadingDashboard}
              lockerItems={lockerItems}
              sessionBaseline={sessionBaseline}
              onResetSessionBaseline={onResetSessionBaseline}
              onNotifyToast={onNotifyToast}
              initialDuelFriend={pendingDuelFriend}
              onConsumedDuelFriend={onConsumedDuelFriend}
              onRefreshDashboard={onRefreshDashboard}
              onOpenEpicLogin={onOpenEpicLogin}
              onEquipActiveLobbyToStudio={() => onChangeTab('combo')}
            />
          </Suspense>
        )}

        {/* 4. WALLET, REFUNDS & STW */}
        {activeTab === 'wallet' && (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              </div>
            }
          >
            <WalletRefundsTab
              lang={lang}
              dashboard={epicDashboard}
              loading={loadingDashboard}
              onRefreshDashboard={onRefreshDashboard}
              onOpenEpicLogin={onOpenEpicLogin}
            />
          </Suspense>
        )}

        {/* 5. COLLECTION (BR + JAM TRACKS + CARS) */}
        {activeTab === 'locker' && collectionDomain === 'br' && (
          <div className="flex-1 flex flex-col min-h-0">
            {loadingLockerPage && !lockerPageMeta ? (
              <div className="h-48 flex flex-col items-center justify-center gap-2 text-slate-400 text-sm">
                <Loader2 className="w-6 h-6 animate-spin text-[#00E5FF]" />
                {t(lang, 'loadingCatalog')}
              </div>
            ) : catalogError && !lockerPageMeta ? (
              <div className="h-52 flex flex-col items-center justify-center gap-2.5 text-center p-4">
                <AlertCircle className="w-6 h-6 text-rose-400" />
                <span className="text-xs text-rose-200 max-w-md">{catalogError}</span>
                <button
                  type="button"
                  onClick={runCatalogFirstPageQuery}
                  className="px-3 py-1.5 rounded-lg bg-[#00E5FF] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
                >
                  {t(lang, 'errorRetry')}
                </button>
              </div>
            ) : (lockerPageMeta?.total ?? 0) === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                <span>
                  {ru ? 'По выбранным фильтрам ничего не найдено' : 'No items match active filters'}
                </span>
              </div>
            ) : (
              <VirtualCosmeticGrid
                totalCount={lockerPageMeta?.total ?? 0}
                getEntryAt={getLockerEntryAt}
                onEnsureRange={ensureLockerRange}
                resetKey={lockerQuerySignature}
                lang={lang}
                ownedSet={ownedSet}
                wishlistSet={wishlistSet}
                palettes={palettes}
                onSelectItem={onSelectItem}
                onToggleOwned={onToggleOwned}
                onToggleWishlist={onToggleWishlist}
              />
            )}
          </div>
        )}

        {activeTab === 'locker' && collectionDomain === 'tracks' && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            <div className="relative max-w-xs">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={ru ? 'Поиск трека или артиста...' : 'Search track or artist...'}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-white"
              />
            </div>

            {loadingExtra ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              </div>
            ) : extraError ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center p-4">
                <AlertCircle className="w-6 h-6 text-rose-400" />
                <span className="text-xs text-rose-200 max-w-md">{extraError}</span>
                <button
                  type="button"
                  onClick={() => loadExtraMode('tracks')}
                  className="px-3 py-1.5 rounded-lg bg-[#00E5FF] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
                >
                  {t(lang, 'errorRetry')}
                </button>
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="flex-1 flex items-center justify-center">
                    <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
                  </div>
                }
              >
                <ExtraModesGrid
                  mode="tracks"
                  items={filteredTracks}
                  lang={lang}
                  resetKey={`tracks|${lockerFilter}|${deferredQuery}`}
                />
              </Suspense>
            )}
          </div>
        )}

        {activeTab === 'locker' && collectionDomain === 'cars' && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            <div className="relative max-w-xs">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={ru ? 'Поиск кузова или колёс...' : 'Search vehicle...'}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-white"
              />
            </div>

            {loadingExtra ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              </div>
            ) : extraError ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center p-4">
                <AlertCircle className="w-6 h-6 text-rose-400" />
                <span className="text-xs text-rose-200 max-w-md">{extraError}</span>
                <button
                  type="button"
                  onClick={() => loadExtraMode('cars')}
                  className="px-3 py-1.5 rounded-lg bg-[#00E5FF] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
                >
                  {t(lang, 'errorRetry')}
                </button>
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="flex-1 flex items-center justify-center">
                    <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
                  </div>
                }
              >
                <ExtraModesGrid
                  mode="cars"
                  items={filteredCars}
                  lang={lang}
                  resetKey={`cars|${lockerFilter}|${deferredQuery}`}
                />
              </Suspense>
            )}
          </div>
        )}

        {/* 6. ISLAND MAP & NEWS + NEW IN PATCH */}
        {activeTab === 'island' && islandSubTab === 'map_news' && (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              </div>
            }
          >
            <IslandNewsTab
              lang={lang}
              payload={islandPayload}
              loading={loadingIsland}
              error={islandError}
              onRefresh={() => loadIsland(true)}
            />
          </Suspense>
        )}

        {activeTab === 'island' && islandSubTab === 'new_patch' && (
          <VirtualCosmeticGrid
            totalCount={filteredNewEntries.length}
            getEntryAt={getNewEntryAt}
            resetKey={`new|${typeFilter}|${rarityFilter}|${chapterFilter}|${onlyWithStyles}|${deferredQuery}`}
            lang={lang}
            isNewPatch
            ownedSet={ownedSet}
            wishlistSet={wishlistSet}
            palettes={palettes}
            onSelectItem={onSelectItem}
            onToggleOwned={onToggleOwned}
            onToggleWishlist={onToggleWishlist}
          />
        )}
      </main>

      {shopHistoryOpen && (
        <Suspense fallback={null}>
          <ShopHistoryModal
            lang={lang}
            ownedSet={ownedSet}
            onClose={() => setShopHistoryOpen(false)}
            onInspectItemId={(id) => onInspectById(id)}
          />
        </Suspense>
      )}
    </div>
  );
});

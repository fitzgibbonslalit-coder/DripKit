import { memo, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Heart,
  Loader2,
  Maximize2,
  Minus,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CosmeticItem,
  EpicAccountSummary,
  EpicFullDashboard,
  Language,
  NewCosmeticsResponse,
  SessionDeltaSummary,
  ShopItem,
  ShopLockerMatch,
  ShopResponse,
} from '../types/fortnite';
import type { HubTab } from './HubView';
import { VbuckIcon } from './VbuckIcon';
import { t } from '../i18n/translations';
import {
  formatShopResetCompact,
  getCosmeticSmallThumb,
  getRarityTheme,
} from '../utils/rarityVisuals';
import { startWindowDragging } from '../utils/tauriBridge';

interface WidgetViewProps {
  lang: Language;
  alwaysOnTop: boolean;
  epicAccount?: EpicAccountSummary | null;
  epicDashboard: EpicFullDashboard | null;
  sessionBaseline: SessionDeltaSummary | null;
  shop: ShopResponse | null;
  newCosmetics: NewCosmeticsResponse | null;
  shopMatches: ShopLockerMatch[];
  ownedSet: Set<string>;
  wishlistSet: Set<string>;
  loadingShop: boolean;
  onExpandHub: (targetTab?: HubTab) => void;
  onToggleAlwaysOnTop: () => void;
  onRefresh: () => void;
  onHideToTray: () => void;
  onOpenEpicLogin: () => void;
  onToggleWishlist: (id: string) => void;
  onOpenItemInStudio: (item: CosmeticItem) => void;
  onInspectItemInHub: (item: CosmeticItem, shopEntry?: ShopItem) => void;
}

type WidgetTab = 'rare' | 'matches' | 'new';

export const WidgetView = memo(function WidgetView({
  lang,
  alwaysOnTop,
  epicAccount,
  epicDashboard,
  sessionBaseline,
  shop,
  newCosmetics,
  shopMatches,
  ownedSet,
  wishlistSet,
  loadingShop,
  onExpandHub,
  onToggleAlwaysOnTop,
  onRefresh,
  onHideToTray,
  onOpenEpicLogin,
  onToggleWishlist,
  onOpenItemInStudio,
  onInspectItemInHub,
}: WidgetViewProps) {
  const [tab, setTab] = useState<WidgetTab>('rare');
  const [query, setQuery] = useState('');
  const [countdown, setCountdown] = useState(() => formatShopResetCompact(lang));

  const ru = lang === 'ru';
  const q = query.trim().toLowerCase();

  useEffect(() => {
    setCountdown(formatShopResetCompact(lang));
    const id = setInterval(() => {
      setCountdown(formatShopResetCompact(lang));
    }, 20_000);
    return () => clearInterval(id);
  }, [lang]);

  const shopById = useMemo(() => {
    const m = new Map<string, ShopItem>();
    for (const s of shop?.items ?? []) m.set(s.item.id, s);
    return m;
  }, [shop]);

  const rareShopItems = useMemo(() => {
    const base = [...(shop?.items ?? [])].sort(
      (a, b) =>
        b.item.rarityStats.returnGapDays - a.item.rarityStats.returnGapDays ||
        b.finalPrice - a.finalPrice
    );
    if (!q) return base.slice(0, 40);
    return base
      .filter(
        (s) =>
          s.item.name.toLowerCase().includes(q) ||
          s.sectionName.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [shop, q]);

  const filteredMatches = useMemo(() => {
    if (!q) return shopMatches.slice(0, 35);
    return shopMatches
      .filter(
        (m) =>
          m.shopItem.item.name.toLowerCase().includes(q) ||
          m.matchedOutfit.name.toLowerCase().includes(q)
      )
      .slice(0, 35);
  }, [shopMatches, q]);

  const filteredNew = useMemo(() => {
    const items = newCosmetics?.items ?? [];
    if (!q) return items.slice(0, 40);
    return items.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 40);
  }, [newCosmetics, q]);

  const wishlistHits = useMemo(
    () => (shop?.items ?? []).filter((s) => wishlistSet.has(s.item.id)),
    [shop, wishlistSet]
  );

  const rare150Count = useMemo(
    () => (shop?.items ?? []).filter((s) => s.item.rarityStats.returnGapDays >= 150).length,
    [shop]
  );

  const sessionDelta = useMemo(() => {
    if (!epicDashboard || !sessionBaseline || sessionBaseline.accountId !== epicDashboard.accountId) {
      return null;
    }
    const overall =
      epicDashboard.brStats.find((s) => s.modeId === 'all') ?? epicDashboard.brStats[0];
    if (!overall) return null;
    return {
      wins: Math.max(0, overall.wins - sessionBaseline.wins),
      kills: Math.max(0, overall.kills - sessionBaseline.kills),
    };
  }, [epicDashboard, sessionBaseline]);

  const topRank = epicDashboard?.rankedTracks[0] ?? null;

  return (
    <div className="h-full w-full flex flex-col bg-[#0B0E14]/96 border border-[#283040] shadow-2xl overflow-hidden select-none">
      {/* DRAGGABLE OVERLAY HEADER */}
      <header
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          void startWindowDragging();
        }}
        className="flex items-center justify-between gap-2 px-3 h-12 bg-[#10131A] border-b border-[#283040] cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/dripkit-icon.png"
            alt="DripKit"
            className="w-7 h-7 object-contain drop-shadow-[0_2px_8px_rgba(0,229,255,0.28)] shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs font-bold tracking-widest text-white">
                DRIPKIT
              </span>
              <span className="px-1.5 py-0.2 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/45 font-mono text-[9px] font-bold text-[#00E5FF]">
                HUD
              </span>
            </div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <span>{ru ? 'Шоп:' : 'Reset:'}</span>
              <span className="font-mono font-bold text-[#00E5FF] tabular-nums">{countdown}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleAlwaysOnTop}
            title={
              alwaysOnTop
                ? ru
                  ? 'Закреплено поверх окон (клик — открепить)'
                  : 'Pinned Always on Top (click to unpin)'
                : ru
                  ? 'Закрепить оверлей поверх всех окон'
                  : 'Pin Overlay Always on Top'
            }
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              alwaysOnTop
                ? 'bg-[#00E5FF]/20 border-[#00E5FF]/60 text-[#00E5FF]'
                : 'bg-[#161B24] border-[#283040] text-slate-400 hover:text-white'
            }`}
          >
            {alwaysOnTop ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            title={t(lang, 'refresh')}
            className="p-1.5 rounded-lg bg-[#161B24] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingShop ? 'animate-spin text-[#00E5FF]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onExpandHub()}
            title={`${t(lang, 'expandHub')} (Ctrl+Shift+M)`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF7B1C] hover:bg-[#FF8F3D] text-[#0B0D11] font-display text-[10px] font-bold uppercase cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            {ru ? 'В ХАБ' : 'HUB'}
          </button>

          <button
            type="button"
            onClick={onHideToTray}
            title={t(lang, 'hideToTray')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161B24] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* PLAYER TELEMETRY BAR */}
      <div className="px-3 pt-2.5 shrink-0">
        {epicAccount ? (
          <div className="rounded-xl bg-[#161B24] border border-[#283040] px-3 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onExpandHub('career')}
              className="min-w-0 text-left cursor-pointer group"
            >
              <div className="font-display text-xs font-bold uppercase text-white group-hover:text-[#00E5FF] truncate">
                {epicAccount.displayName}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 truncate">
                {epicDashboard ? <span>LVL {epicDashboard.seasonLevel}</span> : null}
                {topRank && (
                  <>
                    <span>•</span>
                    <span style={{ color: topRank.divisionColor }} className="font-bold">
                      {ru ? topRank.divisionNameRu : topRank.divisionNameEn}
                    </span>
                  </>
                )}
                {sessionDelta && (sessionDelta.wins > 0 || sessionDelta.kills > 0) && (
                  <>
                    <span>•</span>
                    <span className="text-[#5CFFAC]">
                      +{sessionDelta.wins}W / +{sessionDelta.kills}K
                    </span>
                  </>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onExpandHub('wallet')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B0E14] border border-[#283040] hover:border-[#00E5FF]/55 shrink-0 cursor-pointer"
            >
              <VbuckIcon className="w-3.5 h-3.5" />
              <span className="font-mono text-xs font-bold text-white tabular-nums">
                {(epicDashboard?.vbucksTotal ?? epicAccount.vbucksBalance).toLocaleString()}
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenEpicLogin}
            className="w-full rounded-xl bg-[#161B24] hover:bg-[#1C2330] border border-[#FF7B1C]/45 px-3 py-2 flex items-center justify-between text-xs cursor-pointer"
          >
            <span className="text-slate-300 text-[11px]">
              {ru
                ? 'Подключи Epic Games для V-Bucks и рангов'
                : 'Connect Epic Games for V-Bucks & Ranked'}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF7B1C] text-[#0B0D11] font-display text-[10px] font-bold uppercase shrink-0">
              <UserPlus className="w-3 h-3" />
              {ru ? 'Войти' : 'Login'}
            </span>
          </button>
        )}
      </div>

      {/* 4 COMPACT KPI PILLS */}
      <div className="grid grid-cols-4 gap-1.5 px-3 pt-2 shrink-0">
        {[
          { lbl: t(lang, 'kpiInShop'), val: shop?.items.length ?? 0, col: '#F0F3F8' },
          { lbl: t(lang, 'kpiRare'), val: rare150Count, col: '#FF7B1C' },
          { lbl: t(lang, 'kpiMatches'), val: shopMatches.length, col: '#00E676' },
          { lbl: t(lang, 'kpiNewPatch'), val: newCosmetics?.items.length ?? 0, col: '#00E5FF' },
        ].map((k, idx) => (
          <div
            key={idx}
            className="rounded-lg bg-[#10131A] border border-[#283040] px-2 py-1.5 text-center"
          >
            <div className="font-mono text-xs font-bold tabular-nums" style={{ color: k.col }}>
              {k.val}
            </div>
            <div className="text-[9px] text-slate-400 truncate">{k.lbl}</div>
          </div>
        ))}
      </div>

      {/* WISHLIST HIT ALERT */}
      {wishlistHits.length > 0 && (
        <div className="px-3 pt-2 shrink-0">
          <button
            type="button"
            onClick={() => onInspectItemInHub(wishlistHits[0].item, wishlistHits[0])}
            className="w-full rounded-xl bg-[#09291B] border border-[#00E676]/60 px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-radar-ping absolute inline-flex h-full w-full rounded-full bg-[#00E676] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00E676]" />
              </span>
              <span className="text-[11px] font-semibold text-[#5CFFAC] truncate">
                {ru
                  ? `В шопе из вишлиста: ${wishlistHits.map((w) => w.item.name).join(', ')}`
                  : `Wishlist in shop: ${wishlistHits.map((w) => w.item.name).join(', ')}`}
              </span>
            </div>
            <span className="font-display text-[10px] font-bold uppercase text-white shrink-0">
              →
            </span>
          </button>
        </div>
      )}

      {/* TABS + SEARCH */}
      <div className="px-3 pt-2.5 pb-2 space-y-2 shrink-0 border-b border-[#283040]/70">
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#10131A] border border-[#283040]">
          {(
            [
              ['rare', t(lang, 'tabRareShop')],
              ['matches', t(lang, 'tabForLocker')],
              ['new', t(lang, 'tabNewPatch')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-1.5 px-2 rounded-lg font-display text-[10px] font-bold uppercase truncate transition cursor-pointer ${
                tab === id
                  ? 'bg-[#1A2334] text-[#00E5FF] border border-[#00E5FF]/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'searchPlaceholder')}
            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* SCROLLABLE FEED */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {loadingShop && !shop ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#00E5FF]" />
            <span>{t(lang, 'loadingShop')}</span>
          </div>
        ) : tab === 'rare' ? (
          rareShopItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {ru ? 'Предметы не найдены' : 'No matching shop items'}
            </div>
          ) : (
            rareShopItems.map((entry) => {
              const th = getRarityTheme(entry.item.rarity);
              const isWish = wishlistSet.has(entry.item.id);
              const isOwned = ownedSet.has(entry.item.id);
              const gap = entry.item.rarityStats.returnGapDays;
              return (
                <div
                  key={entry.item.id}
                  className="rounded-xl bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/55 p-2 flex items-center justify-between gap-2.5 transition"
                >
                  <button
                    type="button"
                    onClick={() => onInspectItemInHub(entry.item, entry)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div
                      className={`w-11 h-11 rounded-lg border border-[#283040] bg-gradient-to-b ${th.gradient} bg-[#0B0E14] shrink-0 overflow-hidden flex items-center justify-center`}
                    >
                      <img
                        src={getCosmeticSmallThumb(entry.item)}
                        alt={entry.item.name}
                        decoding="async"
                        className="w-full h-full object-contain p-0.5"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-xs font-bold uppercase text-white truncate">
                          {entry.item.name}
                        </span>
                        {isOwned && (
                          <span className="px-1 py-0.2 rounded bg-[#00E676]/20 text-[#5CFFAC] font-mono text-[9px] font-bold shrink-0">
                            ✓
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono mt-0.5">
                        <span className="inline-flex items-center gap-0.5 text-[#00E5FF] font-bold">
                          <VbuckIcon className="w-3 h-3" />
                          {entry.finalPrice.toLocaleString()}
                        </span>
                        {gap >= 100 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#2A1508] border border-[#FF7B1C]/45 text-[#FF9E58] font-bold">
                            <Flame className="w-2.5 h-2.5" />
                            {gap}
                            {ru ? 'д' : 'd'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenItemInStudio(entry.item)}
                      title={t(lang, 'testInCombo')}
                      className="p-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-slate-300 hover:text-[#00E5FF] cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(entry.item.id)}
                      title={t(lang, 'addToWishlist')}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        isWish
                          ? 'bg-[#361227] border-[#EC4899]/60 text-pink-300'
                          : 'bg-[#0B0E14] border-[#283040] text-slate-400 hover:text-pink-300'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isWish ? 'fill-[#EC4899]' : ''}`} />
                    </button>
                  </div>
                </div>
              );
            })
          )
        ) : tab === 'matches' ? (
          filteredMatches.length === 0 ? (
            <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 text-center space-y-2">
              <Sparkles className="w-5 h-5 text-[#00E5FF] mx-auto" />
              <div className="font-display text-xs font-bold uppercase text-white">
                {t(lang, 'emptyLockerWidgetTitle')}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {t(lang, 'emptyLockerWidgetDesc')}
              </p>
              <button
                type="button"
                onClick={() => onExpandHub('locker')}
                className="px-3.5 py-1.5 rounded-lg bg-[#00E5FF] text-[#0B0D11] font-display text-[11px] font-bold uppercase cursor-pointer"
              >
                {t(lang, 'openLockerBtn')}
              </button>
            </div>
          ) : (
            filteredMatches.map((m) => {
              const th = getRarityTheme(m.shopItem.item.rarity);
              return (
                <button
                  key={`${m.shopItem.item.id}-${m.matchedOutfit.id}`}
                  type="button"
                  onClick={() => onOpenItemInStudio(m.shopItem.item)}
                  className="w-full rounded-xl bg-[#161B24] border border-[#283040] hover:border-[#00E676]/60 p-2.5 flex items-center justify-between gap-2.5 text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-lg border border-[#283040] bg-gradient-to-b ${th.gradient} bg-[#0B0E14] shrink-0 overflow-hidden flex items-center justify-center`}
                    >
                      <img
                        src={getCosmeticSmallThumb(m.shopItem.item)}
                        alt={m.shopItem.item.name}
                        decoding="async"
                        className="w-full h-full object-contain p-0.5"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold uppercase text-white truncate">
                        {m.shopItem.item.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {t(lang, 'matchesSkin')} <b className="text-slate-200">{m.matchedOutfit.name}</b>
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] font-mono text-[#00E5FF] font-bold">
                        <VbuckIcon className="w-3 h-3" />
                        {m.shopItem.finalPrice.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-9 h-9 rounded-lg bg-[#0B0E14] border border-[#283040] overflow-hidden">
                      <img
                        src={getCosmeticSmallThumb(m.matchedOutfit)}
                        alt={m.matchedOutfit.name}
                        decoding="async"
                        className="w-full h-full object-contain p-0.5"
                      />
                    </div>
                    <span className="px-1.5 py-1 rounded-md bg-[#09291B] border border-[#00E676]/55 font-mono text-[10px] font-bold text-[#5CFFAC]">
                      {m.match.score}%
                    </span>
                  </div>
                </button>
              );
            })
          )
        ) : filteredNew.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            {ru ? 'Новинки загружаются...' : 'No new patch items'}
          </div>
        ) : (
          filteredNew.map((item) => {
            const th = getRarityTheme(item.rarity);
            const se = shopById.get(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onInspectItemInHub(item, se)}
                className="w-full rounded-xl bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/55 p-2 flex items-center justify-between gap-2.5 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-lg border border-[#283040] bg-gradient-to-b ${th.gradient} bg-[#0B0E14] shrink-0 overflow-hidden flex items-center justify-center`}
                  >
                    <img
                      src={getCosmeticSmallThumb(item)}
                      alt={item.name}
                      decoding="async"
                      className="w-full h-full object-contain p-0.5"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-xs font-bold uppercase text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      <span className={th.text}>{item.rarityDisplay}</span> • {item.typeDisplay}
                    </div>
                  </div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/40 font-mono text-[9px] font-bold text-[#00E5FF] shrink-0">
                  NEW
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
});

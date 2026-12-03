import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Compass,
  HeartHandshake,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import type { CosmeticItem, EpicFriendItem, Language, ShopItem } from '../types/fortnite';
import type { HubTab } from './HubView';
import { getCosmeticSmallThumb, getRarityTheme } from '../utils/rarityVisuals';
import { DONATION_ALERTS_URL } from '../utils/supabaseClient';
import { openExternalUrl } from '../utils/tauriBridge';
import { ModalDialog } from './ui/ModalDialog';

interface CommandPaletteModalProps {
  lang: Language;
  lockerItems: CosmeticItem[];
  shopItems: ShopItem[];
  friends: EpicFriendItem[];
  onClose: () => void;
  onNavigateTab: (tab: HubTab) => void;
  onRefreshAll: () => void;
  onSelectCosmetic: (item: CosmeticItem, shopEntry?: ShopItem) => void;
  onDuelFriend: (friend: EpicFriendItem) => void;
}

type PaletteEntry =
  | { kind: 'nav'; id: string; title: string; subtitle: string; badge: string; action: () => void }
  | { kind: 'cosmetic'; id: string; item: CosmeticItem; shopEntry?: ShopItem }
  | { kind: 'friend'; id: string; friend: EpicFriendItem };

export function CommandPaletteModal({
  lang,
  lockerItems,
  shopItems,
  friends,
  onClose,
  onNavigateTab,
  onRefreshAll,
  onSelectCosmetic,
  onDuelFriend,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const ru = lang === 'ru';

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const shopById = useMemo(() => {
    const map = new Map<string, ShopItem>();
    for (const s of shopItems) map.set(s.item.id, s);
    return map;
  }, [shopItems]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();

    const allNavItems: PaletteEntry[] = [
      {
        kind: 'nav',
        id: 'nav-combo',
        title: ru ? 'Шкафчик и Конструктор комбо' : 'Locker & Combo Studio',
        subtitle: ru ? 'Перейти в примерочную скинов и стилей' : 'Open Locker & Combo Studio',
        badge: 'TAB 1',
        action: () => onNavigateTab('combo'),
      },
      {
        kind: 'nav',
        id: 'nav-shop',
        title: ru ? 'Магазин дня Fortnite' : 'Today Item Shop',
        subtitle: ru ? 'Смотреть актуальные лоты и вишлист' : 'Browse today storefront',
        badge: 'TAB 2',
        action: () => onNavigateTab('shop'),
      },
      {
        kind: 'nav',
        id: 'nav-career',
        title: ru ? 'Профиль, Ранги и Дуэль с друзьями' : 'Career, Habanero Ranked & Friends',
        subtitle: ru ? 'Трекер сессии, короны и K/D' : 'Session tracker, crowns & K/D',
        badge: 'TAB 3',
        action: () => onNavigateTab('career'),
      },
      {
        kind: 'nav',
        id: 'nav-wallet',
        title: ru ? 'Кошелёк V-Bucks и Возвраты' : 'V-Bucks Wallet & Refunds',
        subtitle: ru ? 'Баланс, билеты возврата, код автора, PvE' : 'Wallet, refunds, SAC & STW',
        badge: 'TAB 4',
        action: () => onNavigateTab('wallet'),
      },
      {
        kind: 'nav',
        id: 'nav-locker',
        title: ru ? 'Полная Коллекция (BR / Трек / Тачки)' : 'Full Collection (BR / Jam / Cars)',
        subtitle: ru ? 'Фильтры по главам, редкости и 300д+' : 'Filter cosmetics across modes',
        badge: 'TAB 5',
        action: () => onNavigateTab('locker'),
      },
      {
        kind: 'nav',
        id: 'nav-island',
        title: ru ? 'Карта, Таймер сезона и Патч' : 'Island Map, Season Radar & Patch',
        subtitle: ru ? 'Локальное время ивентов и новости' : 'Local timezone event radar & news',
        badge: 'TAB 6',
        action: () => onNavigateTab('island'),
      },
      {
        kind: 'nav',
        id: 'act-refresh',
        title: ru ? 'Обновить все данные и магазин' : 'Refresh All Data & Shop',
        subtitle: ru ? 'Перезагрузить кэш Epic и Fortnite-API' : 'Force refresh Epic & Fortnite-API',
        badge: 'SYNC',
        action: () => onRefreshAll(),
      },
      {
        kind: 'nav',
        id: 'act-donate',
        title: ru ? 'Поддержать проект на DonationAlerts' : 'Support Developer on DonationAlerts',
        subtitle: DONATION_ALERTS_URL,
        badge: 'SUPPORT',
        action: () => {
          void openExternalUrl(DONATION_ALERTS_URL);
        },
      },
    ];
    const navItems = allNavItems.filter(
      (n) =>
        n.kind === 'nav' &&
        (!q ||
          n.title.toLowerCase().includes(q) ||
          n.subtitle.toLowerCase().includes(q) ||
          n.badge.toLowerCase().includes(q))
    );

    const matchedFriends: PaletteEntry[] = friends
      .filter((f) => !q || f.displayName.toLowerCase().includes(q))
      .slice(0, q ? 6 : 2)
      .map((friend) => ({
        kind: 'friend',
        id: `fr-${friend.accountId}`,
        friend,
      }));

    const seenIds = new Set<string>();
    const combinedCosmetics: CosmeticItem[] = [];
    for (const s of shopItems) {
      if (!seenIds.has(s.item.id)) {
        seenIds.add(s.item.id);
        combinedCosmetics.push(s.item);
      }
    }
    for (const c of lockerItems) {
      if (!seenIds.has(c.id)) {
        seenIds.add(c.id);
        combinedCosmetics.push(c);
      }
    }

    const matchedCosmetics: PaletteEntry[] = combinedCosmetics
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.setName?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, q ? 18 : 6)
      .map((item) => ({
        kind: 'cosmetic',
        id: `cos-${item.id}`,
        item,
        shopEntry: shopById.get(item.id),
      }));

    return [...navItems.slice(0, q ? 5 : 8), ...matchedFriends, ...matchedCosmetics];
  }, [query, ru, friends, shopItems, lockerItems, shopById, onNavigateTab, onRefreshAll]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    rowRefs.current[activeIdx]?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  const executeEntry = (entry: PaletteEntry) => {
    if (entry.kind === 'nav') {
      entry.action();
    } else if (entry.kind === 'cosmetic') {
      onSelectCosmetic(entry.item, entry.shopEntry);
    } else {
      onDuelFriend(entry.friend);
    }
    onClose();
  };

  return (
    <ModalDialog
      ariaLabel={ru ? 'Быстрый поиск команд и предметов DripKit' : 'DripKit Command Palette'}
      maxWidthClass="max-w-xl"
      topAligned
      onClose={onClose}
    >
      <div
        className="w-full rounded-2xl bg-[#10131A] border border-[#00E5FF]/45 shadow-2xl overflow-hidden flex flex-col"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((idx) => (entries.length > 0 ? (idx + 1) % entries.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((idx) =>
              entries.length > 0 ? (idx - 1 + entries.length) % entries.length : 0
            );
          } else if (e.key === 'Enter' && entries[activeIdx]) {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            executeEntry(entries[activeIdx]);
          }
        }}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 bg-[#161B24] border-b border-[#283040]">
          <Search className="w-4 h-4 text-[#00E5FF] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              ru
                ? 'Поиск скина, предмета, друга или вкладки (↑/↓, Enter)...'
                : 'Search skins, items, friends, or tabs (↑/↓, Enter)...'
            }
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-[#0B0E14] border border-[#283040] font-mono text-[10px] text-slate-400">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label={ru ? 'Закрыть' : 'Close'}
            className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {ru ? 'Ничего не найдено' : 'No matching results'}
            </div>
          ) : (
            entries.map((entry, idx) => {
              const selected = idx === activeIdx;
              if (entry.kind === 'nav') {
                const Icon =
                  entry.id === 'nav-shop'
                    ? ShoppingBag
                    : entry.id === 'nav-career'
                      ? Trophy
                      : entry.id === 'nav-wallet'
                        ? Wallet
                        : entry.id === 'nav-island'
                          ? Calendar
                          : entry.id === 'act-refresh'
                            ? RefreshCw
                            : entry.id === 'act-donate'
                              ? HeartHandshake
                              : entry.id === 'nav-locker'
                                ? Compass
                                : Sparkles;
                const isSupport = entry.id === 'act-donate';
                return (
                  <button
                    key={entry.id}
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => executeEntry(entry)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1D2536] border border-[#00E5FF]/60'
                        : 'border border-transparent hover:bg-[#161B24]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-[#283040] flex items-center justify-center shrink-0">
                        <Icon
                          className={`w-4 h-4 ${isSupport ? 'text-[#FF7B1C]' : 'text-[#00E5FF]'}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold text-white truncate">
                          {entry.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{entry.subtitle}</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#283040] font-mono text-[10px] font-bold text-[#FF7B1C]">
                      {entry.badge}
                    </span>
                  </button>
                );
              }

              if (entry.kind === 'friend') {
                return (
                  <button
                    key={entry.id}
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => executeEntry(entry)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1D2536] border border-[#FF7B1C]/60'
                        : 'border border-transparent hover:bg-[#161B24]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#FF7B1C]/15 border border-[#FF7B1C]/50 flex items-center justify-center shrink-0">
                        <Swords className="w-4 h-4 text-[#FF7B1C]" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold text-white truncate">
                          {entry.friend.displayName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {ru ? 'Открыть дуэль статистики Ты vs Друг' : 'Compare Lifetime Stats & Habanero Ranks'}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#FF7B1C] text-[#0B0D11] font-mono text-[10px] font-bold">
                      VS
                    </span>
                  </button>
                );
              }

              const th = getRarityTheme(entry.item.rarity);
              return (
                <button
                  key={entry.id}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => executeEntry(entry)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1D2536] border border-[#00E5FF]/60'
                      : 'border border-transparent hover:bg-[#161B24]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg border border-[#283040] bg-gradient-to-b ${th.gradient} bg-[#0B0E14] overflow-hidden shrink-0`}
                    >
                      <img
                        src={getCosmeticSmallThumb(entry.item)}
                        alt={entry.item.name}
                        decoding="async"
                        className="w-full h-full object-contain p-0.5"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold text-white truncate">
                        {entry.item.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        <span className={th.text}>{entry.item.rarityDisplay}</span> •{' '}
                        {entry.item.typeDisplay}
                      </div>
                    </div>
                  </div>

                  {entry.shopEntry ? (
                    <span className="px-2 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/50 font-mono text-[10px] font-bold text-[#00E5FF]">
                      {entry.shopEntry.finalPrice.toLocaleString()} V
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-slate-500">
                      {entry.item.itemType.toUpperCase()}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </ModalDialog>
  );
}

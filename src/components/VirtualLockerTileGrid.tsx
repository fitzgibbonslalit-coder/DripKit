import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Flame, Sparkles } from 'lucide-react';
import type { ComboMatchResult, CosmeticItem, Language, ShopItem } from '../types/fortnite';
import { getCosmeticSmallThumb, getRarityTheme } from '../utils/rarityVisuals';
import { VbuckIcon } from './VbuckIcon';

export interface LockerTileCandidate {
  item: CosmeticItem;
  match?: ComboMatchResult | null;
  shopEntry?: ShopItem;
}

interface VirtualLockerTileGridProps {
  items: LockerTileCandidate[];
  selectedId: string | null;
  ownedSet: Set<string>;
  lang: Language;
  resetKey: string;
  onPick: (item: CosmeticItem) => void;
  onInspect: (item: CosmeticItem, shopEntry?: ShopItem) => void;
}

const COLS = 3;
const GAP = 8;
const OVERSCAN_ROWS = 2;

/**
 * Fortnite-Style 3-Column Visual Locker Tile Picker (Windowed Virtualization):
 * Renders at most ~15 square cosmetic tiles in the DOM for 120 FPS scrolling.
 */
export const VirtualLockerTileGrid = memo(function VirtualLockerTileGrid({
  items,
  selectedId,
  ownedSet,
  lang,
  resetKey,
  onPick,
  onInspect,
}: VirtualLockerTileGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [viewport, setViewport] = useState({ width: 340, height: 520 });
  const [scrollTop, setScrollTop] = useState(0);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      setViewport({
        width: Math.max(240, el.clientWidth - 16),
        height: Math.max(200, el.clientHeight),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (containerRef.current) containerRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [resetKey]);

  const tileW = Math.floor((viewport.width - GAP * (COLS - 1)) / COLS);
  const tileH = tileW + 38;
  const stride = tileH + GAP;
  const totalRows = Math.ceil(items.length / COLS);
  const totalHeight = Math.max(0, totalRows * stride);

  const startRow = Math.max(0, Math.floor(scrollTop / stride) - OVERSCAN_ROWS);
  const endRow = Math.min(totalRows, Math.ceil((scrollTop + viewport.height) / stride) + OVERSCAN_ROWS);
  const startIdx = startRow * COLS;
  const endIdx = Math.min(items.length, endRow * COLS);

  const ru = lang === 'ru';
  const cells: React.ReactNode[] = [];

  for (let i = startIdx; i < endIdx; i++) {
    const { item, match, shopEntry } = items[i];
    const r = Math.floor(i / COLS);
    const c = i % COLS;
    const x = 8 + c * (tileW + GAP);
    const y = 6 + r * stride;
    const active = item.id === selectedId;
    const theme = getRarityTheme(item.rarity);
    const thumb = getCosmeticSmallThumb(item);
    const fallbackRaw = item.smallIcon || item.icon || item.featured || '';
    const stylesCount = item.variants.reduce((acc, v) => acc + v.options.length, 0);

    cells.push(
      <button
        key={item.id}
        type="button"
        onClick={() => onPick(item)}
        onDoubleClick={() => onInspect(item, shopEntry)}
        title={`${item.name} (${ru ? 'двойной клик — инфо' : 'double-click to inspect'})`}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${tileW}px`,
          height: `${tileH}px`,
          transform: `translate3d(${x}px, ${y}px, 0)`,
        }}
        className={`group flex flex-col rounded-lg overflow-hidden border text-left transition-colors cursor-pointer ${
          active
            ? 'border-[#00E5FF] ring-2 ring-[#00E5FF]/50 bg-[#1B2538]'
            : 'border-[#283040] hover:border-[#FF7B1C]/80 bg-[#161B24]'
        }`}
      >
        <div className={`relative flex-1 min-h-0 w-full bg-gradient-to-b ${theme.gradient} bg-[#12161F]`}>
          {thumb && (
            <img
              src={thumb}
              alt={item.name}
              decoding="async"
              onError={(e) => {
                if (fallbackRaw && e.currentTarget.src !== fallbackRaw) {
                  e.currentTarget.src = fallbackRaw;
                }
              }}
              className="w-full h-full object-contain p-1.5"
            />
          )}

          {/* Equipped Checkmark */}
          {active && (
            <span className="absolute top-1 right-1 w-4 h-4 rounded bg-[#00E5FF] text-[#0B0D11] flex items-center justify-center">
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          )}

          {/* Harmony % Badge */}
          {match && (
            <span
              className={`absolute top-1 left-1 inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-mono font-bold border tabular-nums ${
                match.score >= 90
                  ? 'bg-[#2A1508] text-[#FF9E58] border-[#FF6E00]/75'
                  : 'bg-[#092418] text-[#5CFFAC] border-[#00E676]/65'
              }`}
            >
              {match.score >= 90 ? <Flame className="w-2.5 h-2.5 text-[#FF7B1C]" /> : <Sparkles className="w-2 h-2" />}
              {match.score}%
            </span>
          )}

          {/* Styles count pill */}
          {!match && stylesCount > 0 && (
            <span className="absolute bottom-1 right-1 px-1 rounded bg-[#0B0E14]/90 border border-[#283040] text-[9px] font-mono text-[#00E5FF]">
              +{stylesCount}
            </span>
          )}

          {/* Shop V-Bucks tag if unowned */}
          {shopEntry && shopEntry.finalPrice > 0 && !ownedSet.has(item.id) && (
            <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-[#0B0E14]/92 border border-[#283040] text-[9px] font-mono font-bold text-[#F0F3F8]">
              <VbuckIcon className="w-2.5 h-2.5" />
              {shopEntry.finalPrice}
            </span>
          )}
        </div>

        {/* Fortnite Rarity Strip */}
        <div className="h-[4px] w-full shrink-0" style={{ backgroundColor: theme.dot }} />

        {/* Compact Tile Label */}
        <div className="h-[34px] shrink-0 px-1.5 flex items-center bg-[#10131A]">
          <span className="font-display text-[10px] font-bold uppercase text-[#F0F3F8] leading-tight line-clamp-2">
            {item.name}
          </span>
        </div>
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={(e) => {
        const nextTop = e.currentTarget.scrollTop;
        if (rafRef.current !== null) return;
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          setScrollTop(nextTop);
        });
      }}
      className="flex-1 min-h-0 overflow-y-auto relative"
    >
      <div style={{ position: 'relative', width: '100%', height: `${totalHeight + 12}px` }}>
        {cells}
      </div>
    </div>
  );
});

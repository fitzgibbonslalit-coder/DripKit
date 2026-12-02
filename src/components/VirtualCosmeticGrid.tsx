import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CosmeticItem, Language, PaletteMap, ShopItem, ShopLockerMatch } from '../types/fortnite';
import { CosmeticCard } from './CosmeticCard';

export interface GridCardEntry {
  item: CosmeticItem;
  shopEntry?: ShopItem;
  match?: ShopLockerMatch;
}

interface VirtualCosmeticGridProps {
  totalCount: number;
  getEntryAt: (index: number) => GridCardEntry | undefined;
  onEnsureRange?: (startIndex: number, endIndex: number) => void;
  resetKey: string;
  lang: Language;
  inShopToday?: boolean;
  isNewPatch?: boolean;
  ownedSet: Set<string>;
  wishlistSet: Set<string>;
  palettes: PaletteMap;
  onSelectItem: (item: CosmeticItem, shopEntry?: ShopItem) => void;
  onToggleOwned: (id: string) => void;
  onToggleWishlist: (id: string) => void;
}

const GAP = 12;
const FOOTER_HEIGHT = 86;
const OVERSCAN_ROWS = 2;

/**
 * True Windowed Virtual Grid:
 * Renders ONLY the ~18-24 cards currently inside the scroll viewport.
 * Keeps DOM size constant whether browsing 50 shop items or 12,362 catalog items!
 */
export const VirtualCosmeticGrid = memo(function VirtualCosmeticGrid({
  totalCount,
  getEntryAt,
  onEnsureRange,
  resetKey,
  lang,
  inShopToday = false,
  isNewPatch = false,
  ownedSet,
  wishlistSet,
  palettes,
  onSelectItem,
  onToggleOwned,
  onToggleWishlist,
}: VirtualCosmeticGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [viewport, setViewport] = useState({ width: 1200, height: 680 });
  const [scrollTop, setScrollTop] = useState(0);

  // Measure container width & height reactively
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      setViewport({
        width: Math.max(320, el.clientWidth - 6),
        height: Math.max(240, el.clientHeight),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Scroll back to top smoothly when filter/query/tab changes
  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    setScrollTop(0);
  }, [resetKey]);

  const cols =
    viewport.width >= 1160
      ? 6
      : viewport.width >= 940
        ? 5
        : viewport.width >= 710
          ? 4
          : viewport.width >= 490
            ? 3
            : 2;

  const colWidth = Math.floor((viewport.width - GAP * (cols - 1)) / cols);
  const cardHeight = colWidth + FOOTER_HEIGHT;
  const rowStride = cardHeight + GAP;

  const totalRows = Math.ceil(totalCount / cols);
  const totalHeight = Math.max(0, totalRows * rowStride - GAP);

  const startRow = Math.max(0, Math.floor(scrollTop / rowStride) - OVERSCAN_ROWS);
  const endRow = Math.min(
    totalRows,
    Math.ceil((scrollTop + viewport.height) / rowStride) + OVERSCAN_ROWS
  );

  const startIndex = startRow * cols;
  const endIndex = Math.min(totalCount, endRow * cols);

  // Prefetch server-side chunks ahead of scroll position
  useEffect(() => {
    if (onEnsureRange && totalCount > 0) {
      const prefetchStart = Math.max(0, startIndex - cols * 2);
      const prefetchEnd = Math.min(totalCount, endIndex + cols * 6);
      onEnsureRange(prefetchStart, prefetchEnd);
    }
  }, [startIndex, endIndex, cols, totalCount, onEnsureRange]);

  const visibleCells: React.ReactNode[] = [];
  for (let idx = startIndex; idx < endIndex; idx++) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = c * (colWidth + GAP);
    const y = r * rowStride;
    const entry = getEntryAt(idx);

    visibleCells.push(
      <div
        key={entry ? entry.item.id : `skel-${idx}`}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${colWidth}px`,
          height: `${cardHeight}px`,
          transform: `translate3d(${x}px, ${y}px, 0)`,
        }}
      >
        {entry ? (
          <CosmeticCard
            item={entry.item}
            shopEntry={entry.shopEntry}
            lang={lang}
            price={entry.shopEntry?.finalPrice}
            isBundleOnly={entry.shopEntry?.isBundleOnly}
            bundleName={entry.shopEntry?.bundleName}
            inShopToday={inShopToday || Boolean(entry.shopEntry)}
            isNewPatch={isNewPatch}
            isOwned={ownedSet.has(entry.item.id)}
            isWishlisted={wishlistSet.has(entry.item.id)}
            palette={palettes[entry.item.id]}
            matchScore={entry.match?.match.score}
            matchedOutfitName={entry.match?.matchedOutfit.name}
            onSelectItem={onSelectItem}
            onToggleOwnedId={onToggleOwned}
            onToggleWishlistId={onToggleWishlist}
          />
        ) : (
          <div className="w-full h-full rounded-xl bg-[#161B24]/60 border border-[#283040]/70" />
        )}
      </div>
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
      className="flex-1 min-h-0 overflow-y-auto pr-1"
    >
      <div style={{ position: 'relative', width: '100%', height: `${totalHeight}px` }}>
        {visibleCells}
      </div>
    </div>
  );
});

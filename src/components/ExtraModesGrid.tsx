import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CarCosmeticItem, JamTrackItem, Language } from '../types/fortnite';
import { toCachedImgUrl } from '../utils/rarityVisuals';

type ExtraModeProps =
  | {
      mode: 'tracks';
      items: JamTrackItem[];
      lang: Language;
      resetKey: string;
    }
  | {
      mode: 'cars';
      items: CarCosmeticItem[];
      lang: Language;
      resetKey: string;
    };

const GAP = 12;
const FOOTER_HEIGHT = 72;
const OVERSCAN_ROWS = 2;

/**
 * Windowed 120Hz Virtual Grid for Fortnite Festival Jam Tracks & Rocket Racing Vehicles.
 * Replaces the previous `.slice(0, 120)` static DOM dump so 100% of items are browsable
 * with ~20 DOM nodes mounted at any time.
 */
export const ExtraModesGrid = memo(function ExtraModesGrid(props: ExtraModeProps) {
  const { items, lang, resetKey } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [viewport, setViewport] = useState({ width: 1200, height: 640 });
  const [scrollTop, setScrollTop] = useState(0);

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

  useEffect(() => {
    const el = containerRef.current;
    if (el) el.scrollTop = 0;
    setScrollTop(0);
  }, [resetKey]);

  const totalCount = items.length;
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

  const ru = lang === 'ru';
  const cells: React.ReactNode[] = [];

  for (let idx = startIndex; idx < endIndex; idx++) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = c * (colWidth + GAP);
    const y = r * rowStride;

    if (props.mode === 'tracks') {
      const tr = props.items[idx];
      cells.push(
        <div
          key={tr.id}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${colWidth}px`,
            height: `${cardHeight}px`,
            transform: `translate3d(${x}px, ${y}px, 0)`,
          }}
          className="rounded-xl bg-[#161B24] border border-[#283040] overflow-hidden flex flex-col holo-card"
        >
          <div className="relative flex-1 min-h-0 bg-[#0B0E14]">
            {tr.albumArt && (
              <img
                src={toCachedImgUrl(tr.id, tr.albumArt)}
                alt={tr.title}
                decoding="async"
                onError={(e) => {
                  if (tr.albumArt && e.currentTarget.src !== tr.albumArt) {
                    e.currentTarget.src = tr.albumArt;
                  }
                }}
                className="w-full h-full object-cover"
              />
            )}
            {tr.isOwned && (
              <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#00E676] text-[#0B0D11] font-display text-[9px] font-bold uppercase">
                {ru ? 'В ШКАФЧИКЕ' : 'OWNED'}
              </span>
            )}
          </div>
          <div className="h-[4px] bg-[#00E5FF] shrink-0" />
          <div className="h-[68px] shrink-0 p-2.5 bg-[#10131A] flex flex-col justify-between">
            <div>
              <div className="font-display text-xs font-bold uppercase text-white truncate">
                {tr.title}
              </div>
              <div className="text-[11px] text-slate-400 truncate">{tr.artist}</div>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>{tr.releaseYear ?? '—'}</span>
              <span>
                {Math.floor(tr.durationSec / 60)}:
                {String(tr.durationSec % 60).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>
      );
    } else {
      const car = props.items[idx];
      cells.push(
        <div
          key={car.id}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${colWidth}px`,
            height: `${cardHeight}px`,
            transform: `translate3d(${x}px, ${y}px, 0)`,
          }}
          className="rounded-xl bg-[#161B24] border border-[#283040] overflow-hidden flex flex-col holo-card"
        >
          <div className="relative flex-1 min-h-0 bg-[#12161F] p-2">
            {car.icon && (
              <img
                src={toCachedImgUrl(car.id, car.icon)}
                alt={car.name}
                decoding="async"
                onError={(e) => {
                  if (car.icon && e.currentTarget.src !== car.icon) e.currentTarget.src = car.icon;
                }}
                className="w-full h-full object-contain"
              />
            )}
            {car.isOwned && (
              <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#00E676] text-[#0B0D11] font-display text-[9px] font-bold uppercase">
                {ru ? 'В ШКАФЧИКЕ' : 'OWNED'}
              </span>
            )}
          </div>
          <div className="h-[4px] bg-[#FF7B1C] shrink-0" />
          <div className="h-[68px] shrink-0 p-2.5 bg-[#10131A] flex flex-col justify-center">
            <div className="font-display text-xs font-bold uppercase text-white truncate">
              {car.name}
            </div>
            <div className="text-[10px] text-slate-400 truncate mt-0.5">
              {car.vehicleType} • {car.rarityDisplay}
            </div>
          </div>
        </div>
      );
    }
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
        {cells}
      </div>
    </div>
  );
});

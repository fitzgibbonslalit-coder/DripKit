import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Clock,
  Compass,
  Flame,
  Loader2,
  MapPin,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { FortniteCalendarPayload, IslandNewsPayload, Language } from '../types/fortnite';
import { fetchFortniteCalendar } from '../utils/tauriBridge';
import { toCachedImgUrl } from '../utils/rarityVisuals';

interface IslandNewsTabProps {
  lang: Language;
  payload: IslandNewsPayload | null;
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
}

function formatCountdownDHMS(
  targetIso: string | null | undefined,
  nowMs: number,
  ru: boolean
): string {
  if (!targetIso) return '—';
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return '—';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec === 0) return ru ? 'Завершён / Скоро апдейт' : 'Ended / Updating soon';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (ru) {
    return `${days}д ${String(hours).padStart(2, '0')}ч ${String(mins).padStart(2, '0')}м ${String(secs).padStart(2, '0')}с`;
  }
  return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function formatLocalDateTime(iso: string | null | undefined, ru: boolean): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString(ru ? 'ru-RU' : 'en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const IslandNewsTab = memo(function IslandNewsTab({
  lang,
  payload,
  loading,
  error,
  onRefresh,
}: IslandNewsTabProps) {
  const [showLabels, setShowLabels] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [poiQuery, setPoiQuery] = useState('');
  const [calendar, setCalendar] = useState<FortniteCalendarPayload | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const ru = lang === 'ru';

  useEffect(() => {
    fetchFortniteCalendar(false)
      .then(setCalendar)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const handleRefreshAll = useCallback(() => {
    onRefresh();
    fetchFortniteCalendar(true)
      .then(setCalendar)
      .catch(() => {});
  }, [onRefresh]);

  const tzInfo = useMemo(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
    const offMin = -new Date().getTimezoneOffset();
    const sign = offMin >= 0 ? '+' : '-';
    const absH = Math.floor(Math.abs(offMin) / 60);
    const absM = Math.abs(offMin) % 60;
    const utcLabel =
      absM > 0 ? `UTC${sign}${absH}:${String(absM).padStart(2, '0')}` : `UTC${sign}${absH}`;
    return { tz, utcLabel };
  }, []);

  if (!payload && loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#00E5FF]" />
        <span className="font-display text-xs uppercase tracking-wider">
          {ru ? 'Загружаем карту острова и новости...' : 'Loading island map & announcements...'}
        </span>
      </div>
    );
  }

  if (!payload && error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertCircle className="w-8 h-8 text-rose-400" />
        <div className="max-w-md space-y-1">
          <div className="font-display text-sm font-bold uppercase text-white">
            {ru ? 'Не удалось загрузить карту и новости' : 'Failed to load Island Map & News'}
          </div>
          <div className="text-xs text-slate-400">{error}</div>
        </div>
        <button
          type="button"
          onClick={handleRefreshAll}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00E5FF] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {ru ? 'Повторить' : 'Retry'}
        </button>
      </div>
    );
  }

  const rawMapUrl = showLabels
    ? payload?.mapImagePois || payload?.mapImageBlank
    : payload?.mapImageBlank || payload?.mapImagePois;

  const mapSrc = rawMapUrl ? toCachedImgUrl('island-map', rawMapUrl) : '';

  const filteredPois = (payload?.pois ?? []).filter((p) =>
    poiQuery.trim() ? p.name.toLowerCase().includes(poiQuery.trim().toLowerCase()) : true
  );

  // Compute season elapsed %
  const seasonBeginMs = calendar?.seasonBegin ? Date.parse(calendar.seasonBegin) : NaN;
  const seasonEndMs = calendar?.seasonEnd ? Date.parse(calendar.seasonEnd) : NaN;
  const seasonProgressPct =
    Number.isFinite(seasonBeginMs) && Number.isFinite(seasonEndMs) && seasonEndMs > seasonBeginMs
      ? Math.max(
          0,
          Math.min(100, Math.round(((nowMs - seasonBeginMs) / (seasonEndMs - seasonBeginMs)) * 100))
        )
      : null;

  // Daily store reset target (calendar.dailyStoreEnd or fallback next 00:00 UTC)
  let storeTargetMs = calendar?.dailyStoreEnd ? Date.parse(calendar.dailyStoreEnd) : NaN;
  if (!Number.isFinite(storeTargetMs) || storeTargetMs <= nowMs) {
    const d = new Date(nowMs);
    storeTargetMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  }
  const storeDiffSec = Math.max(0, Math.floor((storeTargetMs - nowMs) / 1000));
  const storeH = Math.floor(storeDiffSec / 3600);
  const storeM = Math.floor((storeDiffSec % 3600) / 60);
  const storeS = storeDiffSec % 60;
  const storeLocalResetClock = new Date(storeTargetMs).toLocaleTimeString(ru ? 'ru-RU' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden animate-stitch-enter">
      {/* TOP LIVE SEASON & EVENTS RADAR STRIP (AUTO LOCAL TIMEZONE) */}
      <div className="shrink-0 grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* 1. Season End Countdown */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] px-3.5 py-2.5 flex flex-col justify-between gap-1.5 stitch-card-lift animate-stagger-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#FF7B1C]" />
              {ru
                ? `СЕЗОН #${calendar?.seasonNumber || '—'} ДО КОНЦА`
                : `SEASON #${calendar?.seasonNumber || '—'} ENDS`}
            </span>
            {seasonProgressPct !== null && (
              <span className="font-mono text-[10px] font-bold text-[#FF7B1C]">
                {seasonProgressPct}%
              </span>
            )}
          </div>
          <div className="font-mono text-sm font-bold text-white tabular-nums">
            {formatCountdownDHMS(calendar?.seasonEnd, nowMs, ru)}
          </div>
          {seasonProgressPct !== null && (
            <div className="h-1.5 rounded-full bg-[#0B0E14] border border-[#283040] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF7B1C] to-[#00E5FF] animate-bar-grow"
                style={{ width: `${seasonProgressPct}%` }}
              />
            </div>
          )}
          <div className="text-[10px] font-mono text-slate-400 truncate">
            {formatLocalDateTime(calendar?.seasonEnd, ru)} ({tzInfo.utcLabel})
          </div>
        </div>

        {/* 2. Shop Reset Local Timezone Clock */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] px-3.5 py-2.5 flex flex-col justify-between gap-1.5 stitch-card-lift animate-stagger-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#00E5FF]" />
              {ru ? 'СБРОС МАГАЗИНА ДНЯ' : 'DAILY SHOP RESET'}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/40 font-mono text-[10px] font-bold text-[#00E5FF]">
              {storeLocalResetClock} ({tzInfo.utcLabel})
            </span>
          </div>
          <div className="font-mono text-base font-bold text-[#00E5FF] tabular-nums">
            {String(storeH).padStart(2, '0')}:{String(storeM).padStart(2, '0')}:
            {String(storeS).padStart(2, '0')}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {tzInfo.tz} • {tzInfo.utcLabel}
          </div>
        </div>

        {/* 3. Live Epic Server Event Flags */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] px-3.5 py-2.5 flex flex-col justify-between gap-1.5 stitch-card-lift animate-stagger-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#00E676]" />
              {ru ? 'АКТИВНЫЕ ИВЕНТЫ EPIC' : 'LIVE SERVER EVENTS'}
            </span>
            <span className="relative flex h-2 w-2">
              <span className="animate-radar-ping absolute inline-flex h-full w-full rounded-full bg-[#00E676] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00E676]" />
            </span>
          </div>

          {(calendar?.activeEvents.length ?? 0) === 0 ? (
            <div className="text-[11px] text-slate-500">
              {ru ? 'Ожидаем расписание событий Epic...' : 'Loading live Epic event flags...'}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {calendar!.activeEvents.slice(0, 6).map((ev) => (
                <div
                  key={ev.eventType}
                  title={`${ev.label}${ev.activeUntil ? ` • ${formatLocalDateTime(ev.activeUntil, ru)}` : ''}`}
                  className="shrink-0 px-2 py-1 rounded-lg bg-[#10131A] border border-[#283040] flex items-center gap-1.5"
                >
                  <Flame className="w-3 h-3 text-[#FF7B1C] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-display text-[10px] font-bold text-white max-w-[130px] truncate">
                      {ev.label}
                    </div>
                    {ev.activeUntil && (
                      <div className="text-[9px] font-mono text-slate-400">
                        {ru ? 'до ' : 'until '}
                        {new Date(Date.parse(ev.activeUntil)).toLocaleString(
                          ru ? 'ru-RU' : 'en-US',
                          { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM 2-COLUMN MAP + LOBBY NEWS */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-3.5 overflow-hidden">
        {/* LEFT: INTERACTIVE CURRENT SEASON ISLAND MAP */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 flex flex-col gap-2.5 min-h-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#00E5FF]" />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                {ru ? 'КАРТА ОСТРОВА FORTNITE' : 'CURRENT BATTLE ROYALE ISLAND'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`px-2.5 py-1 rounded-lg font-display text-[10px] font-bold uppercase border cursor-pointer ${
                  showLabels
                    ? 'bg-[#00E5FF] border-[#00E5FF] text-[#0B0D11]'
                    : 'bg-[#10131A] border-[#283040] text-slate-300'
                }`}
              >
                {showLabels ? (ru ? 'ЛОКАЦИИ: ВКЛ' : 'POIS: ON') : ru ? 'БЕЗ НАДПИСЕЙ' : 'BLANK'}
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                className="p-1 rounded-lg bg-[#10131A] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono text-slate-400 w-9 text-center">{zoom}x</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.5).toFixed(1)))}
                className="p-1 rounded-lg bg-[#10131A] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRefreshAll}
                className="p-1 rounded-lg bg-[#10131A] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#00E5FF]' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 rounded-xl bg-[#0B0E14] border border-[#283040] overflow-auto flex items-center justify-center p-2">
            {mapSrc ? (
              <img
                src={mapSrc}
                alt="Fortnite Map"
                decoding="async"
                onError={(e) => {
                  if (rawMapUrl && e.currentTarget.src !== rawMapUrl) {
                    e.currentTarget.src = rawMapUrl;
                  }
                }}
                style={{
                  width: `${zoom * 100}%`,
                  maxWidth: zoom === 1 ? '100%' : 'none',
                  maxHeight: zoom === 1 ? '100%' : 'none',
                }}
                className="object-contain rounded-lg transition-all duration-150"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                <span>{ru ? 'Изображение карты недоступно' : 'Island map image unavailable'}</span>
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  className="px-3 py-1 rounded-lg bg-[#161B24] border border-[#283040] text-slate-200 hover:border-[#00E5FF]/55 cursor-pointer"
                >
                  {ru ? 'Обновить' : 'Refresh'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: LIVE IN-GAME NEWS + POI DIRECTORY */}
        <div className="flex flex-col gap-3.5 min-h-0 overflow-y-auto pr-1">
          {/* Live Battle Royale News */}
          <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-[#FF7B1C]" />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                {ru ? 'НОВОСТИ ЛОББИ КОРОЛЕВСКОЙ БИТВЫ' : 'LIVE BATTLE ROYALE LOBBY NEWS'}
              </span>
            </div>

            {(payload?.news.length ?? 0) === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                {ru ? 'Новостей сейчас нет' : 'No active announcements'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {payload!.news.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg bg-[#10131A] border border-[#283040] overflow-hidden grid grid-cols-1 sm:grid-cols-[150px_1fr]"
                  >
                    {n.image && (
                      <img
                        src={toCachedImgUrl(n.id, n.image)}
                        alt={n.title}
                        decoding="async"
                        onError={(e) => {
                          if (n.image && e.currentTarget.src !== n.image) e.currentTarget.src = n.image;
                        }}
                        className="w-full h-28 sm:h-full object-cover bg-[#0B0E14]"
                      />
                    )}
                    <div className="p-3 space-y-1">
                      {n.tabTitle && (
                        <span className="text-[10px] font-display font-bold uppercase text-[#FF7B1C]">
                          {n.tabTitle}
                        </span>
                      )}
                      <div className="font-display text-xs font-bold uppercase text-white">
                        {n.title}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">
                        {n.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Named POIs List */}
          {(payload?.pois.length ?? 0) > 0 && (
            <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#00E676]" />
                  {ru ? 'ИМЕННЫЕ ЛОКАЦИИ СЕЗОНА' : 'NAMED ISLAND POIS'} ({payload!.pois.length})
                </span>
                <div className="relative w-44">
                  <Search className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={poiQuery}
                    onChange={(e) => setPoiQuery(e.target.value)}
                    placeholder={ru ? 'Локация...' : 'Search POI...'}
                    className="w-full pl-7 pr-2 py-1 rounded bg-[#10131A] border border-[#283040] text-[11px] text-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {filteredPois.map((poi) => (
                  <span
                    key={poi.id}
                    className="px-2.5 py-1 rounded-md bg-[#10131A] border border-[#283040] font-display text-[11px] font-semibold text-slate-200"
                  >
                    {poi.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

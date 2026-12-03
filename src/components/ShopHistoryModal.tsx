import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  CalendarClock,
  Cloud,
  Flame,
  History,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language, ShopHistoryDay, ShopHistoryHighlight } from '../types/fortnite';
import { fetchMergedShopHistory, isSupabaseConfigured } from '../utils/supabaseClient';
import { getRarityTheme, toCachedImgUrl } from '../utils/rarityVisuals';
import { VbuckIcon } from './VbuckIcon';
import { ModalDialog } from './ui/ModalDialog';

interface ShopHistoryModalProps {
  lang: Language;
  ownedSet: Set<string>;
  onClose: () => void;
  onInspectItemId: (itemId: string) => void;
}

export function ShopHistoryModal({
  lang,
  ownedSet,
  onClose,
  onInspectItemId,
}: ShopHistoryModalProps) {
  const titleId = useId();
  const [days, setDays] = useState<ShopHistoryDay[]>([]);
  const [cloudCount, setCloudCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const ru = lang === 'ru';
  const cloudEnabled = isSupabaseConfigured();

  const loadArchive = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchMergedShopHistory();
      setDays(res.days);
      setCloudCount(res.cloudCount);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  const q = query.trim().toLowerCase();

  const filteredDays = useMemo(() => {
    if (!q) return days;
    return days
      .map((day) => {
        const matchedHighlights = day.highlights.filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            h.sectionName.toLowerCase().includes(q) ||
            h.rarityDisplay.toLowerCase().includes(q)
        );
        const dateHit = day.date.toLowerCase().includes(q);
        const sectionHit = day.topSections.some(([sec]) => sec.toLowerCase().includes(q));
        if (dateHit || sectionHit) return day;
        if (matchedHighlights.length > 0) {
          return { ...day, highlights: matchedHighlights };
        }
        return null;
      })
      .filter((d): d is ShopHistoryDay => d !== null);
  }, [days, q]);

  const handlePickHighlight = (h: ShopHistoryHighlight) => {
    onInspectItemId(h.id);
    onClose();
  };

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-4xl" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#161B24] border-b border-[#283040]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/55 flex items-center justify-center">
              <History className="w-4 h-4 text-[#00E5FF]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1
                  id={titleId}
                  className="font-display text-sm font-bold uppercase tracking-wider text-white"
                >
                  {ru ? 'АРХИВ РОТАЦИЙ МАГАЗИНА DRIPKIT' : 'DRIPKIT SHOP ROTATION ARCHIVE'}
                </h1>
                {cloudEnabled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/45 font-mono text-[10px] text-[#00E5FF]">
                    <Cloud className="w-3 h-3" />
                    {cloudCount > 0 ? `CLOUD (${cloudCount})` : 'CLOUD + LOCAL'}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                {ru
                  ? `Объединённая хроника снимков магазина (до 90 дней) • Записано дней: ${days.length}`
                  : `Merged cloud & local rotation timeline (up to 90 days) • Days logged: ${days.length}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  ru ? 'Поиск по дате, секции или предмету...' : 'Search date, section, or item...'
                }
                className="w-60 pl-8 pr-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadArchive()}
              title={ru ? 'Обновить архив' : 'Refresh archive'}
              className="p-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={ru ? 'Закрыть' : 'Close'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#0B0E14] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Timeline Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              <span className="font-display text-xs uppercase tracking-wider">
                {ru ? 'Синхронизация архива ротаций...' : 'Loading shop rotation archive...'}
              </span>
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/45 flex items-center justify-between gap-3 text-xs text-rose-200">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => void loadArchive()}
                className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-semibold cursor-pointer"
              >
                {ru ? 'Повторить' : 'Retry'}
              </button>
            </div>
          ) : filteredDays.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#161B24] border border-[#283040] text-center text-xs text-slate-400">
              {ru
                ? 'Снимков по запросу не найдено. DripKit автоматически сохраняет и синхронизирует ежедневные снимки при обновлении Магазина.'
                : 'No matching shop snapshots yet. DripKit automatically records and syncs daily snapshots when the Shop loads.'}
            </div>
          ) : (
            <div className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gradient-to-b before:from-[#00E5FF] before:via-[#FF7B1C]/60 before:to-[#283040]">
              {filteredDays.map((day, idx) => (
                <div
                  key={day.date}
                  className="relative rounded-xl bg-[#161B24] border border-[#283040] p-4 space-y-3"
                >
                  <span
                    className={`absolute -left-[18px] top-5 w-3 h-3 rounded-full border-2 border-[#10131A] ${
                      idx === 0 ? 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]' : 'bg-[#FF7B1C]'
                    }`}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-[#00E5FF]" />
                      <span className="font-mono text-sm font-bold text-white">{day.date}</span>
                      {idx === 0 && !q && (
                        <span className="px-2 py-0.5 rounded bg-[#00E5FF]/20 border border-[#00E5FF]/55 font-display text-[10px] font-bold uppercase text-[#00E5FF]">
                          {ru ? 'ПОСЛЕДНИЙ СНИМОК' : 'LATEST'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#10131A] border border-[#283040] text-slate-200">
                        {ru ? 'Лотов:' : 'Items:'} <b>{day.totalItems}</b>
                      </span>
                      {day.vaulted150Count > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2A1508] border border-[#FF7B1C]/50 text-[#FF9E58]">
                          <Flame className="w-3 h-3" />
                          150{ru ? 'д+:' : 'd+:'} <b>{day.vaulted150Count}</b>
                        </span>
                      )}
                      {day.maxGapDays > 0 && (
                        <span className="px-2 py-0.5 rounded bg-[#10131A] border border-[#283040] text-[#00E676]">
                          {ru ? 'Рекорд возврата:' : 'Top Vault:'}{' '}
                          <b>
                            {day.maxGapDays}
                            {ru ? 'д' : 'd'}
                          </b>
                        </span>
                      )}
                    </div>
                  </div>

                  {day.topSections.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {day.topSections.map(([sec, count]) => (
                        <span
                          key={sec}
                          className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#283040] text-[10px] text-slate-300"
                        >
                          {sec} <span className="font-mono text-slate-500">({count})</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                    {day.highlights.slice(0, 12).map((h) => {
                      const th = getRarityTheme(h.rarity);
                      const isOwned = ownedSet.has(h.id);
                      return (
                        <button
                          key={`${day.date}-${h.id}`}
                          type="button"
                          onClick={() => handlePickHighlight(h)}
                          title={
                            ru
                              ? `Открыть ${h.name} в Конструкторе комбо`
                              : `Open ${h.name} in Combo Studio`
                          }
                          className="group rounded-lg bg-[#10131A] border border-[#283040] hover:border-[#00E5FF] p-2 flex flex-col gap-1.5 text-left transition-colors cursor-pointer"
                        >
                          <div
                            className={`relative aspect-square rounded-md overflow-hidden bg-gradient-to-b ${th.gradient} bg-[#0B0E14] flex items-center justify-center`}
                          >
                            {h.icon ? (
                              <img
                                src={toCachedImgUrl(h.id, h.icon)}
                                alt={h.name}
                                decoding="async"
                                onError={(e) => {
                                  if (h.icon && e.currentTarget.src !== h.icon) {
                                    e.currentTarget.src = h.icon;
                                  }
                                }}
                                className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <Sparkles className="w-4 h-4 text-slate-600" />
                            )}
                            {h.returnGapDays >= 100 && (
                              <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-[#FF6E00] text-[#0B0D11] font-mono text-[9px] font-bold">
                                {h.returnGapDays}
                                {ru ? 'д' : 'd'}
                              </span>
                            )}
                            {isOwned && (
                              <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-[#00E676] text-[#0B0D11] font-mono text-[8px] font-bold">
                                ✓
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-[11px] font-bold uppercase text-white truncate">
                              {h.name}
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-0.5">
                              <span className="inline-flex items-center gap-0.5 text-[#00E5FF]">
                                <VbuckIcon className="w-3 h-3" />
                                {h.finalPrice.toLocaleString()}
                              </span>
                              <span className="truncate max-w-[60px] text-[9px]">{h.itemType}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}

import { useEffect, useId, useState } from 'react';
import { Award, Crown, Loader2, Lock, Search, Swords, Trophy, X } from 'lucide-react';
import type {
  BrModeStat,
  EpicFullDashboard,
  FriendComparisonProfile,
  Language,
} from '../types/fortnite';
import { lookupPlayerProfile } from '../utils/tauriBridge';
import { ModalDialog } from './ui/ModalDialog';

interface FriendDuelModalProps {
  me: EpicFullDashboard;
  targetAccountId?: string;
  targetDisplayName?: string;
  lang: Language;
  onClose: () => void;
}

export function FriendDuelModal({
  me,
  targetAccountId,
  targetDisplayName,
  lang,
  onClose,
}: FriendDuelModalProps) {
  const titleId = useId();
  const [opponent, setOpponent] = useState<FriendComparisonProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [nickQuery, setNickQuery] = useState(targetDisplayName ?? '');

  const ru = lang === 'ru';

  const loadOpponent = async (params: { accountId?: string; displayName?: string }) => {
    setLoading(true);
    setErrMsg(null);
    try {
      const res = await lookupPlayerProfile(params);
      setOpponent(res);
      setNickQuery(res.displayName);
    } catch (e) {
      setErrMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOpponent({ accountId: targetAccountId, displayName: targetDisplayName });
  }, [targetAccountId, targetDisplayName]);

  const pickOverall = (stats: BrModeStat[]): BrModeStat | null =>
    stats.find((s) => s.modeId === 'all') ?? stats[0] ?? null;

  const meOverall = pickOverall(me.brStats);
  const oppOverall = opponent ? pickOverall(opponent.brStats) : null;

  const meTopRank = me.rankedTracks[0] ?? null;
  const oppTopRank = opponent?.rankedTracks[0] ?? null;

  const duelRows: {
    label: string;
    meVal: number;
    oppVal: number;
    format: (v: number) => string;
  }[] =
    meOverall && oppOverall
      ? [
          {
            label: 'K/D RATIO',
            meVal: meOverall.kd,
            oppVal: oppOverall.kd,
            format: (v) => v.toFixed(2),
          },
          {
            label: ru ? 'КОРОЛЕВСКИЕ ПОБЕДЫ' : 'VICTORY ROYALES',
            meVal: meOverall.wins,
            oppVal: oppOverall.wins,
            format: (v) => Math.round(v).toLocaleString(),
          },
          {
            label: 'WINRATE %',
            meVal: meOverall.winrate,
            oppVal: oppOverall.winrate,
            format: (v) => `${v.toFixed(1)}%`,
          },
          {
            label: ru ? 'УСТРАНЕНИЙ' : 'ELIMINATIONS',
            meVal: meOverall.kills,
            oppVal: oppOverall.kills,
            format: (v) => Math.round(v).toLocaleString(),
          },
          {
            label: ru ? 'ЧАСОВ В БОЮ' : 'HOURS PLAYED',
            meVal: meOverall.hoursPlayed,
            oppVal: oppOverall.hoursPlayed,
            format: (v) => `${v.toLocaleString()} ${ru ? 'ч' : 'h'}`,
          },
        ]
      : [];

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-2xl" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Top VS Modal Header + Quick Nick Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#161B24] border-b border-[#283040]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#FF7B1C]/20 border border-[#FF7B1C]/60 flex items-center justify-center">
              <Swords className="w-4 h-4 text-[#FF7B1C]" />
            </div>
            <div>
              <h1 id={titleId} className="font-display text-sm font-bold uppercase tracking-wider text-white">
                {ru ? 'ДУЭЛЬ СТАТИСТИКИ: ТЫ vs ИГРОК' : 'HEAD-TO-HEAD DUEL'}
              </h1>
              <div className="text-[11px] text-slate-400">
                {ru
                  ? 'Сравнение боевой статистики и рангов Habanero'
                  : 'Lifetime BR Telemetry & Habanero Ranked Comparison'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!nickQuery.trim()) return;
                void loadOpponent({ displayName: nickQuery.trim() });
              }}
              className="flex items-center gap-1"
            >
              <div className="relative">
                <Search className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={nickQuery}
                  onChange={(e) => setNickQuery(e.target.value)}
                  placeholder={ru ? 'Ник Epic Games...' : 'Epic nickname...'}
                  className="w-44 pl-7 pr-2 py-1 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !nickQuery.trim()}
                className="px-2.5 py-1 rounded-lg bg-[#FF7B1C] disabled:opacity-50 text-[#0B0D11] font-display text-[11px] font-bold uppercase cursor-pointer"
              >
                VS
              </button>
            </form>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#10131A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* VS Hero Arena Banner */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            {/* Left: Me */}
            <div className="rounded-xl bg-[#161B24] border border-[#00E5FF]/55 p-3.5 space-y-1">
              <div className="font-display text-[10px] font-bold uppercase tracking-wider text-[#00E5FF]">
                {ru ? 'ТЫ' : 'YOU'}
              </div>
              <div className="font-display text-base font-bold uppercase text-white truncate">
                {me.displayName}
              </div>
              <div className="text-xs font-mono font-bold" style={{ color: meTopRank?.divisionColor ?? '#94A3B8' }}>
                {meTopRank
                  ? `${ru ? meTopRank.divisionNameRu : meTopRank.divisionNameEn} (${meTopRank.progressPct}%)`
                  : ru
                    ? 'Без ранга'
                    : 'Unranked'}
              </div>
            </div>

            {/* Center VS Badge */}
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#00E5FF] to-[#FF7B1C] p-[2px] flex items-center justify-center shrink-0">
              <div className="w-full h-full rounded-full bg-[#0B0E14] flex items-center justify-center font-display text-xs font-black text-white">
                VS
              </div>
            </div>

            {/* Right: Opponent */}
            <div className="rounded-xl bg-[#161B24] border border-[#FF7B1C]/55 p-3.5 space-y-1 text-right">
              <div className="font-display text-[10px] font-bold uppercase tracking-wider text-[#FF7B1C]">
                {ru ? 'СОПЕРНИК' : 'CHALLENGER'}
              </div>
              <div className="font-display text-base font-bold uppercase text-white truncate">
                {opponent?.displayName ?? (targetDisplayName || '—')}
              </div>
              <div className="text-xs font-mono font-bold" style={{ color: oppTopRank?.divisionColor ?? '#94A3B8' }}>
                {loading
                  ? '...'
                  : oppTopRank
                    ? `${ru ? oppTopRank.divisionNameRu : oppTopRank.divisionNameEn} (${oppTopRank.progressPct}%)`
                    : ru
                      ? 'Без ранга'
                      : 'Unranked'}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-[#00E5FF]" />
              <span className="font-display text-xs uppercase tracking-wider">
                {ru ? 'Загрузка профиля игрока из Epic...' : 'Loading Epic player telemetry...'}
              </span>
            </div>
          ) : errMsg ? (
            <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/45 text-xs text-rose-200 text-center">
              {errMsg}
            </div>
          ) : opponent ? (
            <>
              {/* Tug-of-War Combat Bars */}
              {opponent.statsPrivate || duelRows.length === 0 ? (
                <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 flex items-center gap-3 text-xs text-slate-300">
                  <Lock className="w-5 h-5 text-[#FF7B1C] shrink-0" />
                  <span>
                    {ru
                      ? `У игрока ${opponent.displayName} боевая статистика BR скрыта настройками приватности Fortnite — сравниваем открытые ранги Habanero ниже.`
                      : `${opponent.displayName} has set BR Career stats to private — comparing public Habanero Ranks below.`}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 space-y-3">
                  <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-white">
                    <Trophy className="w-4 h-4 text-[#00E676]" />
                    {ru ? 'БОЕВОЕ СРАВНЕНИЕ (ВСЕ РЕЖИМЫ)' : 'LIFETIME COMBAT COMPARISON'}
                  </div>

                  <div className="space-y-2.5">
                    {duelRows.map((row, idx) => {
                      const sum = row.meVal + row.oppVal;
                      const mePct = sum > 0 ? Math.max(12, Math.min(88, Math.round((row.meVal / sum) * 100))) : 50;
                      const oppPct = 100 - mePct;
                      const meWins = row.meVal > row.oppVal;
                      const oppWins = row.oppVal > row.meVal;

                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className={`inline-flex items-center gap-1 font-bold ${meWins ? 'text-[#00E5FF]' : 'text-slate-300'}`}>
                              {meWins && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                              {row.format(row.meVal)}
                            </span>
                            <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {row.label}
                            </span>
                            <span className={`inline-flex items-center gap-1 font-bold ${oppWins ? 'text-[#FF7B1C]' : 'text-slate-300'}`}>
                              {row.format(row.oppVal)}
                              {oppWins && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#0B0E14] overflow-hidden flex gap-0.5 p-[1px] border border-[#283040]">
                            <div
                              className="h-full rounded-l-full bg-[#00E5FF] animate-bar-grow"
                              style={{ width: `${mePct}%` }}
                            />
                            <div
                              className="h-full rounded-r-full bg-[#FF7B1C] animate-bar-grow"
                              style={{ width: `${oppPct}%`, transformOrigin: 'right center' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Habanero Ranked Comparison */}
              <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-white">
                  <Award className="w-4 h-4 text-[#FF7B1C]" />
                  {ru ? 'СРАВНЕНИЕ РАНГОВ HABANERO' : 'HABANERO RANKED DUEL'}
                </div>

                {me.rankedTracks.length === 0 && opponent.rankedTracks.length === 0 ? (
                  <div className="text-xs text-slate-400">
                    {ru ? 'У обоих игроков пока нет активных рангов в этом сезоне.' : 'Neither player has ranked placements this season.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {Array.from(
                      new Set([
                        ...me.rankedTracks.map((t) => t.modeEn),
                        ...opponent.rankedTracks.map((t) => t.modeEn),
                      ])
                    ).map((modeKey) => {
                      const myT = me.rankedTracks.find((t) => t.modeEn === modeKey);
                      const opT = opponent.rankedTracks.find((t) => t.modeEn === modeKey);
                      const modeLabel = ru ? (myT?.modeRu ?? opT?.modeRu ?? modeKey) : modeKey;

                      return (
                        <div
                          key={modeKey}
                          className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 p-2.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs"
                        >
                          <div className="font-mono font-bold truncate" style={{ color: myT?.divisionColor ?? '#64748B' }}>
                            {myT
                              ? `${ru ? myT.divisionNameRu : myT.divisionNameEn} • ${myT.progressPct}%`
                              : '—'}
                          </div>
                          <div className="font-display text-[10px] font-bold uppercase text-slate-400 px-2">
                            {modeLabel}
                          </div>
                          <div className="font-mono font-bold text-right truncate" style={{ color: opT?.divisionColor ?? '#64748B' }}>
                            {opT
                              ? `${ru ? opT.divisionNameRu : opT.divisionNameEn} • ${opT.progressPct}%`
                              : '—'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </ModalDialog>
  );
}

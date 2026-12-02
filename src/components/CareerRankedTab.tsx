import { memo, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Camera,
  ClipboardCopy,
  Clock,
  Crown,
  Flame,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  CosmeticItem,
  EpicFriendItem,
  EpicFullDashboard,
  Language,
  SessionDeltaSummary,
} from '../types/fortnite';
import { FriendDuelModal } from './FriendDuelModal';
import { VbuckIcon } from './VbuckIcon';
import { exportAccountPassportPng } from '../utils/passportExporter';
import { getCosmeticSmallThumb } from '../utils/rarityVisuals';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';

const STAGGER_CLS = [
  'animate-stagger-1',
  'animate-stagger-2',
  'animate-stagger-3',
  'animate-stagger-4',
] as const;

interface CareerRankedTabProps {
  lang: Language;
  dashboard: EpicFullDashboard | null;
  loading: boolean;
  lockerItems: CosmeticItem[];
  sessionBaseline?: SessionDeltaSummary | null;
  onResetSessionBaseline?: () => void;
  onNotifyToast?: (kind: 'ok' | 'err', text: string) => void;
  initialDuelFriend?: EpicFriendItem | null;
  onConsumedDuelFriend?: () => void;
  onRefreshDashboard: () => void;
  onOpenEpicLogin: () => void;
  onEquipActiveLobbyToStudio: () => void;
}

function evalTier(kd: number, wr: number): { label: string; color: string; bg: string } {
  if (kd >= 3.0 || wr >= 14) {
    return { label: 'INSANE', color: '#FF6E00', bg: 'rgba(255, 110, 0, 0.18)' };
  }
  if (kd >= 1.6 || wr >= 7) {
    return { label: 'GOOD', color: '#00E676', bg: 'rgba(0, 230, 118, 0.16)' };
  }
  if (kd >= 0.9 || wr >= 3) {
    return { label: 'AVERAGE', color: '#FFAB00', bg: 'rgba(255, 171, 0, 0.16)' };
  }
  return { label: 'CASUAL', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)' };
}

export const CareerRankedTab = memo(function CareerRankedTab({
  lang,
  dashboard,
  loading,
  lockerItems,
  sessionBaseline,
  onResetSessionBaseline,
  onNotifyToast,
  initialDuelFriend,
  onConsumedDuelFriend,
  onRefreshDashboard,
  onOpenEpicLogin,
  onEquipActiveLobbyToStudio,
}: CareerRankedTabProps) {
  const [selectedStatMode, setSelectedStatMode] = useState<string>('all');
  const [friendSearch, setFriendSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const [copyingPassport, setCopyingPassport] = useState(false);
  const [duelTarget, setDuelTarget] = useState<{ accountId?: string; displayName?: string } | null>(
    null
  );

  const animAccountLvl = useAnimatedNumber(dashboard?.accountLevel ?? 0);
  const animValuation = useAnimatedNumber(dashboard?.valuation.totalVbucksValue ?? 0);
  const animCrownedWins = useAnimatedNumber(dashboard?.crownedWins ?? 0);

  const ru = lang === 'ru';

  useEffect(() => {
    if (!initialDuelFriend) return;
    setDuelTarget({
      accountId: initialDuelFriend.accountId,
      displayName: initialDuelFriend.displayName,
    });
    onConsumedDuelFriend?.();
  }, [initialDuelFriend, onConsumedDuelFriend]);

  const itemById = useMemo(() => {
    const m = new Map<string, CosmeticItem>();
    for (const c of lockerItems) m.set(c.id, c);
    return m;
  }, [lockerItems]);

  if (!dashboard && loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#00E5FF]" />
        <span className="font-display text-xs uppercase tracking-wider">
          {ru ? 'Синхронизация рангов, корон и статистики Epic...' : 'Loading Ranked, Crowns & Career telemetry...'}
        </span>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center animate-stitch-enter">
        <div className="w-14 h-14 rounded-2xl bg-[#FF7B1C]/20 border border-[#FF7B1C]/50 flex items-center justify-center">
          <Trophy className="w-7 h-7 text-[#FF7B1C]" />
        </div>
        <div className="max-w-md space-y-1">
          <h2 className="font-display text-lg font-bold uppercase text-white">
            {ru ? 'ПРОФИЛЬ, РАНГИ И СТОИМОСТЬ АККАУНТА' : 'CAREER, RANKED & LOCKER VALUATION'}
          </h2>
          <p className="text-xs text-slate-400">
            {ru
              ? 'Войди через Epic Games, чтобы увидеть свои ранги Habanero (BR / Zero Build / Reload), Короны побед, K/D, историю сезонов, друзей и оценку стоимости шкафчика в V-Bucks.'
              : 'Sign in with Epic Games to view live Habanero Ranks, Victory Crowns, K/D, Past Seasons, Friends, and total Locker V-Bucks value.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEpicLogin}
          className="btn-shimmer px-5 py-2.5 rounded-lg bg-[#FF7B1C] text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          {ru ? 'ВОЙТИ В EPIC GAMES' : 'SIGN IN WITH EPIC'}
        </button>
      </div>
    );
  }

  const activeSkin = dashboard.activeLoadout.outfitId
    ? itemById.get(dashboard.activeLoadout.outfitId) ?? null
    : lockerItems.find((i) => i.itemType === 'outfit') ?? null;

  const activeModeStat =
    dashboard.brStats.find((s) => s.modeId === selectedStatMode) ?? dashboard.brStats[0] ?? null;

  const tierBadge = activeModeStat ? evalTier(activeModeStat.kd, activeModeStat.winrate) : null;

  const filteredFriends = friendSearch.trim()
    ? dashboard.friends.filter((f) =>
        f.displayName.toLowerCase().includes(friendSearch.trim().toLowerCase())
      )
    : dashboard.friends;

  const handleExportPassport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportAccountPassportPng(dashboard, activeSkin, 'download');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPassport = async () => {
    if (copyingPassport) return;
    setCopyingPassport(true);
    try {
      await exportAccountPassportPng(dashboard, activeSkin, 'clipboard');
      onNotifyToast?.(
        'ok',
        ru
          ? 'Паспорт 1080p скопирован в буфер обмена (Ctrl+V)!'
          : '1080p Passport copied to clipboard!'
      );
    } catch (e) {
      onNotifyToast?.('err', String(e));
    } finally {
      setCopyingPassport(false);
    }
  };

  const sessionStats =
    sessionBaseline && sessionBaseline.accountId === dashboard.accountId
      ? (() => {
          const overallStat =
            dashboard.brStats.find((s) => s.modeId === 'all') ?? dashboard.brStats[0] ?? null;
          const dMatches = Math.max(0, (overallStat?.matches ?? 0) - sessionBaseline.matches);
          const dWins = Math.max(0, (overallStat?.wins ?? 0) - sessionBaseline.wins);
          const dKills = Math.max(0, (overallStat?.kills ?? 0) - sessionBaseline.kills);
          const dDeaths = Math.max(0, (overallStat?.deaths ?? 0) - sessionBaseline.deaths);
          const sessionKd =
            dMatches > 0 ? (dDeaths > 0 ? (dKills / dDeaths).toFixed(2) : dKills.toFixed(2)) : '—';
          const dLevels = Math.max(0, dashboard.seasonLevel - sessionBaseline.seasonLevel);
          const rankDeltas = dashboard.rankedTracks
            .map((tr) => {
              const prev = sessionBaseline.rankedProgressByTrack[tr.trackId];
              if (!prev) return null;
              if (prev.division === tr.division && prev.progressPct === tr.progressPct) return null;
              const diffPct = tr.progressPct - prev.progressPct;
              const divChanged = tr.division !== prev.division;
              return {
                trackId: tr.trackId,
                mode: ru ? tr.modeRu : tr.modeEn,
                color: tr.divisionColor,
                text: divChanged
                  ? `${ru ? tr.divisionNameRu : tr.divisionNameEn} (${tr.progressPct}%)`
                  : `${diffPct >= 0 ? '+' : ''}${diffPct}%`,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
          return {
            startedClock: new Date(sessionBaseline.startedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            dMatches,
            dWins,
            dKills,
            sessionKd,
            dLevels,
            rankDeltas,
          };
        })()
      : null;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3.5 animate-stitch-enter">
      {/* TOP HERO PLAYER IDENTITY + LOCKER VALUE CARD */}
      <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {/* Avatar from live Lobby Loadout */}
          <div className="relative w-20 h-20 rounded-xl bg-[#10131A] border-2 border-[#FF7B1C]/75 overflow-hidden shrink-0 flex items-center justify-center">
            {activeSkin ? (
              <img
                src={getCosmeticSmallThumb(activeSkin)}
                alt={activeSkin.name}
                decoding="async"
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <Shield className="w-8 h-8 text-[#FF7B1C]" />
            )}
            <div className="absolute bottom-0 inset-x-0 bg-[#0B0E14]/90 text-[10px] font-mono font-bold text-center text-[#FF7B1C] py-0.5">
              LVL {dashboard.seasonLevel}
            </div>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl font-bold uppercase text-white truncate">
                {dashboard.displayName}
              </h2>
              {dashboard.bookPurchased && (
                <span className="px-2 py-0.5 rounded bg-[#FF7B1C] text-[#0B0D11] font-display text-[10px] font-bold uppercase">
                  {ru ? 'БОЕВОЙ ПРОПУСК АКТИВЕН' : 'BATTLE PASS VIP'}
                </span>
              )}
              {dashboard.hasVictoryCrown && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-amber-200 font-display text-[10px] font-bold uppercase">
                  <Crown className="w-3 h-3 text-amber-400" />
                  {ru ? 'КОРОНА В ИНВЕНТАРЕ' : 'HOLDING CROWN'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 flex-wrap text-xs text-slate-300 font-mono">
              <span>
                {ru ? 'Уровень аккаунта:' : 'Account Lvl:'}{' '}
                <b className="text-[#00E5FF] tabular-nums">{animAccountLvl.toLocaleString()}</b>
              </span>
              <span>•</span>
              <span>
                {ru ? 'Побед с короной:' : 'Crowned Wins:'}{' '}
                <b className="text-amber-300 tabular-nums">{animCrownedWins}</b>
              </span>
              <span>•</span>
              <span>
                {ru ? 'Боевые звёзды:' : 'Battle Stars:'}{' '}
                <b className="text-white">{dashboard.battlestars} ★</b>
              </span>
              {dashboard.superchargedXp > 0 && (
                <>
                  <span>•</span>
                  <span className="text-[#00E676]">
                    ⚡ Supercharged XP: +{dashboard.superchargedXp.toLocaleString()}
                  </span>
                </>
              )}
            </div>

            {activeSkin && (
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[11px] text-slate-400">
                  {ru ? 'Сейчас надето в лобби:' : 'Equipped in Lobby:'}{' '}
                  <b className="text-white">{activeSkin.name}</b>
                </span>
                <button
                  type="button"
                  onClick={onEquipActiveLobbyToStudio}
                  className="px-2 py-0.5 rounded bg-[#10131A] border border-[#00E5FF]/45 text-[10px] font-display font-bold uppercase text-[#00E5FF] hover:bg-[#00E5FF]/15 cursor-pointer"
                >
                  {ru ? 'ОТКРЫТЬ В ШКАФЧИКЕ →' : 'LOAD IN STUDIO →'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Locker Valuation + Passport Export */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="rounded-xl bg-[#10131A] border border-[#00E5FF]/40 px-4 py-2.5">
            <div className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {ru ? 'ОЦЕНКА СТОИМОСТИ ШКАФЧИКА' : 'EST. LOCKER SHOP VALUE'}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <VbuckIcon className="w-5 h-5" />
              <span className="font-mono text-xl font-bold text-[#00E5FF] tabular-nums">
                {animValuation.toLocaleString()}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {dashboard.valuation.shopItemsCount} {ru ? 'шоп' : 'shop'} +{' '}
              <span className="text-amber-300 font-semibold">
                {dashboard.valuation.exclusiveItemsCount} {ru ? 'эксклюзивов БП' : 'exclusives'}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleExportPassport()}
                disabled={exporting}
                className="btn-shimmer inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF7B1C] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
              >
                {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {ru ? 'ПАСПОРТ PNG' : 'PASSPORT PNG'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPassport()}
                disabled={copyingPassport}
                title={ru ? 'Скопировать паспорт в буфер обмена (Ctrl+V)' : 'Copy 1080p passport PNG to clipboard'}
                className="btn-shimmer inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#10131A] border border-[#00E5FF]/55 text-[#00E5FF] hover:bg-[#00E5FF]/15 font-display text-xs font-bold uppercase cursor-pointer"
              >
                {copyingPassport ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ClipboardCopy className="w-3.5 h-3.5" />
                )}
                {ru ? 'В БУФЕР' : 'COPY PNG'}
              </button>
            </div>
            <button
              type="button"
              onClick={onRefreshDashboard}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] hover:border-[#3B465C] text-xs font-display font-bold uppercase text-slate-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#00E5FF]' : ''}`} />
              {ru ? 'ОБНОВИТЬ' : 'REFRESH'}
            </button>
          </div>
        </div>
      </div>

      {/* LIVE SESSION DELTA TRACKER */}
      {sessionStats && (
        <div className="rounded-xl bg-[#161B24] border border-[#00E676]/40 px-4 py-3 space-y-2.5 animate-stagger-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-radar-ping absolute inline-flex h-full w-full rounded-full bg-[#00E676] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00E676]" />
              </span>
              <Activity className="w-4 h-4 text-[#00E676]" />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                {ru ? 'СЕССИЯ ЗА СЕГОДНЯ' : 'TODAY LIVE SESSION DELTA'}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#10131A] border border-[#283040] font-mono text-[10px] text-slate-400">
                {ru ? 'Старт' : 'Since'} {sessionStats.startedClock}
              </span>
            </div>

            {onResetSessionBaseline && (
              <button
                type="button"
                onClick={onResetSessionBaseline}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10131A] border border-[#283040] hover:border-[#00E676]/55 text-[10px] font-display font-bold uppercase text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-[#00E676]" />
                {ru ? 'Сбросить' : 'Reset'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              {
                lbl: ru ? 'МАТЧЕЙ' : 'MATCHES',
                val: `+${sessionStats.dMatches}`,
                col: '#94A3B8',
              },
              {
                lbl: ru ? 'ПОБЕД' : 'WINS',
                val: `+${sessionStats.dWins}`,
                col: '#FF7B1C',
              },
              {
                lbl: ru ? 'УСТРАНЕНИЙ' : 'KILLS',
                val: `+${sessionStats.dKills}`,
                col: '#00E676',
              },
              {
                lbl: 'SESSION K/D',
                val: sessionStats.sessionKd,
                col: '#00E5FF',
              },
              {
                lbl: ru ? 'УРОВНЕЙ БП' : 'BP LEVELS',
                val: `+${sessionStats.dLevels}`,
                col: '#EC4899',
              },
            ].map((chip, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-[#10131A] border border-[#283040] px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-display text-[10px] font-bold uppercase text-slate-400">
                  {chip.lbl}
                </span>
                <span className="font-mono text-sm font-bold tabular-nums" style={{ color: chip.col }}>
                  {chip.val}
                </span>
              </div>
            ))}
          </div>

          {sessionStats.rankDeltas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {sessionStats.rankDeltas.map((rd) => (
                <span
                  key={rd.trackId}
                  className="px-2 py-0.5 rounded bg-[#10131A] border border-[#283040] font-mono text-[10px] font-bold"
                  style={{ color: rd.color }}
                >
                  {rd.mode}: {rd.text}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* HABANERO RANKED PROGRESSION ROW */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#FF7B1C]" />
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-white">
            {ru ? 'РЕЙТИНГОВЫЕ РЕЖИМЫ (HABANERO RANKED)' : 'RANKED PROGRESSION (HABANERO)'}
          </h3>
        </div>

        {dashboard.rankedTracks.length === 0 ? (
          <div className="rounded-xl bg-[#10131A] border border-[#283040] p-4 text-xs text-slate-400">
            {ru
              ? 'В этом сезоне калибровка в Ranked ещё не пройдена (или нет сыгранных рейтинговых матчей).'
              : 'No active Ranked placements recorded yet this season.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {dashboard.rankedTracks.map((tr, idx) => {
              const circ = 2 * Math.PI * 20;
              const offset = circ - (tr.progressPct / 100) * circ;
              return (
                <div
                  key={tr.trackId}
                  className={`rounded-xl bg-[#161B24] border border-[#283040] p-3.5 flex items-center justify-between gap-3 stitch-card-lift ${STAGGER_CLS[idx % 4]}`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                      {ru ? tr.modeRu : tr.modeEn}
                    </div>
                    <div
                      className="font-display text-base font-bold uppercase truncate"
                      style={{ color: tr.divisionColor }}
                    >
                      {ru ? tr.divisionNameRu : tr.divisionNameEn}
                    </div>
                    <div className="text-[11px] font-mono text-slate-300">
                      {tr.playerRanking
                        ? `Unreal #${tr.playerRanking.toLocaleString()}`
                        : `${tr.progressPct}% ${ru ? 'до след. ранга' : 'to next rank'}`}
                    </div>
                  </div>

                  {/* Animated Stitch SVG Rank Gauge */}
                  <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                    <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                      <circle cx="24" cy="24" r="20" fill="none" stroke="#283040" strokeWidth="4" />
                      <circle
                        cx="24"
                        cy="24"
                        r="20"
                        fill="none"
                        stroke={tr.divisionColor}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                        style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                      />
                    </svg>
                    <span className="absolute text-[10px] font-mono font-bold text-white">
                      {tr.progressPct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MIDDLE 2-COLUMN: COMBAT STATS + PAST SEASONS / FRIENDS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Combat Stats (7 cols) */}
        <div className="lg:col-span-7 rounded-xl bg-[#161B24] border border-[#283040] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Swords className="w-4 h-4 text-[#00E5FF]" />
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-white">
                {ru ? 'БОЕВАЯ СТАТИСТИКА АККАУНТА' : 'LIFETIME COMBAT TELEMETRY'}
              </h3>
              {tierBadge && (
                <span
                  className="px-2 py-0.5 rounded font-mono text-[10px] font-bold"
                  style={{
                    color: tierBadge.color,
                    backgroundColor: tierBadge.bg,
                    border: `1px solid ${tierBadge.color}66`,
                  }}
                >
                  <Flame className="w-2.5 h-2.5 inline mr-0.5" />
                  {tierBadge.label}
                </span>
              )}
            </div>

            {dashboard.brStats.length > 0 && (
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#10131A] border border-[#283040]">
                {dashboard.brStats.map((st) => (
                  <button
                    key={st.modeId}
                    type="button"
                    onClick={() => setSelectedStatMode(st.modeId)}
                    className={`px-2 py-1 rounded font-display text-[10px] font-bold uppercase cursor-pointer ${
                      selectedStatMode === st.modeId
                        ? 'bg-[#00E5FF] text-[#0B0D11]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ru ? st.labelRu : st.labelEn}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeModeStat ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                {
                  lbl: ru ? 'КОРОЛЕВСКИХ ПОБЕД' : 'VICTORY ROYALES',
                  val: activeModeStat.wins.toLocaleString(),
                  col: '#FF7B1C',
                },
                {
                  lbl: 'K/D RATIO',
                  val: activeModeStat.kd.toFixed(2),
                  col: '#00E676',
                },
                {
                  lbl: 'WINRATE %',
                  val: `${activeModeStat.winrate}%`,
                  col: '#00E5FF',
                },
                {
                  lbl: ru ? 'УСТРАНЕНИЙ' : 'ELIMINATIONS',
                  val: activeModeStat.kills.toLocaleString(),
                  col: '#F0F3F8',
                },
                {
                  lbl: ru ? 'МАТЧЕЙ СЫГРАНО' : 'MATCHES PLAYED',
                  val: activeModeStat.matches.toLocaleString(),
                  col: '#94A3B8',
                },
                {
                  lbl: ru ? 'ВРЕМЯ В БОЮ' : 'HOURS PLAYED',
                  val: `${activeModeStat.hoursPlayed.toLocaleString()} ${ru ? 'ч' : 'h'}`,
                  col: '#EC4899',
                },
              ].map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg bg-[#10131A] border border-[#283040] p-3 flex flex-col justify-between stitch-card-lift ${STAGGER_CLS[idx % 4]}`}
                >
                  <span className="font-display text-[10px] font-bold uppercase text-slate-400">
                    {m.lbl}
                  </span>
                  <span
                    className="font-mono text-xl font-bold tabular-nums mt-1"
                    style={{ color: m.col }}
                  >
                    {m.val}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-slate-400">
              {ru
                ? 'Статистика матчей скрыта настройками приватности в Fortnite (Настройки → Учётная запись → Открытая статистика карьеры).'
                : 'Career leaderboard stats are hidden in Fortnite privacy settings.'}
            </div>
          )}

          {/* Past Seasons History Table */}
          {dashboard.pastSeasons.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#FF7B1C]" />
                  {ru ? 'ИСТОРИЯ ПРОШЛЫХ СЕЗОНОВ' : 'PAST SEASONS HISTORY'} ({dashboard.pastSeasons.length})
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-[#283040] bg-[#10131A]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#161B24] text-[10px] font-display uppercase text-slate-400">
                    <tr>
                      <th className="py-2 px-3">{ru ? 'Сезон' : 'Season'}</th>
                      <th className="py-2 px-3">{ru ? 'Уровень' : 'Level'}</th>
                      <th className="py-2 px-3">{ru ? 'Победы' : 'Wins'}</th>
                      <th className="py-2 px-3">{ru ? 'БП' : 'Battle Pass'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#283040]/60 font-mono">
                    {dashboard.pastSeasons.map((ps) => (
                      <tr key={ps.seasonNumber} className="hover:bg-[#161B24]/60">
                        <td className="py-1.5 px-3 font-bold text-white">#{ps.seasonNumber}</td>
                        <td className="py-1.5 px-3 text-[#00E5FF]">LVL {ps.seasonLevel}</td>
                        <td className="py-1.5 px-3 text-amber-300">{ps.numWins} 🏆</td>
                        <td className="py-1.5 px-3">
                          {ps.purchasedVip ? (
                            <span className="text-[#00E676]">VIP</span>
                          ) : (
                            <span className="text-slate-500">Free</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Friends + Game Presets Column (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3.5">
          {/* In-Game Fortnite Locker Presets */}
          {dashboard.gamePresets.length > 0 && (
            <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#00E5FF]" />
                  {ru ? 'ПРЕСЕТЫ ИЗ ИГРЫ FORTNITE' : 'IN-GAME SAVED PRESETS'} ({dashboard.gamePresets.length})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {dashboard.gamePresets.map((pr, idx) => {
                  const sk = pr.outfitId ? itemById.get(pr.outfitId) : null;
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-2 rounded-lg bg-[#10131A] border border-[#283040]"
                    >
                      {sk ? (
                        <img
                          src={getCosmeticSmallThumb(sk)}
                          alt={sk.name}
                          decoding="async"
                          className="w-9 h-9 rounded object-contain bg-[#161B24] shrink-0"
                        />
                      ) : (
                        <Clock className="w-5 h-5 text-slate-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-display text-[11px] font-bold uppercase text-white truncate">
                          {pr.presetName}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {sk ? sk.name : pr.outfitId ?? '—'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Epic Friends Card */}
          <div className="flex-1 rounded-xl bg-[#161B24] border border-[#283040] p-4 flex flex-col gap-2.5 min-h-[220px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#00E676]" />
                {ru ? 'ДРУЗЬЯ EPIC GAMES' : 'EPIC FRIENDS'} ({dashboard.friendsTotal})
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const nick = friendSearch.trim();
                if (!nick) return;
                setDuelTarget({ displayName: nick });
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder={ru ? 'Ник друга или игрока Epic...' : 'Search friend or lookup player...'}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
              <button
                type="submit"
                disabled={!friendSearch.trim()}
                title={ru ? 'Дуэль статистики с любым игроком Epic Games' : 'Compare stats with any Epic player'}
                className="btn-shimmer shrink-0 px-2.5 py-1.5 rounded-lg bg-[#FF7B1C] disabled:opacity-45 text-[#0B0D11] font-display text-[11px] font-bold uppercase cursor-pointer"
              >
                ⚔️ VS
              </button>
            </form>

            <div className="flex-1 max-h-60 overflow-y-auto space-y-1 pr-1">
              {filteredFriends.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  {ru ? 'Друзья не найдены — нажми «⚔️ VS» для поиска по любому нику!' : 'No friends match — click VS to lookup any Epic nick!'}
                </div>
              ) : (
                filteredFriends.map((fr) => (
                  <div
                    key={fr.accountId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] hover:border-[#00E5FF]/40 transition-colors"
                  >
                    <span className="font-display text-xs font-semibold text-white truncate">
                      {fr.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDuelTarget({ accountId: fr.accountId, displayName: fr.displayName })
                      }
                      className="shrink-0 px-2 py-0.5 rounded bg-[#FF7B1C]/15 border border-[#FF7B1C]/50 hover:bg-[#FF7B1C] hover:text-[#0B0D11] text-[#FF7B1C] font-display text-[10px] font-bold uppercase transition-colors cursor-pointer"
                    >
                      ⚔️ VS
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {duelTarget && (
        <FriendDuelModal
          me={dashboard}
          targetAccountId={duelTarget.accountId}
          targetDisplayName={duelTarget.displayName}
          lang={lang}
          onClose={() => setDuelTarget(null)}
        />
      )}
    </div>
  );
});

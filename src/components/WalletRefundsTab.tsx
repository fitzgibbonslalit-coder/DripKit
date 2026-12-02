import { memo, useState } from 'react';
import {
  Check,
  Gift,
  HeartHandshake,
  Loader2,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { EpicFullDashboard, Language } from '../types/fortnite';
import { setSupportACreator } from '../utils/tauriBridge';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';
import { VbuckIcon } from './VbuckIcon';

interface WalletRefundsTabProps {
  lang: Language;
  dashboard: EpicFullDashboard | null;
  loading: boolean;
  onRefreshDashboard: () => void;
  onOpenEpicLogin: () => void;
}

export const WalletRefundsTab = memo(function WalletRefundsTab({
  lang,
  dashboard,
  loading,
  onRefreshDashboard,
  onOpenEpicLogin,
}: WalletRefundsTabProps) {
  const [sacInput, setSacInput] = useState('');
  const [sacSaving, setSacSaving] = useState(false);
  const [sacFeedback, setSacFeedback] = useState<string | null>(null);
  const animVbucks = useAnimatedNumber(dashboard?.vbucksTotal ?? 0);

  const ru = lang === 'ru';

  if (!dashboard && loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#00E5FF]" />
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center animate-stitch-enter">
        <Wallet className="w-12 h-12 text-[#00E5FF]" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          {ru ? 'КОШЕЛЁК V-BUCKS, ВОЗВРАТЫ И STW' : 'V-BUCKS WALLET, REFUNDS & STW'}
        </h2>
        <button
          type="button"
          onClick={onOpenEpicLogin}
          className="btn-shimmer px-5 py-2.5 rounded-lg bg-[#FF7B1C] text-[#0B0D11] font-display text-xs font-bold uppercase flex items-center gap-2 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          {ru ? 'ВОЙТИ В EPIC GAMES' : 'SIGN IN WITH EPIC'}
        </button>
      </div>
    );
  }

  const handleApplySac = async () => {
    if (sacSaving) return;
    setSacSaving(true);
    setSacFeedback(null);
    try {
      const applied = await setSupportACreator(sacInput);
      setSacFeedback(
        applied
          ? ru
            ? `✓ Код автора «${applied}» установлен в Fortnite!`
            : `✓ Creator code "${applied}" applied!`
          : ru
            ? '✓ Код автора очищен'
            : '✓ Creator code cleared'
      );
      onRefreshDashboard();
    } catch (e) {
      setSacFeedback(String(e));
    } finally {
      setSacSaving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3.5 animate-stitch-enter">
      {/* TOP 4 WALLET / REFUND / GIFTS / STW CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* V-Bucks Balance + Platform Breakdown */}
        <div className="rounded-xl bg-[#161B24] border border-[#00E5FF]/45 p-4 flex flex-col justify-between stitch-card-lift animate-stagger-1">
          <div>
            <div className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {ru ? 'БАЛАНС КОШЕЛЬКА' : 'TOTAL V-BUCKS'}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <VbuckIcon className="w-6 h-6" />
              <span className="font-mono text-2xl font-bold text-white tabular-nums">
                {animVbucks.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-[#283040] space-y-1">
            {dashboard.vbucksBreakdown.length === 0 ? (
              <span className="text-[11px] text-slate-500">0 V-Bucks</span>
            ) : (
              dashboard.vbucksBreakdown.map((b, i) => (
                <div key={i} className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-400">
                    {b.platform} ({b.source.replace('Mtx', '')})
                  </span>
                  <span className="text-[#00E5FF] font-bold">{b.amount.toLocaleString()} V</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Refund Tickets */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 flex flex-col justify-between stitch-card-lift animate-stagger-2">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {ru ? 'БИЛЕТЫ ВОЗВРАТА' : 'REFUND TICKETS'}
              </span>
              <Ticket className="w-4 h-4 text-[#FF7B1C]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#FF7B1C] mt-1">
              {dashboard.refundCredits} / 3
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-[#283040] text-[11px] text-slate-400">
            <div>
              {ru ? 'Использовано за всё время:' : 'Total refunds used:'}{' '}
              <b className="text-white font-mono">{dashboard.refundsUsed}</b>
            </div>
            {dashboard.nextRefundDate && dashboard.refundCredits < 3 && (
              <div className="text-[10px] text-slate-500 truncate mt-0.5">
                {ru ? 'Отсчёт токена:' : 'Ref:'} {dashboard.nextRefundDate.slice(0, 10)}
              </div>
            )}
          </div>
        </div>

        {/* Daily Gifts */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 flex flex-col justify-between stitch-card-lift animate-stagger-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {ru ? 'ЛИМИТ ПОДАРКОВ СЕГОДНЯ' : 'DAILY GIFTS LEFT'}
              </span>
              <Gift className="w-4 h-4 text-[#EC4899]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#EC4899] mt-1">
              {dashboard.dailyGiftsRemaining} / 5
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-[#283040] flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {ru ? 'Отправлено:' : 'Sent:'}{' '}
              <b className="text-white font-mono">{dashboard.giftsSentTotal}</b>
            </span>
            <span>
              {ru ? 'Получено:' : 'Received:'}{' '}
              <b className="text-[#00E676] font-mono">{dashboard.giftsReceivedTotal}</b>
            </span>
          </div>
        </div>

        {/* Save the World (STW Founder V-Bucks) */}
        <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 flex flex-col justify-between stitch-card-lift animate-stagger-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {ru ? 'СРАЖЕНИЕ С БУРЕЙ (ПВЕ)' : 'SAVE THE WORLD (PVE)'}
              </span>
              <ShieldCheck className="w-4 h-4 text-[#00E676]" />
            </div>
            <div className="font-display text-base font-bold uppercase mt-1 text-white">
              {dashboard.stwFounder
                ? ru
                  ? '★ ОСНОВАТЕЛЬ (V-BUCKS)'
                  : '★ FOUNDER EDITION'
                : dashboard.stwOwned
                  ? ru
                    ? 'ПВЕ АКТИВНО'
                    : 'STW OWNED'
                  : ru
                    ? 'НЕТ КАМПАНИИ STW'
                    : 'NOT OWNED'}
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-[#283040] space-y-1">
            {dashboard.stwDailyQuests.length > 0 ? (
              dashboard.stwDailyQuests.slice(0, 3).map((q, idx) => (
                <div key={idx} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300 truncate capitalize">{q.name}</span>
                  {q.vbucks > 0 && (
                    <span className="font-mono font-bold text-[#00E5FF] shrink-0">+{q.vbucks} V</span>
                  )}
                </div>
              ))
            ) : (
              <span className="text-[11px] text-slate-500">
                {ru ? 'Активных дейликов сейчас нет' : 'No active daily quests'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SUPPORT-A-CREATOR LIVE MANAGER */}
      <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-[#00E5FF]" />
            <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
              {ru ? 'ТЕГ АВТОРА (SUPPORT-A-CREATOR)' : 'SUPPORT-A-CREATOR CODE'}
            </span>
            {dashboard.affiliateSlug ? (
              <span className="px-2 py-0.5 rounded bg-[#00E676]/20 border border-[#00E676]/50 font-mono text-xs font-bold text-[#5CFFAC]">
                {dashboard.affiliateSlug}
              </span>
            ) : (
              <span className="text-xs text-slate-500">{ru ? 'не указан' : 'none set'}</span>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            {ru
              ? 'Установи любой код автора напрямую в свой профиль Fortnite перед покупкой вещей.'
              : 'Set or update your active Fortnite Support-A-Creator slug directly on Epic servers.'}
          </p>
          {sacFeedback && <div className="text-xs text-[#00E5FF] font-semibold pt-0.5">{sacFeedback}</div>}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={sacInput}
            onChange={(e) => setSacInput(e.target.value)}
            placeholder={dashboard.affiliateSlug || (ru ? 'Введи код автора...' : 'Creator code...')}
            className="px-3 py-1.5 rounded-lg bg-[#10131A] border border-[#283040] text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
          />
          <button
            type="button"
            onClick={() => void handleApplySac()}
            disabled={sacSaving}
            className="btn-shimmer px-3.5 py-1.5 rounded-lg bg-[#00E5FF] text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer flex items-center gap-1.5"
          >
            {sacSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {ru ? 'ПРИМЕНИТЬ' : 'APPLY'}
          </button>
        </div>
      </div>

      {/* FULL MTX PURCHASE HISTORY TABLE */}
      <div className="rounded-xl bg-[#161B24] border border-[#283040] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#FF7B1C]" />
            {ru ? 'ИСТОРИЯ ПОКУПОК В МАГАЗИНЕ ЗА V-BUCKS' : 'V-BUCKS ITEM SHOP PURCHASE HISTORY'} (
            {dashboard.purchases.length})
          </span>
        </div>

        {dashboard.purchases.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            {ru ? 'Покупок за V-Bucks в истории профиля пока нет' : 'No V-Bucks purchase records found'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#283040] bg-[#10131A]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#161B24] text-[10px] font-display uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 px-3">{ru ? 'Дата' : 'Date'}</th>
                  <th className="py-2.5 px-3">{ru ? 'Купленные предметы' : 'Items Purchased'}</th>
                  <th className="py-2.5 px-3">{ru ? 'Цена' : 'Paid'}</th>
                  <th className="py-2.5 px-3">{ru ? 'Статус возврата' : 'Refund Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#283040]/60">
                {dashboard.purchases.map((p, idx) => (
                  <tr key={p.purchaseId || idx} className="hover:bg-[#161B24]/60">
                    <td className="py-2 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {p.purchaseDate ? p.purchaseDate.slice(0, 10) : '—'}
                    </td>
                    <td className="py-2 px-3 font-display font-bold text-white">
                      {p.lootNames.length > 0 ? p.lootNames.join(', ') : p.purchaseId.slice(0, 14)}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-[#00E5FF] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <VbuckIcon className="w-3.5 h-3.5" />
                        {p.totalMtxPaid.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {p.isRefunded ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-display font-bold uppercase">
                          <RotateCcw className="w-3 h-3" />
                          {ru ? 'ВОЗВРАЩЕНО' : 'REFUNDED'}
                        </span>
                      ) : p.freeRefundEligible ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#00E676]/20 border border-[#00E676]/50 text-[#5CFFAC] text-[10px] font-display font-bold uppercase">
                          <Sparkles className="w-3 h-3" />
                          {ru ? 'БЕСПЛАТНАЯ ОТМЕНА' : 'CANCELABLE'}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {dashboard.refundCredits > 0
                            ? ru
                              ? 'По билету (30 дн.)'
                              : 'Ticket window'
                            : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
});

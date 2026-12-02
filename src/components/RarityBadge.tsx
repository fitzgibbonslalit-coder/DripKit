import { Flame, Gem, Sparkles, Clock, Crown } from 'lucide-react';
import type { Language, RarityStats } from '../types/fortnite';
import { t } from '../i18n/translations';

interface RarityBadgeProps {
  stats: RarityStats;
  inShopToday?: boolean;
  isNewPatch?: boolean;
  lang: Language;
  compact?: boolean;
}

export function RarityBadge({
  stats,
  inShopToday = false,
  isNewPatch = false,
  lang,
  compact = false,
}: RarityBadgeProps) {
  const sizeClass = compact ? 'text-[10px] px-1.5 py-0.5 gap-1' : 'text-[11px] px-2 py-0.5 gap-1';

  if (isNewPatch) {
    return (
      <span
        className={`inline-flex items-center rounded-md font-semibold tracking-wide bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 ${sizeClass}`}
      >
        <Sparkles className="w-3 h-3 text-cyan-300 shrink-0" />
        {t(lang, 'badgeNewPatch')}
      </span>
    );
  }

  const days = inShopToday ? stats.returnGapDays : stats.daysSinceLastSeen;

  if (stats.vaultTier === 'debut' && inShopToday) {
    return (
      <span
        className={`inline-flex items-center rounded-md font-semibold tracking-wide bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 ${sizeClass}`}
      >
        <Sparkles className="w-3 h-3 text-emerald-300 shrink-0" />
        {t(lang, 'badgeDebut')}
      </span>
    );
  }

  if (stats.vaultTier === 'og_return' || days >= 365) {
    return (
      <span
        className={`inline-flex items-center rounded-md font-bold tabular-nums bg-gradient-to-r from-amber-500/25 to-rose-500/25 text-amber-200 border border-amber-400/50 ${sizeClass}`}
      >
        <Flame className="w-3 h-3 text-amber-400 shrink-0" />
        {days}
        {t(lang, 'badgeOgVault')}
      </span>
    );
  }

  if (stats.vaultTier === 'rare_return' || days >= 150) {
    return (
      <span
        className={`inline-flex items-center rounded-md font-semibold tabular-nums bg-violet-500/22 text-violet-200 border border-violet-400/45 ${sizeClass}`}
      >
        <Gem className="w-3 h-3 text-violet-300 shrink-0" />
        {days}
        {t(lang, 'badgeRareVault')}
      </span>
    );
  }

  if (stats.vaultTier === 'notable' || days >= 60) {
    return (
      <span
        className={`inline-flex items-center rounded-md font-medium tabular-nums bg-sky-500/18 text-sky-200 border border-sky-400/30 ${sizeClass}`}
      >
        <Clock className="w-3 h-3 text-sky-300 shrink-0" />
        {days}
        {t(lang, 'badgeNotableVault')}
      </span>
    );
  }

  if (stats.vaultTier === 'exclusive' || stats.appearances === 0) {
    return (
      <span
        className={`inline-flex items-center rounded-md font-medium bg-amber-500/12 text-amber-200/85 border border-amber-500/25 ${sizeClass}`}
      >
        <Crown className="w-3 h-3 text-amber-400/85 shrink-0" />
        {t(lang, 'badgeExclusive')}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-md font-medium tabular-nums bg-slate-800/80 text-slate-300 border border-slate-700/60 ${sizeClass}`}
    >
      {days > 0 ? `${days}${t(lang, 'daysShort')}` : t(lang, 'badgeRecent')}
    </span>
  );
}

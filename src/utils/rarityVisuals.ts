import type { CosmeticItem, Language, RarityStats } from '../types/fortnite';

export interface RarityTheme {
  gradient: string;
  border: string;
  glow: string;
  text: string;
  dot: string;
}

export interface RarityFilterDef {
  id: string;
  ru: string;
  en: string;
  dot: string;
  rank: number;
}

export const RARITY_FILTER_DEFS: RarityFilterDef[] = [
  { id: 'legendary', ru: 'Легендарный', en: 'Legendary', dot: '#F59E0B', rank: 100 },
  { id: 'icon', ru: 'Звёздная серия', en: 'Icon Series', dot: '#22D3EE', rank: 96 },
  { id: 'marvel', ru: 'Marvel', en: 'Marvel', dot: '#EF4444', rank: 94 },
  { id: 'gaminglegends', ru: 'Легенды видеоигр', en: 'Gaming Legends', dot: '#818CF8', rank: 92 },
  { id: 'starwars', ru: 'Звёздные войны', en: 'Star Wars', dot: '#60A5FA', rank: 90 },
  { id: 'dc', ru: 'DC', en: 'DC Series', dot: '#3B82F6', rank: 88 },
  { id: 'dark', ru: 'Зловещая', en: 'Dark Series', dot: '#D946EF', rank: 85 },
  { id: 'lava', ru: 'Лавовая', en: 'Lava Series', dot: '#F97316', rank: 84 },
  { id: 'frozen', ru: 'Ледяная', en: 'Frozen Series', dot: '#7DD3FC', rank: 83 },
  { id: 'slurp', ru: 'Нектарная', en: 'Slurp Series', dot: '#2DD4BF', rank: 82 },
  { id: 'shadow', ru: 'Призрачная', en: 'Shadow Series', dot: '#CBD5E1', rank: 81 },
  { id: 'epic', ru: 'Эпический', en: 'Epic', dot: '#A855F7', rank: 70 },
  { id: 'rare', ru: 'Редкий', en: 'Rare', dot: '#38BDF8', rank: 50 },
  { id: 'uncommon', ru: 'Необычный', en: 'Uncommon', dot: '#22C55E', rank: 30 },
  { id: 'common', ru: 'Обычный', en: 'Common', dot: '#64748B', rank: 10 },
];

const RARITY_RANK_MAP: Record<string, number> = Object.fromEntries(
  RARITY_FILTER_DEFS.map((d) => [d.id, d.rank])
);

const RARITY_THEMES: Record<string, RarityTheme> = {
  legendary: {
    gradient: 'from-amber-500/25 via-orange-600/10 to-transparent',
    border: 'border-amber-500/35',
    glow: 'shadow-amber-500/15',
    text: 'text-amber-300',
    dot: '#F59E0B',
  },
  epic: {
    gradient: 'from-purple-500/25 via-fuchsia-600/10 to-transparent',
    border: 'border-purple-500/35',
    glow: 'shadow-purple-500/15',
    text: 'text-purple-300',
    dot: '#A855F7',
  },
  rare: {
    gradient: 'from-sky-500/25 via-cyan-600/10 to-transparent',
    border: 'border-sky-500/35',
    glow: 'shadow-sky-500/15',
    text: 'text-sky-300',
    dot: '#38BDF8',
  },
  uncommon: {
    gradient: 'from-emerald-500/25 via-green-600/10 to-transparent',
    border: 'border-emerald-500/30',
    glow: 'shadow-emerald-500/15',
    text: 'text-emerald-300',
    dot: '#22C55E',
  },
  icon: {
    gradient: 'from-cyan-400/30 via-teal-500/12 to-transparent',
    border: 'border-cyan-400/40',
    glow: 'shadow-cyan-400/15',
    text: 'text-cyan-300',
    dot: '#22D3EE',
  },
  marvel: {
    gradient: 'from-red-500/30 via-rose-600/12 to-transparent',
    border: 'border-red-500/40',
    glow: 'shadow-red-500/15',
    text: 'text-red-300',
    dot: '#EF4444',
  },
  starwars: {
    gradient: 'from-blue-500/30 via-indigo-600/12 to-transparent',
    border: 'border-blue-400/40',
    glow: 'shadow-blue-500/15',
    text: 'text-blue-300',
    dot: '#60A5FA',
  },
  gaminglegends: {
    gradient: 'from-indigo-500/30 via-violet-600/15 to-transparent',
    border: 'border-indigo-400/40',
    glow: 'shadow-indigo-500/15',
    text: 'text-indigo-300',
    dot: '#818CF8',
  },
  dc: {
    gradient: 'from-blue-600/30 via-slate-700/15 to-transparent',
    border: 'border-blue-500/40',
    glow: 'shadow-blue-600/15',
    text: 'text-blue-300',
    dot: '#3B82F6',
  },
  dark: {
    gradient: 'from-fuchsia-600/30 via-purple-900/15 to-transparent',
    border: 'border-fuchsia-500/40',
    glow: 'shadow-fuchsia-500/15',
    text: 'text-fuchsia-300',
    dot: '#D946EF',
  },
  lava: {
    gradient: 'from-orange-600/30 via-red-700/15 to-transparent',
    border: 'border-orange-500/40',
    glow: 'shadow-orange-500/15',
    text: 'text-orange-300',
    dot: '#F97316',
  },
  frozen: {
    gradient: 'from-sky-300/25 via-cyan-500/12 to-transparent',
    border: 'border-sky-300/35',
    glow: 'shadow-sky-300/15',
    text: 'text-sky-200',
    dot: '#7DD3FC',
  },
  slurp: {
    gradient: 'from-teal-400/28 via-cyan-500/12 to-transparent',
    border: 'border-teal-400/40',
    glow: 'shadow-teal-400/15',
    text: 'text-teal-300',
    dot: '#2DD4BF',
  },
  shadow: {
    gradient: 'from-slate-400/20 via-slate-700/15 to-transparent',
    border: 'border-slate-400/30',
    glow: 'shadow-slate-400/10',
    text: 'text-slate-200',
    dot: '#94A3B8',
  },
};

const DEFAULT_THEME: RarityTheme = {
  gradient: 'from-slate-500/20 via-slate-700/10 to-transparent',
  border: 'border-slate-500/25',
  glow: 'shadow-slate-500/10',
  text: 'text-slate-300',
  dot: '#64748B',
};

const IS_TAURI = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const IS_WINDOWS =
  typeof navigator !== 'undefined' && /windows/i.test(navigator.userAgent || '');

/** Wraps remote CDN URL into VaultPulse's local NVMe disk-cached protocol (`vpimg://`) */
export function toCachedImgUrl(id: string, rawUrl: string | null | undefined): string {
  if (!rawUrl) return '';
  if (!IS_TAURI || rawUrl.startsWith('vpimg:') || rawUrl.startsWith('data:')) return rawUrl;
  const qs = `id=${encodeURIComponent(id)}&u=${encodeURIComponent(rawUrl)}`;
  return IS_WINDOWS ? `http://vpimg.localhost/icon?${qs}` : `vpimg://localhost/icon?${qs}`;
}

export function normalizeRarityKey(rarity: string): string {
  const key = (rarity || '').toLowerCase().replace(/[^a-z]/g, '');
  if (key.includes('icon')) return 'icon';
  if (key.includes('marvel')) return 'marvel';
  if (key.includes('gaming')) return 'gaminglegends';
  if (key.includes('starwars')) return 'starwars';
  if (key === 'dc' || key.includes('dcseries')) return 'dc';
  if (key.includes('dark')) return 'dark';
  if (key.includes('lava')) return 'lava';
  if (key.includes('frozen')) return 'frozen';
  if (key.includes('slurp')) return 'slurp';
  if (key.includes('shadow')) return 'shadow';
  return RARITY_RANK_MAP[key] !== undefined ? key : 'common';
}

export function getRaritySortRank(rarity: string): number {
  return RARITY_RANK_MAP[normalizeRarityKey(rarity)] ?? 10;
}

export function getRarityLabel(rarityKey: string, lang: Language): string {
  const def = RARITY_FILTER_DEFS.find((d) => d.id === rarityKey);
  if (!def) return rarityKey;
  return lang === 'ru' ? def.ru : def.en;
}

export function getRarityTheme(rarity: string): RarityTheme {
  return RARITY_THEMES[normalizeRarityKey(rarity)] ?? DEFAULT_THEME;
}

/** 128x128 local-cached smallIcon for both grids & sidebars (16x lighter decode than 512x512!) */
export function getCosmeticSmallThumb(item: CosmeticItem): string {
  const raw = item.smallIcon || item.icon || item.featured || '';
  return toCachedImgUrl(item.id, raw);
}

export function getCosmeticThumb(item: CosmeticItem): string {
  const raw = item.smallIcon || item.icon || item.featured || '';
  return toCachedImgUrl(item.id, raw);
}

/** High-res 1024x1024 / 512x512 local-cached render for Hero stage & Modal */
export function getCosmeticHighRes(item: CosmeticItem): string {
  const raw = item.featured || item.icon || item.smallIcon || '';
  return toCachedImgUrl(item.id, raw);
}

/** Raw HTTPS high-res URL for backend Rust canvas fetcher */
export function getCosmeticRawHighRes(item: CosmeticItem): string {
  return item.featured || item.icon || item.smallIcon || '';
}

export function getPaletteSourceUrl(item: CosmeticItem): string {
  return item.smallIcon || item.icon || item.featured || '';
}

/** Compact countdown (updates once per 30s -> 0% idle WebKit CPU!) */
export function formatShopResetCompact(lang: Language, nowMs = Date.now()): string {
  const now = new Date(nowMs);
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextUtcMidnight - nowMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (h === 0 && m < 5) {
    const s = diffSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return lang === 'ru' ? `${h}ч ${String(m).padStart(2, '0')}м` : `${h}h ${String(m).padStart(2, '0')}m`;
}

export function estimateCosmeticVbucks(item: CosmeticItem): number {
  const rk = normalizeRarityKey(item.rarity);
  switch (item.itemType) {
    case 'outfit':
      if (rk === 'legendary') return 2000;
      if (
        ['epic', 'icon', 'marvel', 'gaminglegends', 'starwars', 'dc', 'dark', 'lava', 'frozen', 'slurp', 'shadow'].includes(
          rk
        )
      ) {
        return 1500;
      }
      if (rk === 'rare') return 1200;
      return 800;
    case 'pickaxe':
    case 'glider':
      if (rk === 'legendary') return 1500;
      if (['epic', 'icon', 'marvel', 'gaminglegends', 'starwars', 'dc'].includes(rk)) return 1200;
      if (rk === 'rare') return 800;
      return 500;
    case 'emote':
      if (['icon', 'marvel', 'epic', 'rare'].includes(rk)) return 500;
      return 200;
    case 'wrap':
      return ['epic', 'icon', 'marvel'].includes(rk) ? 500 : 300;
    case 'shoe':
      return 800;
    default:
      return 400;
  }
}

export interface ReturnForecast {
  avgCycleDays: number | null;
  readinessPct: number;
  statusColor: string;
  verdictText: string;
}

export function predictItemReturn(
  stats: RarityStats,
  inShopToday: boolean,
  lang: Language
): ReturnForecast {
  const ru = lang === 'ru';
  if (inShopToday) {
    return {
      avgCycleDays: stats.returnGapDays > 0 ? stats.returnGapDays : null,
      readinessPct: 100,
      statusColor: '#00E676',
      verdictText: ru ? 'Прямо сейчас в Магазине дня!' : 'In Today’s Item Shop right now!',
    };
  }

  if (stats.appearances <= 0 || stats.vaultTier === 'exclusive') {
    return {
      avgCycleDays: null,
      readinessPct: 0,
      statusColor: '#EC4899',
      verdictText: ru
        ? 'Эксклюзив (БП / Отряд / Набор) — в обычную ротацию магазина не выходит.'
        : 'Exclusive item — does not enter regular shop rotation.',
    };
  }

  let avgCycleDays: number | null = null;
  if (stats.recentHistory && stats.recentHistory.length >= 2) {
    const times = stats.recentHistory
      .map((d) => Date.parse(d))
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => b - a);
    const gaps: number[] = [];
    for (let i = 0; i + 1 < times.length; i++) {
      const diff = Math.round((times[i] - times[i + 1]) / 86_400_000);
      if (diff >= 1) gaps.push(diff);
    }
    if (gaps.length > 0) {
      avgCycleDays = Math.max(
        1,
        Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
      );
    }
  }

  if (avgCycleDays === null && stats.firstSeen && stats.lastSeen && stats.appearances > 1) {
    const tFirst = Date.parse(stats.firstSeen);
    const tLast = Date.parse(stats.lastSeen);
    if (Number.isFinite(tFirst) && Number.isFinite(tLast) && tLast > tFirst) {
      avgCycleDays = Math.max(
        1,
        Math.round((tLast - tFirst) / 86_400_000 / Math.max(1, stats.appearances - 1))
      );
    }
  }

  if (avgCycleDays === null && stats.returnGapDays > 0) {
    avgCycleDays = stats.returnGapDays;
  }

  if (avgCycleDays === null || avgCycleDays <= 0) {
    return {
      avgCycleDays: null,
      readinessPct: stats.daysSinceLastSeen > 120 ? 35 : 55,
      statusColor: '#38BDF8',
      verdictText: ru
        ? `Выходил всего 1 раз (${stats.daysSinceLastSeen} дн. назад) — цикл пока не сложился.`
        : `Seen once (${stats.daysSinceLastSeen}d ago) — cycle still unknown.`,
    };
  }

  const ratio = stats.daysSinceLastSeen / avgCycleDays;
  const readinessPct = Math.max(5, Math.min(100, Math.round(ratio * 100)));

  if (stats.daysSinceLastSeen >= 300 || ratio >= 2.2) {
    return {
      avgCycleDays,
      readinessPct: 100,
      statusColor: '#FF7B1C',
      verdictText: ru
        ? `В хранилище (${stats.daysSinceLastSeen} дн. при цикле ~${avgCycleDays} дн.) — редкое возвращение!`
        : `Vaulted (${stats.daysSinceLastSeen}d vs ~${avgCycleDays}d cycle) — rare return window!`,
    };
  }

  if (ratio >= 0.85) {
    return {
      avgCycleDays,
      readinessPct,
      statusColor: '#00E676',
      verdictText: ru
        ? `Высокий шанс скоро! Средний цикл ~${avgCycleDays} дн., прошло ${stats.daysSinceLastSeen} дн.`
        : `Due any day! Typical cycle ~${avgCycleDays}d, ${stats.daysSinceLastSeen}d elapsed.`,
    };
  }

  const daysLeft = Math.max(1, avgCycleDays - stats.daysSinceLastSeen);
  return {
    avgCycleDays,
    readinessPct,
    statusColor: '#00E5FF',
    verdictText: ru
      ? `Ждём примерно через ~${daysLeft} дн. (средний цикл ~${avgCycleDays} дн.).`
      : `Estimated return in ~${daysLeft}d (avg cycle ~${avgCycleDays}d).`,
  };
}

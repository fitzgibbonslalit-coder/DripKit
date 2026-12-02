import type {
  ComboMatchResult,
  CosmeticItem,
  PaletteMap,
  PaletteSwatch,
  ShopItem,
  ShopLockerMatch,
} from '../types/fortnite';

/** O(1) memoization cache so pairwise CIELAB harmony is computed at most once per pair */
const MATCH_MEMO = new Map<string, ComboMatchResult | null>();
const MAX_MATCH_MEMO = 50_000;

/** Euclidean distance in perceptual CIELAB space (CIE76) */
function deltaE(a: PaletteSwatch, b: PaletteSwatch): number {
  const dl = a.l - b.l;
  const da = a.a - b.a;
  const db = a.bLab - b.bLab;
  return Math.sqrt(dl * dl + da * da + db * db);
}

/** Chroma (vividness) in CIELAB */
function chroma(s: PaletteSwatch): number {
  return Math.sqrt(s.a * s.a + s.bLab * s.bLab);
}

/**
 * Computes perceptual harmony (0..99) between a base Outfit and an accessory
 * (Pickaxe, Back Bling, Wrap, Glider, Kicks, Contrail) using CIELAB palettes.
 * Optional `focusHex` locks accent weighting onto a specific swatch chosen by the user.
 */
export function matchCosmetics(
  outfit: CosmeticItem,
  candidate: CosmeticItem,
  palettes: PaletteMap,
  focusHex: string | null = null
): ComboMatchResult | null {
  if (outfit.id === candidate.id) return null;

  const pA = palettes[outfit.id];
  const pB = palettes[candidate.id];

  const normFocus = focusHex ? focusHex.toUpperCase() : '';
  const cacheKey = `${outfit.id}|${candidate.id}|${pA?.[0]?.hex ?? ''}|${pB?.[0]?.hex ?? ''}|${normFocus}`;
  if (MATCH_MEMO.has(cacheKey)) {
    return MATCH_MEMO.get(cacheKey) ?? null;
  }

  const sameSet = Boolean(
    outfit.setName &&
      candidate.setName &&
      outfit.setName.toLowerCase() === candidate.setName.toLowerCase()
  );

  if (!pA?.length || !pB?.length) {
    const fallback: ComboMatchResult | null = sameSet
      ? {
          score: 96,
          sameSet: true,
          reason: 'same_set',
          sharedSwatches: [],
        }
      : null;
    if (MATCH_MEMO.size >= MAX_MATCH_MEMO) MATCH_MEMO.clear();
    MATCH_MEMO.set(cacheKey, fallback);
    return fallback;
  }

  const focusSwatch = normFocus
    ? pA.find((s) => s.hex.toUpperCase() === normFocus) ?? null
    : null;

  let weightedSimBA = 0;
  let totalWeightB = 0;
  const matchedPairs: { dist: number; hexA: string; hexB: string; vivid: boolean }[] = [];

  for (const sb of pB) {
    let bestDist = Infinity;
    let bestSwatch = pA[0];
    for (const sa of pA) {
      const d = deltaE(sa, sb);
      if (d < bestDist) {
        bestDist = d;
        bestSwatch = sa;
      }
    }
    const vividBoost = chroma(sb) > 22 && chroma(bestSwatch) > 22 ? 1.35 : 1.0;
    const w = sb.weight * vividBoost;
    const sim = Math.exp(-Math.pow(bestDist / 38, 1.45));
    weightedSimBA += sim * w;
    totalWeightB += w;
    matchedPairs.push({
      dist: bestDist,
      hexA: bestSwatch.hex,
      hexB: sb.hex,
      vivid: vividBoost > 1.0,
    });
  }

  let weightedSimAB = 0;
  let totalWeightA = 0;
  for (const sa of pA) {
    let bestDist = Infinity;
    for (const sb of pB) {
      const d = deltaE(sa, sb);
      if (d < bestDist) bestDist = d;
    }
    const focusMult = focusSwatch && focusSwatch.hex === sa.hex ? 3.0 : 1.0;
    const vividBoost = chroma(sa) > 24 ? 1.25 : 1.0;
    const w = sa.weight * focusMult * vividBoost;
    const sim = Math.exp(-Math.pow(bestDist / 42, 1.4));
    weightedSimAB += sim * w;
    totalWeightA += w;
  }

  const scoreBA = totalWeightB > 0 ? weightedSimBA / totalWeightB : 0;
  const scoreAB = totalWeightA > 0 ? weightedSimAB / totalWeightA : 0;
  let raw: number;
  if (focusSwatch) {
    let minFocusDist = Infinity;
    for (const sb of pB) {
      const d = deltaE(focusSwatch, sb);
      if (d < minFocusDist) minFocusDist = d;
    }
    const focusSim = Math.exp(-Math.pow(minFocusDist / 32, 1.35));
    raw = scoreBA * 0.4 + scoreAB * 0.25 + focusSim * 0.35;
  } else {
    raw = scoreBA * 0.62 + scoreAB * 0.38;
  }

  matchedPairs.sort((x, y) => x.dist - y.dist);
  const hasStrongAccent = matchedPairs.some((p) => p.vivid && p.dist < 22);
  if (hasStrongAccent) raw += 0.06;
  if (sameSet) raw = Math.max(raw + 0.14, 0.92);

  const score = Math.max(12, Math.min(99, Math.round(raw * 100)));
  const sharedSwatches: [string, string][] = matchedPairs
    .slice(0, 3)
    .map((p) => [p.hexA, p.hexB]);

  const reason: ComboMatchResult['reason'] = sameSet
    ? 'same_set'
    : hasStrongAccent || Boolean(focusSwatch)
      ? 'accent_match'
      : 'palette_harmony';

  const result: ComboMatchResult = {
    score,
    sameSet,
    reason,
    sharedSwatches,
  };

  if (MATCH_MEMO.size >= MAX_MATCH_MEMO) MATCH_MEMO.clear();
  MATCH_MEMO.set(cacheKey, result);
  return result;
}

/**
 * Fallback client-side matcher (used in pure web preview mode when Rust IPC is unavailable).
 * Supports all 6 Fortnite accessory slots including Kicks (`shoe`) and Contrails (`contrail`).
 */
export function computeShopMatchesForLocker(
  shopItems: ShopItem[],
  lockerOutfits: CosmeticItem[],
  ownedIds: Set<string>,
  palettes: PaletteMap
): ShopLockerMatch[] {
  if (lockerOutfits.length === 0) return [];

  const comboTypes = new Set(['backpack', 'pickaxe', 'wrap', 'glider', 'shoe', 'contrail']);
  const results: ShopLockerMatch[] = [];

  for (const shopEntry of shopItems) {
    const item = shopEntry.item;
    if (!comboTypes.has(item.itemType)) continue;
    if (ownedIds.has(item.id)) continue;

    let bestOutfit: CosmeticItem | null = null;
    let bestMatch: ComboMatchResult | null = null;

    for (const outfit of lockerOutfits) {
      const m = matchCosmetics(outfit, item, palettes);
      if (m && (!bestMatch || m.score > bestMatch.score)) {
        bestMatch = m;
        bestOutfit = outfit;
        if (m.score >= 97) break;
      }
    }

    if (bestOutfit && bestMatch && bestMatch.score >= 68) {
      results.push({
        shopItem: shopEntry,
        matchedOutfit: bestOutfit,
        match: bestMatch,
      });
    }
  }

  results.sort((a, b) => b.match.score - a.match.score);
  return results;
}

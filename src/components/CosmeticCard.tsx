import { memo } from 'react';
import { Check, Flame, Heart, Package, Sparkles } from 'lucide-react';
import type { CosmeticItem, Language, PaletteSwatch, ShopItem } from '../types/fortnite';
import { getCosmeticThumb, getRarityTheme } from '../utils/rarityVisuals';
import { RarityBadge } from './RarityBadge';
import { VbuckIcon } from './VbuckIcon';
import { t } from '../i18n/translations';

interface CosmeticCardProps {
  item: CosmeticItem;
  shopEntry?: ShopItem;
  lang: Language;
  price?: number;
  isBundleOnly?: boolean;
  bundleName?: string | null;
  inShopToday?: boolean;
  isNewPatch?: boolean;
  isOwned: boolean;
  isWishlisted: boolean;
  palette?: PaletteSwatch[];
  matchScore?: number;
  matchedOutfitName?: string;
  onSelectItem: (item: CosmeticItem, shopEntry?: ShopItem) => void;
  onToggleOwnedId: (id: string) => void;
  onToggleWishlistId: (id: string) => void;
}

export const CosmeticCard = memo(function CosmeticCard({
  item,
  shopEntry,
  lang,
  price,
  isBundleOnly,
  bundleName,
  inShopToday = false,
  isNewPatch = false,
  isOwned,
  isWishlisted,
  palette,
  matchScore,
  matchedOutfitName,
  onSelectItem,
  onToggleOwnedId,
  onToggleWishlistId,
}: CosmeticCardProps) {
  const theme = getRarityTheme(item.rarity);
  const thumb = getCosmeticThumb(item);
  const fallbackRaw = item.smallIcon || item.icon || item.featured || '';
  const ru = lang === 'ru';

  const evalStyle =
    typeof matchScore === 'number'
      ? matchScore >= 90
        ? 'bg-[#2A1508] text-[#FF9E58] border-[#FF6E00]/75'
        : matchScore >= 78
          ? 'bg-[#092418] text-[#5CFFAC] border-[#00E676]/65'
          : 'bg-[#261B07] text-[#FFD166] border-[#FFAB00]/60'
      : '';

  return (
    <div
      onClick={() => onSelectItem(item, shopEntry)}
      className="group relative w-full h-full flex flex-col rounded-xl bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/70 overflow-hidden cursor-pointer holo-card"
    >
      {/* Fortnite-Style Portrait Tile */}
      <div className={`relative flex-1 min-h-0 w-full bg-gradient-to-b ${theme.gradient} bg-[#131822] overflow-hidden`}>
        {thumb ? (
          <img
            src={thumb}
            alt={item.name}
            decoding="async"
            onError={(e) => {
              if (fallbackRaw && e.currentTarget.src !== fallbackRaw) {
                e.currentTarget.src = fallbackRaw;
              }
            }}
            className="w-full h-full object-contain p-2"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-600">
            <Package className="w-8 h-8" />
          </div>
        )}

        {/* Top-left Vault Rarity & Harmony Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 max-w-[78%] z-10">
          <RarityBadge
            stats={item.rarityStats}
            inShopToday={inShopToday}
            isNewPatch={isNewPatch}
            lang={lang}
            compact
          />
          {typeof matchScore === 'number' && (
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-display font-bold border w-fit tabular-nums ${evalStyle}`}
            >
              {matchScore >= 90 ? (
                <Flame className="w-2.5 h-2.5 text-[#FF7B1C]" />
              ) : (
                <Sparkles className="w-2.5 h-2.5" />
              )}
              {matchScore}%
            </span>
          )}
        </div>

        {/* Top-right Fortnite Favorite (Heart) + Owned Toggle */}
        <div className="absolute top-2 right-2 flex flex-col gap-1 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlistId(item.id);
            }}
            title={isWishlisted ? t(lang, 'inWishlist') : t(lang, 'addToWishlist')}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isWishlisted
                ? 'bg-[#361227] border-[#EC4899]/80 text-pink-200'
                : 'bg-[#0B0E14]/90 border-[#283040] text-slate-400 opacity-0 group-hover:opacity-100 hover:text-pink-300'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-[#EC4899] text-[#EC4899]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleOwnedId(item.id);
            }}
            title={isOwned ? t(lang, 'inLocker') : t(lang, 'addToLocker')}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isOwned
                ? 'bg-[#09291B] border-[#00E676]/75 text-[#5CFFAC]'
                : 'bg-[#0B0E14]/90 border-[#283040] text-slate-400 opacity-0 group-hover:opacity-100 hover:text-[#00E676]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom-left Color Swatches */}
        {palette && palette.length > 0 && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-[#0B0E14]/90 px-1.5 py-0.5 rounded-full border border-[#283040] z-10">
            {palette.slice(0, 4).map((sw, i) => (
              <span
                key={`${item.id}-sw-${i}`}
                className="w-2 h-2 rounded-full border border-white/25"
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>
        )}

        {/* Fortnite "OWNED" Corner Tag when in Item Shop */}
        {inShopToday && isOwned && (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-[#00E676] text-[#0B0D11] font-display text-[9px] font-bold uppercase tracking-wider z-10">
            {ru ? 'КУПЛЕНО' : 'OWNED'}
          </span>
        )}
      </div>

      {/* Iconic Fortnite Rarity Slanted Color Bar */}
      <div className="h-[5px] w-full shrink-0" style={{ backgroundColor: theme.dot }} />

      {/* Fortnite × Stitch Nameplate Footer */}
      <div className="h-[81px] shrink-0 px-2.5 py-2 flex flex-col justify-between bg-[#10131A]">
        <div>
          <div
            className="font-display text-[12px] font-bold uppercase text-[#F0F3F8] leading-tight truncate tracking-wide"
            title={item.name}
          >
            {item.name}
          </div>
          <div className="flex items-center justify-between gap-1 mt-0.5">
            <span className={`text-[10px] font-semibold truncate ${theme.text}`}>
              {item.typeDisplay}
            </span>
            {item.setName && (
              <span className="text-[10px] text-slate-500 truncate max-w-[52%]" title={item.setName}>
                {item.setName}
              </span>
            )}
          </div>
          {matchedOutfitName && (
            <div className="mt-0.5 text-[10px] text-[#00E676] truncate">
              → <span className="font-semibold text-white">{matchedOutfitName}</span>
            </div>
          )}
        </div>

        {typeof price === 'number' && price > 0 ? (
          <div className="flex items-center justify-between pt-1 border-t border-[#283040]/75">
            <span className="text-xs font-mono font-bold tabular-nums text-[#F0F3F8] flex items-center gap-1">
              <VbuckIcon className="w-3.5 h-3.5" />
              {price.toLocaleString()}
            </span>
            {isBundleOnly ? (
              <span className="text-[9px] text-[#FF7B1C] font-display font-bold uppercase truncate max-w-[55%]">
                {ru ? 'НАБОР' : 'BUNDLE'}
              </span>
            ) : bundleName ? (
              <span className="text-[9px] text-slate-400 truncate max-w-[55%]" title={bundleName}>
                + {t(lang, 'alsoInBundle')}
              </span>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center justify-between pt-1 border-t border-[#283040]/60 text-[10px] text-slate-500">
            <span className="truncate">{item.rarityDisplay}</span>
            {item.chapter && (
              <span className="font-mono text-slate-400 shrink-0">
                {ru ? `Гл.${item.chapter}` : `Ch.${item.chapter}`}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

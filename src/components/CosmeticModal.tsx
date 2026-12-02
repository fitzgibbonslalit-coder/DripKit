import { useId, useState } from 'react';
import { Calendar, Check, Copy, Heart, Layers, Loader2, Lock, Palette, ShoppingCart, Sparkles, TrendingUp, X } from 'lucide-react';
import type { CosmeticItem, EpicAccountSummary, Language, PaletteSwatch, ShopItem } from '../types/fortnite';
import { getCosmeticHighRes, getRarityTheme, predictItemReturn, toCachedImgUrl } from '../utils/rarityVisuals';
import { RarityBadge } from './RarityBadge';
import { VbuckIcon } from './VbuckIcon';
import { ModalDialog } from './ui/ModalDialog';
import { t } from '../i18n/translations';

interface CosmeticModalProps {
  item: CosmeticItem;
  shopEntry?: ShopItem;
  palette?: PaletteSwatch[];
  lang: Language;
  isOwned: boolean;
  isWishlisted: boolean;
  epicAccount?: EpicAccountSummary | null;
  unlockedTags?: string[];
  onClose: () => void;
  onToggleOwned: () => void;
  onToggleWishlist: () => void;
  onTryInCombo?: () => void;
  onPurchaseWithVbucks?: (cosmeticId: string, price: number) => Promise<void>;
}

export function CosmeticModal({
  item,
  shopEntry,
  palette,
  lang,
  isOwned,
  isWishlisted,
  epicAccount,
  unlockedTags,
  onClose,
  onToggleOwned,
  onToggleWishlist,
  onTryInCombo,
  onPurchaseWithVbucks,
}: CosmeticModalProps) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [confirmBuy, setConfirmBuy] = useState(false);
  const [buying, setBuying] = useState(false);
  const [buyErr, setBuyErr] = useState<string | null>(null);
  const theme = getRarityTheme(item.rarity);
  const img = previewImg ? toCachedImgUrl(item.id, previewImg) : getCosmeticHighRes(item);
  const stats = item.rarityStats;
  const inShop = Boolean(shopEntry);
  const canEquip3d = ['outfit', 'backpack', 'pickaxe', 'wrap', 'glider', 'shoe', 'contrail'].includes(item.itemType);
  const forecast = predictItemReturn(stats, inShop, lang);
  const ru = lang === 'ru';
  const canBuyDirect =
    Boolean(epicAccount && onPurchaseWithVbucks && shopEntry && shopEntry.finalPrice > 0 && !shopEntry.isBundleOnly && !isOwned);

  const titleId = useId();

  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {});
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1200);
  };

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-2xl" onClose={onClose}>
      <div
        className={`relative w-full rounded-2xl bg-[#10131A] border ${theme.border} shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={ru ? 'Закрыть' : 'Close'}
          className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-[260px_1fr] overflow-y-auto">
          {/* Left visual preview + Promo Renders */}
          <div
            className={`relative bg-gradient-to-b ${theme.gradient} p-5 flex flex-col items-center justify-between border-b sm:border-b-0 sm:border-r border-slate-800/80`}
          >
            <div className="w-full flex justify-start">
              <RarityBadge stats={stats} inShopToday={inShop} lang={lang} />
            </div>

            {img && (
              <img
                src={img}
                alt={item.name}
                className="w-48 h-48 object-contain my-3 drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
              />
            )}

            {/* Promo render gallery thumbnails */}
            {shopEntry && shopEntry.renderImages.length > 1 && (
              <div className="flex items-center gap-1.5 mb-3 overflow-x-auto max-w-full">
                {shopEntry.renderImages.slice(0, 4).map((rUrl, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPreviewImg(rUrl)}
                    className={`w-10 h-10 rounded-lg border overflow-hidden bg-slate-950/70 shrink-0 cursor-pointer ${
                      previewImg === rUrl ? 'border-cyan-400' : 'border-slate-800'
                    }`}
                  >
                    <img src={rUrl} alt="" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            )}

            <div className="w-full flex flex-col gap-2">
              {shopEntry && shopEntry.finalPrice > 0 && (
                <div className="text-center py-1.5 px-3 rounded-xl bg-slate-950/75 border border-sky-400/30 text-sky-300 font-bold tabular-nums text-sm">
                  {shopEntry.finalPrice.toLocaleString()} V-Bucks
                  {shopEntry.discountAmount > 0 && (
                    <span className="ml-2 text-[11px] line-through text-slate-500">
                      {shopEntry.regularPrice.toLocaleString()}
                    </span>
                  )}
                  {shopEntry.bundleName && (
                    <div className="text-[10px] font-normal text-amber-300 mt-0.5 truncate">
                      {shopEntry.bundleName}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleOwned}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    isOwned
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-emerald-400/50'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  {isOwned ? t(lang, 'inLocker') : t(lang, 'addToLocker')}
                </button>
                <button
                  type="button"
                  onClick={onToggleWishlist}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    isWishlisted
                      ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-rose-400/50'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-400' : ''}`} />
                  {isWishlisted ? t(lang, 'inWishlist') : t(lang, 'addToWishlist')}
                </button>
              </div>

              {onTryInCombo && canEquip3d && (
                <button
                  type="button"
                  onClick={onTryInCombo}
                  className="btn-shimmer w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-display text-xs font-bold uppercase bg-[#00E5FF] text-[#0B0D11] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {ru ? 'ПРИМЕРИТЬ В ШКАФЧИКЕ' : 'TRY IN LOCKER'}
                </button>
              )}

              {canBuyDirect && shopEntry && epicAccount && (
                <div className="space-y-1.5 pt-1">
                  {!confirmBuy ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBuyErr(null);
                        setConfirmBuy(true);
                      }}
                      disabled={epicAccount.vbucksBalance < shopEntry.finalPrice}
                      className="btn-shimmer w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-display text-xs font-bold uppercase bg-[#FF7B1C] disabled:opacity-45 text-[#0B0D11] cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      {epicAccount.vbucksBalance < shopEntry.finalPrice
                        ? ru
                          ? 'НЕ ХВАТАЕТ V-BUCKS'
                          : 'NOT ENOUGH V-BUCKS'
                        : ru
                          ? `КУПИТЬ НА АККАУНТ (${shopEntry.finalPrice} V)`
                          : `BUY FOR ACCOUNT (${shopEntry.finalPrice} V)`}
                    </button>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-[#1F120A] border border-[#FF7B1C] space-y-2 text-xs">
                      <div className="font-display font-bold text-[#FF9E58] uppercase text-[11px]">
                        {ru ? 'Подтверди покупку в Fortnite:' : 'Confirm Fortnite Purchase:'}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                        <span>{ru ? 'Спишется:' : 'Cost:'}</span>
                        <span className="font-bold text-white inline-flex items-center gap-1">
                          <VbuckIcon className="w-3 h-3" />
                          {shopEntry.finalPrice.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                        <span>{ru ? 'Останется:' : 'After:'}</span>
                        <span className="font-bold text-[#00E676]">
                          {(epicAccount.vbucksBalance - shopEntry.finalPrice).toLocaleString()} V
                        </span>
                      </div>
                      {buyErr && <div className="text-[10px] text-rose-300">{buyErr}</div>}
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={buying}
                          onClick={async () => {
                            if (!onPurchaseWithVbucks) return;
                            setBuying(true);
                            setBuyErr(null);
                            try {
                              await onPurchaseWithVbucks(item.id, shopEntry.finalPrice);
                              setConfirmBuy(false);
                            } catch (e) {
                              setBuyErr(String(e));
                            } finally {
                              setBuying(false);
                            }
                          }}
                          className="py-1.5 rounded-lg bg-[#00E676] text-[#0B0D11] font-display text-[10px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {buying ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                          {ru ? 'КУПИТЬ' : 'CONFIRM'}
                        </button>
                        <button
                          type="button"
                          disabled={buying}
                          onClick={() => setConfirmBuy(false)}
                          className="py-1.5 rounded-lg bg-slate-800 text-slate-300 font-display text-[10px] font-bold uppercase cursor-pointer"
                        >
                          {ru ? 'ОТМЕНА' : 'CANCEL'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right telemetry, Edit Styles & history */}
          <div className="p-5 flex flex-col gap-3.5">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold">
                <span className={theme.text}>{item.rarityDisplay}</span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400">{item.typeDisplay}</span>
              </div>
              <h1 id={titleId} className="text-xl font-bold text-white mt-1 leading-tight pr-6">
                {item.name}
              </h1>
              {item.description && (
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.description}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {item.setName && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-500 uppercase">{t(lang, 'modalSet')}</div>
                  <div className="text-slate-200 font-medium mt-0.5">{item.setName}</div>
                </div>
              )}
              {item.introducedText && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-500 uppercase">{t(lang, 'modalIntroduced')}</div>
                  <div className="text-slate-200 font-medium mt-0.5">{item.introducedText}</div>
                </div>
              )}
            </div>

            {/* Edit Styles (`variants`) */}
            {item.variants.length > 0 && (
              <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300 mb-2">
                  <Layers className="w-3.5 h-3.5" />
                  {lang === 'ru' ? 'Доступные стили (Edit Styles)' : 'Edit Styles'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {item.variants.flatMap((ch) =>
                    ch.options.map((opt) => {
                      const isLocked =
                        isOwned &&
                        unlockedTags &&
                        unlockedTags.length > 0 &&
                        !unlockedTags.some((ut) => ut.toLowerCase().endsWith(opt.tag.toLowerCase()));
                      return (
                        <button
                          key={`${ch.channel}-${opt.tag}`}
                          type="button"
                          onClick={() => opt.image && setPreviewImg(opt.image)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] transition cursor-pointer ${
                            previewImg === opt.image && opt.image
                              ? 'bg-cyan-500/25 border-cyan-400 text-white'
                              : isLocked
                                ? 'bg-slate-950/50 border-slate-800/70 text-slate-500'
                                : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {opt.image && (
                            <img
                              src={toCachedImgUrl(item.id, opt.image)}
                              alt={opt.name}
                              decoding="async"
                              className="w-5 h-5 rounded object-contain"
                            />
                          )}
                          <span>{opt.name}</span>
                          {isLocked && <Lock className="w-3 h-3 text-amber-400/80" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Extracted Palette */}
            {palette && palette.length > 0 && (
              <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mb-2">
                  <Palette className="w-3.5 h-3.5 text-violet-400" />
                  {t(lang, 'modalPalette')}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {palette.map((sw, i) => (
                    <button
                      key={`modal-sw-${i}`}
                      type="button"
                      onClick={() => copyHex(sw.hex)}
                      className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-slate-600 transition cursor-pointer"
                    >
                      <span
                        className="w-full h-6 rounded-md border border-white/15"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1">
                        {copiedHex === sw.hex ? (
                          <Check className="w-2.5 h-2.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-2.5 h-2.5 text-slate-500" />
                        )}
                        {sw.hex}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Vault Return Forecast */}
            <div className="rounded-xl bg-[#161B24] border border-[#283040] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-wider text-white">
                  <TrendingUp className="w-3.5 h-3.5 text-[#00E5FF]" />
                  {ru ? 'ПРОГНОЗ ВОЗВРАТА В МАГАЗИН' : 'SHOP RETURN FORECAST'}
                </span>
                {forecast.avgCycleDays !== null && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#10131A] border border-[#283040] text-slate-300">
                    {ru ? `Цикл ~${forecast.avgCycleDays} дн.` : `~${forecast.avgCycleDays}d cycle`}
                  </span>
                )}
              </div>
              <div className="h-2 rounded-full bg-[#0B0E14] overflow-hidden border border-[#283040]">
                <div
                  className="h-full rounded-full animate-bar-grow"
                  style={{
                    width: `${forecast.readinessPct}%`,
                    backgroundColor: forecast.statusColor,
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-200">{forecast.verdictText}</span>
                {forecast.readinessPct > 0 && (
                  <span className="font-mono font-bold shrink-0" style={{ color: forecast.statusColor }}>
                    {forecast.readinessPct}%
                  </span>
                )}
              </div>
            </div>

            {/* Shop History Stats */}
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mb-2.5">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                {t(lang, 'modalShopHistory')}
              </div>

              {stats.appearances === 0 ? (
                <p className="text-xs text-slate-400">{t(lang, 'modalNoShopHistory')}</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800/80">
                      <div className="text-[10px] text-slate-500">{t(lang, 'modalAppearances')}</div>
                      <div className="text-sm font-bold text-white tabular-nums">{stats.appearances}</div>
                    </div>
                    <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800/80">
                      <div className="text-[10px] text-slate-500">{t(lang, 'modalVaultGap')}</div>
                      <div className="text-sm font-bold text-amber-300 tabular-nums">
                        {inShop ? stats.returnGapDays : stats.daysSinceLastSeen} {t(lang, 'daysShort')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800/80">
                      <div className="text-[10px] text-slate-500">{t(lang, 'modalFirstSeen')}</div>
                      <div className="text-xs font-semibold text-slate-200 tabular-nums mt-0.5">
                        {stats.firstSeen ?? '—'}
                      </div>
                    </div>
                  </div>

                  {stats.recentHistory.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {stats.recentHistory.map((d) => (
                        <span
                          key={d}
                          className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-300 border border-slate-700/60"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}

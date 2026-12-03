import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m, useMotionValue, useSpring, useTransform } from 'motion/react';
import {
  AlertTriangle,
  BookmarkPlus,
  Camera,
  Check,
  ClipboardCopy,
  Crosshair,
  Dices,
  Download,
  Film,
  Flame,
  FolderOpen,
  Gamepad2,
  Globe,
  Layers,
  Loader2,
  Lock,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ActiveLobbyLoadout,
  CosmeticItem,
  EpicAccountSummary,
  EquipVariantChoice,
  Language,
  PaletteMap,
  SavedCombo,
  ShopItem,
} from '../types/fortnite';
import { matchCosmetics } from '../utils/colorMatch';
import {
  getCosmeticHighRes,
  getCosmeticSmallThumb,
  getPaletteSourceUrl,
  getRaritySortRank,
  getRarityTheme,
  normalizeRarityKey,
  RARITY_FILTER_DEFS,
  toCachedImgUrl,
} from '../utils/rarityVisuals';
import { RarityBadge } from './RarityBadge';
import { VbuckIcon } from './VbuckIcon';
import { VirtualLockerTileGrid, type LockerTileCandidate } from './VirtualLockerTileGrid';
import { PresetsModal } from './PresetsModal';
import { SegmentedControl } from './ui/SegmentedControl';
import { SpotlightCard } from './ui/SpotlightCard';
import {
  copyTextReliable,
  encodeComboShareCode,
  type ShareableComboPayload,
} from '../utils/comboShareCode';
import { exportComboShowcasePng } from '../utils/posterExporter';
import { isSupabaseConfigured, publishCommunityCombo } from '../utils/supabaseClient';
import { playUiSound } from '../utils/soundFx';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';
import { t } from '../i18n/translations';

export type AccessorySlot = 'backpack' | 'pickaxe' | 'glider' | 'shoe' | 'contrail' | 'wrap';
type LockerSlot = 'outfit' | AccessorySlot;
const ALL_ACCESSORY_SLOTS: AccessorySlot[] = [
  'backpack',
  'pickaxe',
  'glider',
  'shoe',
  'contrail',
  'wrap',
];

interface ComboStudioTabProps {
  lang: Language;
  soundEnabled: boolean;
  epicAccount?: EpicAccountSummary | null;
  lockerItems: CosmeticItem[];
  shopItems: ShopItem[];
  ownedSet: Set<string>;
  palettes: PaletteMap;
  savedCombos: SavedCombo[];
  initialEquipItem: CosmeticItem | null;
  activeLobbyLoadout?: ActiveLobbyLoadout | null;
  gamePresets?: ActiveLobbyLoadout[];
  unlockedVariants?: Record<string, string[]>;
  loadingLocker: boolean;
  onOpenEpicLogin: () => void;
  onEquipInFortnite?: (slots: {
    outfitId: string | null;
    backpackId: string | null;
    pickaxeId: string | null;
    gliderId: string | null;
    wrapId: string | null;
    shoeId?: string | null;
    contrailId?: string | null;
    outfitVariants?: EquipVariantChoice[];
  }) => Promise<void>;
  onNotifyToast?: (kind: 'ok' | 'err', text: string) => void;
  onRequestPalettes: (items: { id: string; url: string }[]) => void;
  onSaveCombo: (combo: SavedCombo) => void;
  onImportCombos?: (combos: SavedCombo[]) => void;
  onUpdateCombo?: (id: string, patch: Partial<SavedCombo>) => void;
  onDeleteCombo: (id: string) => void;
  onSelectItem: (item: CosmeticItem, shopEntry?: ShopItem) => void;
}

export const ComboStudioTab = memo(function ComboStudioTab({
  lang,
  soundEnabled,
  epicAccount,
  lockerItems,
  shopItems,
  ownedSet,
  palettes,
  savedCombos,
  initialEquipItem,
  activeLobbyLoadout,
  gamePresets,
  unlockedVariants,
  loadingLocker,
  onOpenEpicLogin,
  onEquipInFortnite,
  onNotifyToast,
  onRequestPalettes,
  onSaveCombo,
  onImportCombos,
  onUpdateCombo,
  onDeleteCombo,
  onSelectItem,
}: ComboStudioTabProps) {
  const [activeSlot, setActiveSlot] = useState<LockerSlot>('outfit');
  const [pickerSource, setPickerSource] = useState<'locker' | 'shop'>('locker');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerRarity, setPickerRarity] = useState<string>('all');
  const [showVideo, setShowVideo] = useState(false);

  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null);
  const [activeVariantImg, setActiveVariantImg] = useState<string | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [slots, setSlots] = useState<Record<AccessorySlot, string | null>>({
    backpack: null,
    pickaxe: null,
    glider: null,
    shoe: null,
    contrail: null,
    wrap: null,
  });
  const [clearedOptionalSlots, setClearedOptionalSlots] = useState<{
    shoe?: boolean;
    contrail?: boolean;
  }>({});
  const [savedNotice, setSavedNotice] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [copyingClipboard, setCopyingClipboard] = useState(false);
  const [publishingStage, setPublishingStage] = useState(false);
  const [equippingGame, setEquippingGame] = useState(false);
  const [confirmEquipOpen, setConfirmEquipOpen] = useState(false);
  const [shockwaveTick, setShockwaveTick] = useState(0);
  const [focusHex, setFocusHex] = useState<string | null>(null);
  const [presetsModalOpen, setPresetsModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Interactive 120Hz GPU 3D Pointer-Parallax for Character Stage
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 24, mass: 0.6 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 24, mass: 0.6 });
  const stageRotateY = useTransform(smoothX, [-0.5, 0.5], [-9, 9]);
  const stageRotateX = useTransform(smoothY, [-0.5, 0.5], [7, -7]);
  const ringParallaxX = useTransform(smoothX, [-0.5, 0.5], [-14, 14]);
  const ringParallaxY = useTransform(smoothY, [-0.5, 0.5], [-10, 10]);

  useEffect(() => {
    setConfirmEquipOpen(false);
    setFocusHex(null);
  }, [selectedOutfitId]);

  const deferredQuery = useDeferredValue(pickerQuery);
  const palettesRef = useRef(palettes);
  palettesRef.current = palettes;

  const ru = lang === 'ru';
  const cloudEnabled = isSupabaseConfigured();

  const itemById = useMemo(() => {
    const map = new Map<string, CosmeticItem>();
    for (const c of lockerItems) map.set(c.id, c);
    for (const s of shopItems) map.set(s.item.id, s.item);
    return map;
  }, [lockerItems, shopItems]);

  const shopById = useMemo(() => {
    const map = new Map<string, ShopItem>();
    for (const s of shopItems) map.set(s.item.id, s);
    return map;
  }, [shopItems]);

  const lockerOutfits = useMemo(() => {
    const list: CosmeticItem[] = [];
    for (const item of lockerItems) {
      if (item.itemType === 'outfit' && ownedSet.has(item.id)) list.push(item);
    }
    for (const s of shopItems) {
      if (
        s.item.itemType === 'outfit' &&
        ownedSet.has(s.item.id) &&
        !list.some((x) => x.id === s.item.id)
      ) {
        list.push(s.item);
      }
    }
    return list;
  }, [lockerItems, shopItems, ownedSet]);

  const shopOutfits = useMemo(
    () => shopItems.filter((s) => s.item.itemType === 'outfit').map((s) => s.item),
    [shopItems]
  );

  useEffect(() => {
    if (lockerOutfits.length > 0) {
      setPickerSource('locker');
    } else if (shopOutfits.length > 0 && !initialEquipItem) {
      setPickerSource('shop');
    }
  }, [lockerOutfits.length, shopOutfits.length, initialEquipItem]);

  useEffect(() => {
    if (!initialEquipItem) return;
    if (initialEquipItem.itemType === 'outfit') {
      setSelectedOutfitId(initialEquipItem.id);
      setActiveVariantImg(null);
      setSelectedVariants({});
      setShockwaveTick((n) => n + 1);
      setShowVideo(false);
      setActiveSlot('pickaxe');
      if (!ownedSet.has(initialEquipItem.id) && shopById.has(initialEquipItem.id)) {
        setPickerSource('locker');
      }
    } else if (
      ['backpack', 'pickaxe', 'wrap', 'glider', 'shoe', 'contrail'].includes(
        initialEquipItem.itemType
      )
    ) {
      const slot = initialEquipItem.itemType as AccessorySlot;
      setActiveSlot(slot);
      setSlots((prev) => ({ ...prev, [slot]: initialEquipItem.id }));
      if (slot === 'shoe' || slot === 'contrail') {
        setClearedOptionalSlots((prev) => ({ ...prev, [slot]: false }));
      }
      setShockwaveTick((n) => n + 1);
    }
  }, [initialEquipItem, ownedSet, shopById]);

  useEffect(() => {
    if (!selectedOutfitId) {
      const first = lockerOutfits[0] ?? shopOutfits[0];
      if (first) setSelectedOutfitId(first.id);
    }
  }, [selectedOutfitId, lockerOutfits, shopOutfits]);

  const selectedOutfit = selectedOutfitId ? itemById.get(selectedOutfitId) ?? null : null;

  const slotPoolRaw = useMemo<CosmeticItem[]>(() => {
    if (pickerSource === 'locker') {
      if (activeSlot === 'outfit') return lockerOutfits;
      return lockerItems.filter((c) => c.itemType === activeSlot && ownedSet.has(c.id));
    }
    return shopItems.filter((s) => s.item.itemType === activeSlot).map((s) => s.item);
  }, [pickerSource, activeSlot, lockerOutfits, lockerItems, ownedSet, shopItems]);

  const rarityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of slotPoolRaw) {
      const rk = normalizeRarityKey(c.rarity);
      counts.set(rk, (counts.get(rk) ?? 0) + 1);
    }
    return RARITY_FILTER_DEFS.filter((d) => (counts.get(d.id) ?? 0) > 0).map((d) => ({
      ...d,
      count: counts.get(d.id) ?? 0,
    }));
  }, [slotPoolRaw]);

  useEffect(() => {
    const curPalettes = palettesRef.current;
    const reqs: { id: string; url: string }[] = [];
    if (selectedOutfit && !curPalettes[selectedOutfit.id]) {
      const u = getPaletteSourceUrl(selectedOutfit);
      if (u) reqs.push({ id: selectedOutfit.id, url: u });
    }
    if (activeSlot !== 'outfit') {
      for (const c of slotPoolRaw.slice(0, 36)) {
        if (!curPalettes[c.id]) {
          const u = getPaletteSourceUrl(c);
          if (u) reqs.push({ id: c.id, url: u });
        }
      }
    }
    if (reqs.length > 0) onRequestPalettes(reqs);
  }, [selectedOutfit, activeSlot, slotPoolRaw, onRequestPalettes]);

  const tileCandidates = useMemo<LockerTileCandidate[]>(() => {
    const q = deferredQuery.trim().toLowerCase();
    const filtered = slotPoolRaw.filter((c) => {
      if (pickerRarity !== 'all' && normalizeRarityKey(c.rarity) !== pickerRarity) return false;
      if (q) {
        return c.name.toLowerCase().includes(q) || (c.setName?.toLowerCase().includes(q) ?? false);
      }
      return true;
    });

    if (activeSlot === 'outfit') {
      return filtered
        .toSorted((a, b) => {
          const ra = getRaritySortRank(a.rarity);
          const rb = getRaritySortRank(b.rarity);
          if (rb !== ra) return rb - ra;
          return a.name.localeCompare(b.name);
        })
        .map((item) => ({
          item,
          shopEntry: shopById.get(item.id),
        }));
    }

    return filtered
      .map((item) => ({
        item,
        match: selectedOutfit ? matchCosmetics(selectedOutfit, item, palettes, focusHex) : null,
        shopEntry: shopById.get(item.id),
      }))
      .sort((a, b) => {
        const sa = a.match?.score ?? 0;
        const sb = b.match?.score ?? 0;
        if (sb !== sa) return sb - sa;
        return getRaritySortRank(b.item.rarity) - getRaritySortRank(a.item.rarity);
      });
  }, [
    slotPoolRaw,
    pickerRarity,
    deferredQuery,
    activeSlot,
    selectedOutfit,
    palettes,
    focusHex,
    shopById,
  ]);

  const overallHarmony = useMemo(() => {
    if (!selectedOutfit) return 0;
    const scores: number[] = [];
    ALL_ACCESSORY_SLOTS.forEach((slot) => {
      const cid = slots[slot];
      if (!cid) return;
      const item = itemById.get(cid);
      if (!item) return;
      const matchRes = matchCosmetics(selectedOutfit, item, palettes, focusHex);
      if (matchRes) scores.push(matchRes.score);
    });
    if (scores.length === 0) return 0;
    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }, [selectedOutfit, slots, itemById, palettes, focusHex]);

  const animatedHarmony = useAnimatedNumber(overallHarmony, 380);

  const totalMissingVbucks = useMemo(() => {
    let sum = 0;
    for (const id of [
      selectedOutfitId,
      slots.backpack,
      slots.pickaxe,
      slots.glider,
      slots.shoe,
      slots.contrail,
      slots.wrap,
    ]) {
      if (!id || ownedSet.has(id)) continue;
      const se = shopById.get(id);
      if (se && se.finalPrice > 0) sum += se.finalPrice;
    }
    return sum;
  }, [selectedOutfitId, slots, ownedSet, shopById]);

  const buildComboForOutfit = (targetOutfit: CosmeticItem, randomizeTop = false) => {
    const pool: CosmeticItem[] =
      pickerSource === 'locker' && ownedSet.size > 3
        ? lockerItems.filter((x) => ownedSet.has(x.id))
        : shopItems.map((s) => s.item);

    const curPalettes = palettesRef.current;
    const missing = pool
      .filter(
        (c) =>
          ALL_ACCESSORY_SLOTS.includes(c.itemType as AccessorySlot) && !curPalettes[c.id]
      )
      .slice(0, 36)
      .map((c) => ({ id: c.id, url: getPaletteSourceUrl(c) }))
      .filter((r) => Boolean(r.url));
    if (missing.length > 0) onRequestPalettes(missing);

    const next: Record<AccessorySlot, string | null> = {
      backpack: null,
      pickaxe: null,
      glider: null,
      shoe: null,
      contrail: null,
      wrap: null,
    };

    ALL_ACCESSORY_SLOTS.forEach((slot) => {
      const scored = pool
        .filter((i) => i.itemType === slot)
        .map((i) => ({
          id: i.id,
          score:
            matchCosmetics(targetOutfit, i, curPalettes, randomizeTop ? null : focusHex)?.score ??
            0,
        }))
        .sort((a, b) => b.score - a.score);

      if (scored.length > 0) {
        if (randomizeTop) {
          const topPool = scored.slice(0, Math.min(5, scored.length));
          next[slot] = topPool[Math.floor(Math.random() * topPool.length)].id;
        } else {
          next[slot] = scored[0].id;
        }
      }
    });

    setSlots(next);
    setClearedOptionalSlots({});
    setShockwaveTick((n) => n + 1);
  };

  const handleAutoBuild = () => {
    if (!selectedOutfit) return;
    playUiSound('combo', soundEnabled);
    buildComboForOutfit(selectedOutfit, false);
  };

  const handleRandomCombo = () => {
    const pool = lockerOutfits.length > 0 ? lockerOutfits : shopOutfits;
    if (pool.length === 0) return;
    playUiSound('combo', soundEnabled);
    const randomOutfit = pool[Math.floor(Math.random() * pool.length)];
    setSelectedOutfitId(randomOutfit.id);
    setActiveVariantImg(null);
    setSelectedVariants({});
    setShowVideo(false);
    buildComboForOutfit(randomOutfit, true);
  };

  const buildCurrentComboSnapshot = useCallback((): SavedCombo | null => {
    if (!selectedOutfit) return null;
    return {
      id: `combo-${Date.now()}`,
      name: selectedOutfit.name,
      outfitId: selectedOutfit.id,
      backpackId: slots.backpack,
      pickaxeId: slots.pickaxe,
      wrapId: slots.wrap,
      gliderId: slots.glider,
      shoeId: slots.shoe,
      contrailId: slots.contrail,
      variants: Object.keys(selectedVariants).length > 0 ? selectedVariants : undefined,
      harmonyScore: overallHarmony || 90,
      createdAt: Date.now(),
    };
  }, [selectedOutfit, slots, selectedVariants, overallHarmony]);

  const handleSave = () => {
    const snapshot = buildCurrentComboSnapshot();
    if (!snapshot) return;
    playUiSound('equip', soundEnabled);
    onSaveCombo(snapshot);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handlePublishStageCombo = async () => {
    const snapshot = buildCurrentComboSnapshot();
    if (!snapshot || !selectedOutfit || publishingStage) return;
    setPublishingStage(true);
    playUiSound('combo', soundEnabled);
    try {
      await publishCommunityCombo({
        name: snapshot.name,
        authorDisplayName: epicAccount?.displayName || (ru ? 'Игрок DripKit' : 'DripKit Player'),
        outfitId: selectedOutfit.id,
        outfitName: selectedOutfit.name,
        outfitIcon: selectedOutfit.smallIcon ?? selectedOutfit.icon ?? null,
        backpackId: snapshot.backpackId,
        pickaxeId: snapshot.pickaxeId,
        gliderId: snapshot.gliderId,
        wrapId: snapshot.wrapId,
        shoeId: snapshot.shoeId ?? null,
        contrailId: snapshot.contrailId ?? null,
        variants: snapshot.variants,
        harmonyScore: snapshot.harmonyScore,
      });
      onNotifyToast?.(
        'ok',
        ru
          ? `Сет «${selectedOutfit.name}» опубликован в Сборках сообщества!`
          : `"${selectedOutfit.name}" published to Community Combos!`
      );
    } catch (err) {
      onNotifyToast?.('err', err instanceof Error ? err.message : String(err));
    } finally {
      setPublishingStage(false);
    }
  };

  const resolveVariantImage = useCallback(
    (outfitId: string, vars?: Record<string, string>): string | null => {
      if (!vars) return null;
      const item = itemById.get(outfitId);
      if (!item) return null;
      for (const ch of item.variants) {
        const chosenTag = vars[ch.channel];
        if (!chosenTag) continue;
        const opt = ch.options.find((o) => o.tag === chosenTag);
        if (opt?.image) return opt.image;
      }
      return null;
    },
    [itemById]
  );

  const applyGamePreset = useCallback(
    (preset: ActiveLobbyLoadout) => {
      if (!preset.outfitId) return;
      playUiSound('equip', soundEnabled);
      setSelectedOutfitId(preset.outfitId);
      setActiveVariantImg(null);
      setSelectedVariants({});
      setShowVideo(false);
      setSlots({
        backpack: preset.backpackId,
        pickaxe: preset.pickaxeId,
        glider: preset.gliderId,
        shoe: preset.shoeId ?? null,
        contrail: preset.contrailId ?? null,
        wrap: preset.wrapId,
      });
      setClearedOptionalSlots({});
      setShockwaveTick((n) => n + 1);
    },
    [soundEnabled]
  );

  const applySavedCombo = useCallback(
    (combo: SavedCombo) => {
      playUiSound('equip', soundEnabled);
      setSelectedOutfitId(combo.outfitId);
      setSelectedVariants(combo.variants ?? {});
      setActiveVariantImg(resolveVariantImage(combo.outfitId, combo.variants));
      setShowVideo(false);
      setSlots({
        backpack: combo.backpackId,
        pickaxe: combo.pickaxeId,
        glider: combo.gliderId,
        shoe: combo.shoeId ?? null,
        contrail: combo.contrailId ?? null,
        wrap: combo.wrapId,
      });
      setClearedOptionalSlots({});
      setShockwaveTick((n) => n + 1);
    },
    [soundEnabled, resolveVariantImage]
  );

  const applySharePayload = useCallback(
    (payload: ShareableComboPayload) => {
      playUiSound('combo', soundEnabled);
      setSelectedOutfitId(payload.outfitId);
      setSelectedVariants(payload.variants ?? {});
      setActiveVariantImg(resolveVariantImage(payload.outfitId, payload.variants));
      setShowVideo(false);
      setSlots({
        backpack: payload.backpackId,
        pickaxe: payload.pickaxeId,
        glider: payload.gliderId,
        shoe: payload.shoeId,
        contrail: payload.contrailId,
        wrap: payload.wrapId,
      });
      setClearedOptionalSlots({});
      setShockwaveTick((n) => n + 1);
      onNotifyToast?.(
        'ok',
        ru ? `Комбо «${payload.name}» загружено на сцену!` : `Loaded "${payload.name}" onto stage!`
      );
    },
    [soundEnabled, resolveVariantImage, onNotifyToast, ru]
  );

  const handleCopyStageShareCode = async () => {
    if (!selectedOutfit) return;
    playUiSound('tab', soundEnabled);
    const code = encodeComboShareCode({
      name: selectedOutfit.name,
      harmonyScore: overallHarmony || 90,
      outfitId: selectedOutfit.id,
      backpackId: slots.backpack,
      pickaxeId: slots.pickaxe,
      gliderId: slots.glider,
      shoeId: slots.shoe,
      contrailId: slots.contrail,
      wrapId: slots.wrap,
      variants: Object.keys(selectedVariants).length > 0 ? selectedVariants : undefined,
    });
    const ok = await copyTextReliable(code);
    if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    if (ok) {
      setShareCopied(true);
      shareTimerRef.current = setTimeout(() => setShareCopied(false), 2000);
      onNotifyToast?.(
        'ok',
        ru
          ? 'Код комбо DK1 скопирован — отправь другу в чат!'
          : 'DK1 share code copied to clipboard!'
      );
    } else {
      onNotifyToast?.('err', ru ? 'Не удалось скопировать код DK1' : 'Failed to copy DK1 code');
    }
  };

  const handleExportPng = async (action: 'download' | 'clipboard' = 'download') => {
    if (!selectedOutfit || exportingPng || copyingClipboard) return;
    if (action === 'clipboard') setCopyingClipboard(true);
    else setExportingPng(true);
    playUiSound('combo', soundEnabled);
    try {
      await exportComboShowcasePng({
        outfit: selectedOutfit,
        outfitImageOverride: activeVariantImg,
        accessories: [
          slots.backpack ? itemById.get(slots.backpack) ?? null : null,
          slots.pickaxe ? itemById.get(slots.pickaxe) ?? null : null,
          slots.glider ? itemById.get(slots.glider) ?? null : null,
          slots.shoe ? itemById.get(slots.shoe) ?? null : null,
          slots.contrail ? itemById.get(slots.contrail) ?? null : null,
          slots.wrap ? itemById.get(slots.wrap) ?? null : null,
        ],
        harmonyScore: overallHarmony || 92,
        palette: palettes[selectedOutfit.id] ?? [],
        totalVbucks: totalMissingVbucks,
        action,
      });
      if (action === 'clipboard') {
        onNotifyToast?.(
          'ok',
          ru ? 'Карточка сета скопирована в буфер обмена!' : 'Combo card copied to clipboard!'
        );
      }
    } catch (e) {
      if (action === 'clipboard') {
        onNotifyToast?.('err', String(e));
      }
    } finally {
      setExportingPng(false);
      setCopyingClipboard(false);
    }
  };

  const slotConfigs: { id: LockerSlot; ruLabel: string; enLabel: string }[] = [
    { id: 'outfit', ruLabel: 'ПЕРСОНАЖ', enLabel: 'CHARACTER' },
    { id: 'backpack', ruLabel: 'УКРАШЕНИЕ СПИНЫ', enLabel: 'BACK BLING' },
    { id: 'pickaxe', ruLabel: 'КИРКА', enLabel: 'PICKAXE' },
    { id: 'glider', ruLabel: 'ДЕЛЬТАПЛАН', enLabel: 'GLIDER' },
    { id: 'shoe', ruLabel: 'КРОССОВКИ (KICKS)', enLabel: 'KICKS' },
    { id: 'contrail', ruLabel: 'СЛЕД ПАДЕНИЯ', enLabel: 'CONTRAIL' },
    { id: 'wrap', ruLabel: 'ОБЁРТКА', enLabel: 'WRAP' },
  ];

  const outfitTheme = selectedOutfit ? getRarityTheme(selectedOutfit.rarity) : null;
  const outfitPalette = selectedOutfit ? palettes[selectedOutfit.id] ?? [] : [];
  const primaryHex = outfitPalette[0]?.hex ?? '#00E5FF';
  const secondaryHex = outfitPalette[1]?.hex ?? '#FF7B1C';
  const heroImg = selectedOutfit
    ? activeVariantImg
      ? toCachedImgUrl(selectedOutfit.id, activeVariantImg)
      : getCosmeticHighRes(selectedOutfit)
    : '';

  const harmonyColor =
    overallHarmony >= 90 ? '#FF6E00' : overallHarmony >= 78 ? '#00E676' : '#FFAB00';
  const harmonyTier =
    overallHarmony >= 90 ? 'INSANE' : overallHarmony >= 78 ? 'GOOD' : 'AVERAGE';

  const selectedSlotId = activeSlot === 'outfit' ? selectedOutfitId : slots[activeSlot];
  const activeSlotTitle = slotConfigs.find((s) => s.id === activeSlot);

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-hidden min-w-0">
      {/* Authentic Fortnite 3-Zone Locker Layout: [7 Loadout Slots] | [Character Stage] | [Visual Tile Grid] */}
      <div className="flex-1 min-h-0 min-w-0 grid grid-cols-[215px_minmax(0,1fr)_315px] xl:grid-cols-[245px_minmax(0,1fr)_385px] gap-3">
        {/* ZONE 1: FORTNITE 7-SLOT CHARACTER RACK */}
        <div className="vp-contain-column vp-container-inline flex flex-col gap-2 rounded-xl bg-[#10131A] border border-[#283040] p-2.5 min-h-0 min-w-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
            <div className="px-1 pb-1 flex items-center justify-between border-b border-[#283040] sticky top-0 bg-[#10131A] z-10">
              <span className="font-display text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {ru ? 'СНАРЯЖЕНИЕ' : 'LOADOUT'}
              </span>
              {overallHarmony > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold"
                  style={{
                    backgroundColor: `${harmonyColor}22`,
                    color: harmonyColor,
                    border: `1px solid ${harmonyColor}66`,
                  }}
                >
                  {harmonyTier} {animatedHarmony}%
                </span>
              )}
            </div>

            {slotConfigs.map((cfg) => {
              const isSelected = activeSlot === cfg.id;
              const equippedItem =
                cfg.id === 'outfit'
                  ? selectedOutfit
                  : slots[cfg.id]
                    ? itemById.get(slots[cfg.id]!) ?? null
                    : null;
              const th = equippedItem ? getRarityTheme(equippedItem.rarity) : null;
              const slotMatch =
                cfg.id !== 'outfit' && selectedOutfit && equippedItem
                  ? matchCosmetics(selectedOutfit, equippedItem, palettes, focusHex)
                  : null;

              return (
                <div
                  key={cfg.id}
                  onClick={() => {
                    playUiSound('tab', soundEnabled);
                    setActiveSlot(cfg.id);
                    setPickerRarity('all');
                  }}
                  className={`group relative flex items-center gap-2 p-1.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1A2334] border-transparent'
                      : 'bg-[#161B24] border-[#283040] hover:border-[#3B465C]'
                  }`}
                >
                  {isSelected && (
                    <m.div
                      layoutId="locker-active-slot"
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      className="pointer-events-none absolute inset-0 rounded-xl border-2 border-[#00E5FF] shadow-[inset_0_0_14px_rgba(0,229,255,0.18)]"
                    />
                  )}
                  <div
                    className={`relative w-9 h-9 xl:w-10 xl:h-10 rounded-lg overflow-hidden border border-[#283040] shrink-0 flex items-center justify-center ${
                      th ? `bg-gradient-to-b ${th.gradient} bg-[#11151E]` : 'bg-[#0B0E14]'
                    }`}
                  >
                    {equippedItem ? (
                      <>
                        <img
                          src={getCosmeticSmallThumb(equippedItem)}
                          alt={equippedItem.name}
                          decoding="async"
                          className="w-full h-full object-contain p-1"
                        />
                        <div
                          className="absolute bottom-0 inset-x-0 h-[3px]"
                          style={{ backgroundColor: th?.dot ?? '#38BDF8' }}
                        />
                      </>
                    ) : (
                      <span className="text-lg font-display font-bold text-slate-600">+</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-display text-[10px] font-bold uppercase tracking-wider ${
                        isSelected ? 'text-[#00E5FF]' : 'text-slate-400'
                      }`}
                    >
                      {ru ? cfg.ruLabel : cfg.enLabel}
                    </div>
                    <div className="font-display text-xs font-bold text-[#F0F3F8] truncate mt-0.5">
                      {equippedItem ? equippedItem.name : ru ? 'Не выбрано' : 'Empty'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {slotMatch && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-[#00E676]">
                          {slotMatch.score >= 90 && <Flame className="w-2.5 h-2.5 text-[#FF7B1C]" />}
                          {slotMatch.score}% {ru ? 'гармония' : 'match'}
                        </span>
                      )}
                      {!slotMatch && equippedItem && (
                        <span className={`text-[10px] truncate ${th?.text ?? 'text-slate-500'}`}>
                          {equippedItem.rarityDisplay}
                        </span>
                      )}
                    </div>
                  </div>

                  {cfg.id !== 'outfit' && equippedItem && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const clearedSlot = cfg.id as AccessorySlot;
                        setSlots((prev) => ({ ...prev, [clearedSlot]: null }));
                        if (clearedSlot === 'shoe' || clearedSlot === 'contrail') {
                          setClearedOptionalSlots((prev) => ({ ...prev, [clearedSlot]: true }));
                        }
                      }}
                      title={ru ? 'Снять предмет' : 'Unequip'}
                      className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-[#0B0E14] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quick Locker Actions */}
          <div className="shrink-0 space-y-1.5 pt-2 border-t border-[#283040]">
            <button
              type="button"
              onClick={handleAutoBuild}
              disabled={!selectedOutfit}
              className="btn-shimmer w-full py-2 px-3 rounded-lg bg-[#FF7B1C] hover:bg-[#FF8B38] disabled:opacity-40 text-[#0B0D11] font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {ru ? 'СОБРАТЬ ЛУЧШЕЕ КОМБО' : 'AUTO-MATCH COMBO'}
            </button>

            {epicAccount &&
              onEquipInFortnite &&
              (!confirmEquipOpen ? (
                <button
                  type="button"
                  disabled={!selectedOutfit || equippingGame || totalMissingVbucks > 0}
                  onClick={() => {
                    if (!selectedOutfit) return;
                    playUiSound('tab', soundEnabled);
                    setConfirmEquipOpen(true);
                  }}
                  title={
                    totalMissingVbucks > 0
                      ? ru
                        ? 'В комбо есть некупленные предметы из магазина'
                        : 'Combo contains unowned Shop items'
                      : ru
                        ? 'Надеть этот сет прямо на персонажа на сервере Fortnite'
                        : 'Equip this loadout directly onto your Fortnite server profile'
                  }
                  className="btn-shimmer w-full py-1.5 px-3 rounded-lg bg-[#00E5FF] disabled:opacity-40 text-[#0B0D11] font-display text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {equippingGame ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Gamepad2 className="w-3.5 h-3.5" />
                  )}
                  {ru ? 'НАДЕТЬ В FORTNITE' : 'EQUIP IN FORTNITE'}
                </button>
              ) : (
                <div className="bg-[#1A1412] border border-[#FF7B1C]/65 rounded-lg p-2 space-y-1.5">
                  <div className="flex items-start gap-1.5 text-[10px] leading-snug text-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#FF7B1C] shrink-0 mt-0.5" />
                    <span>
                      {ru
                        ? 'Не нажимай во время катки! Если Fortnite открыт, игра может перезапустить сессию.'
                        : "Don't click mid-match! If Fortnite is open, Epic may reset your game session."}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={!selectedOutfit || equippingGame}
                      onClick={async () => {
                        if (!selectedOutfit) return;
                        setEquippingGame(true);
                        playUiSound('combo', soundEnabled);
                        try {
                          const outfitVariants = Object.entries(selectedVariants).map(
                            ([channel, tag]) => ({ channel, tag })
                          );
                          await onEquipInFortnite({
                            outfitId: selectedOutfit.id,
                            backpackId: slots.backpack,
                            pickaxeId: slots.pickaxe,
                            gliderId: slots.glider,
                            wrapId: slots.wrap,
                            shoeId:
                              slots.shoe ?? (clearedOptionalSlots.shoe ? '__clear__' : null),
                            contrailId:
                              slots.contrail ??
                              (clearedOptionalSlots.contrail ? '__clear__' : null),
                            outfitVariants,
                          });
                        } finally {
                          setConfirmEquipOpen(false);
                          setEquippingGame(false);
                        }
                      }}
                      className="py-1 px-2 rounded bg-[#00E5FF] disabled:opacity-50 text-[#0B0D11] font-display text-[10px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {equippingGame && <Loader2 className="w-3 h-3 animate-spin" />}
                      {ru ? 'ПОДТВЕРДИТЬ' : 'CONFIRM'}
                    </button>
                    <button
                      type="button"
                      disabled={equippingGame}
                      onClick={() => setConfirmEquipOpen(false)}
                      className="py-1 px-2 rounded bg-[#161B24] border border-[#283040] text-slate-300 hover:text-white font-display text-[10px] font-bold uppercase cursor-pointer"
                    >
                      {ru ? 'ОТМЕНА' : 'CANCEL'}
                    </button>
                  </div>
                </div>
              ))}

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleRandomCombo}
                className="py-1.5 px-2 rounded-lg bg-[#161B24] hover:bg-[#1D2330] border border-[#283040] text-slate-200 font-display text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5 text-[#00E5FF]" />
                {ru ? 'РАНДОМ' : 'RANDOM'}
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={!selectedOutfit}
                className="py-1.5 px-2 rounded-lg bg-[#161B24] hover:bg-[#1D2330] border border-[#283040] text-slate-200 font-display text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#00E676]" />
                    <span className="text-[#00E676]">{ru ? 'ГОТОВО' : 'SAVED'}</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#00E5FF]" />
                    {ru ? 'ПРЕСЕТ' : 'SAVE'}
                  </>
                )}
              </button>
            </div>

            {activeLobbyLoadout?.outfitId && (
              <button
                type="button"
                onClick={() => {
                  playUiSound('equip', soundEnabled);
                  if (activeLobbyLoadout.outfitId) {
                    setSelectedOutfitId(activeLobbyLoadout.outfitId);
                    setActiveVariantImg(null);
                  }
                  setSlots({
                    backpack: activeLobbyLoadout.backpackId,
                    pickaxe: activeLobbyLoadout.pickaxeId,
                    glider: activeLobbyLoadout.gliderId,
                    shoe: activeLobbyLoadout.shoeId ?? null,
                    contrail: activeLobbyLoadout.contrailId ?? null,
                    wrap: activeLobbyLoadout.wrapId,
                  });
                  setClearedOptionalSlots({});
                  setShockwaveTick((n) => n + 1);
                }}
                className="w-full py-1 px-2 rounded-lg bg-[#10131A] hover:bg-[#161B24] border border-[#283040] text-slate-300 font-display text-[10px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#00E676]" />
                {ru ? 'ЗАГРУЗИТЬ ТЕКУЩИЙ СЕТ ИЗ ЛОББИ' : 'LOAD CURRENT LOBBY SET'}
              </button>
            )}
          </div>
        </div>

        {/* ZONE 2: CENTER CHARACTER PODIUM + EDIT STYLES + COMPACT PRESET DOCK */}
        <div className="flex flex-col gap-2.5 min-h-0 min-w-0 overflow-hidden">
          <SpotlightCard
            color={`${focusHex ?? primaryHex}26`}
            size={380}
            innerClassName="relative z-10 flex-1 min-h-0 flex flex-col justify-between"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
              mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
            }}
            onMouseLeave={() => {
              mouseX.set(0);
              mouseY.set(0);
            }}
            className="relative flex-1 min-h-0 min-w-0 rounded-xl bg-[#10131A] border border-[#283040] p-4 flex flex-col justify-between overflow-hidden"
            style={{
              backgroundImage: `radial-gradient(circle at 50% 42%, ${primaryHex}2E 0%, ${secondaryHex}16 44%, transparent 74%)`,
            }}
          >
            {selectedOutfit ? (
              <>
                {/* Top Character HUD Header */}
                <div className="relative flex items-start justify-between gap-3 z-10">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <RarityBadge
                        stats={selectedOutfit.rarityStats}
                        inShopToday={shopById.has(selectedOutfit.id)}
                        lang={lang}
                      />
                      {ownedSet.has(selectedOutfit.id) && (
                        <span className="px-2 py-0.5 rounded bg-[#00E676]/20 border border-[#00E676]/50 text-[#5CFFAC] font-display text-[10px] font-bold uppercase">
                          {ru ? 'В ШКАФЧИКЕ' : 'IN LOCKER'}
                        </span>
                      )}
                      {activeLobbyLoadout?.outfitId === selectedOutfit.id && (
                        <span className="px-2 py-0.5 rounded bg-[#00E5FF]/20 border border-[#00E5FF]/60 text-[#00E5FF] font-display text-[10px] font-bold uppercase">
                          {ru ? 'В ЛОББИ' : 'IN LOBBY'}
                        </span>
                      )}
                      {totalMissingVbucks > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#161B24] border border-[#00E5FF]/50 text-xs font-mono font-bold text-[#F0F3F8]">
                          <VbuckIcon className="w-3.5 h-3.5" />
                          +{totalMissingVbucks.toLocaleString()}
                        </span>
                      )}
                    </div>

                    <h2
                      onClick={() => onSelectItem(selectedOutfit, shopById.get(selectedOutfit.id))}
                      className="font-display text-2xl font-bold uppercase tracking-tight text-white truncate cursor-pointer hover:text-[#00E5FF] transition-colors"
                    >
                      {selectedOutfit.name}
                    </h2>
                    <div className="text-xs text-slate-400 truncate">
                      <span className={outfitTheme?.text}>{selectedOutfit.rarityDisplay}</span>
                      {selectedOutfit.setName ? ` • ${selectedOutfit.setName}` : ''}
                    </div>
                  </div>

                  {/* Top-Right Stage Controls */}
                  <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                    {selectedOutfit.showcaseVideo && (
                      <button
                        type="button"
                        onClick={() => setShowVideo((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-display text-[11px] font-bold uppercase cursor-pointer ${
                          showVideo
                            ? 'bg-[#EC4899]/25 border-[#EC4899] text-pink-100'
                            : 'bg-[#161B24] border-[#283040] text-slate-300 hover:text-white'
                        }`}
                      >
                        <Film className="w-3.5 h-3.5" />
                        {showVideo ? (ru ? 'СКРЫТЬ' : 'CLOSE') : ru ? 'ВИДЕО' : 'VIDEO'}
                      </button>
                    )}

                    {cloudEnabled && (
                      <button
                        type="button"
                        disabled={publishingStage}
                        onClick={() => void handlePublishStageCombo()}
                        title={
                          ru
                            ? 'Опубликовать текущее комбо в Сборках сообщества'
                            : 'Publish current loadout to Community Combos'
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1D2330] border border-[#00E5FF]/50 text-[#00E5FF] font-display text-[11px] font-bold uppercase cursor-pointer disabled:opacity-45"
                      >
                        {publishingStage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Globe className="w-3.5 h-3.5" />
                        )}
                        {ru ? 'В ЛЕНТУ' : 'PUBLISH'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyStageShareCode()}
                      title={
                        ru
                          ? 'Скопировать код сета DK1-... для отправки другу'
                          : 'Copy DK1-... combo share code'
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-display text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                        shareCopied
                          ? 'bg-[#00E676]/20 border-[#00E676] text-[#5CFFAC]'
                          : 'bg-[#161B24] hover:bg-[#1D2330] border-[#FF7B1C]/55 text-[#FF7B1C]'
                      }`}
                    >
                      {shareCopied ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      {shareCopied ? (ru ? 'СКОПИРОВАНО' : 'COPIED') : ru ? 'КОД DK1' : 'DK1 CODE'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleExportPng('clipboard')}
                      disabled={copyingClipboard || exportingPng}
                      title={
                        ru
                          ? 'Скопировать карточку 1920x1080 PNG в буфер обмена (Ctrl+V)'
                          : 'Copy 1080p Combo Card PNG to clipboard'
                      }
                      className="btn-shimmer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1D2330] border border-[#00E676]/50 text-[#00E676] font-display text-[11px] font-bold uppercase cursor-pointer"
                    >
                      {copyingClipboard ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" />
                      )}
                      {ru ? 'В БУФЕР' : 'COPY'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleExportPng('download')}
                      disabled={exportingPng || copyingClipboard}
                      title={
                        ru ? 'Сохранить карточку сета 1920x1080 PNG' : 'Export 1080p Combo Card PNG'
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1D2330] border border-[#00E5FF]/50 text-[#00E5FF] font-display text-[11px] font-bold uppercase cursor-pointer"
                    >
                      {exportingPng ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      PNG
                    </button>
                  </div>
                </div>

                {/* Center Full-Height Character Podium */}
                <div
                  className="relative flex-1 min-h-[200px] flex items-center justify-center my-2 z-10 overflow-hidden"
                  style={{ perspective: 900 }}
                >
                  <m.div
                    style={{ x: ringParallaxX, y: ringParallaxY }}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <div
                      className="w-[270px] h-[270px] rounded-full border border-dashed opacity-30 animate-radar-spin"
                      style={{ borderColor: primaryHex }}
                    />
                    <div
                      className="absolute w-[200px] h-[200px] rounded-full border border-dotted opacity-35 animate-radar-spin-rev"
                      style={{ borderColor: secondaryHex }}
                    />
                  </m.div>

                  <div
                    className="pointer-events-none absolute bottom-0 w-72 h-16 blur-xl opacity-45"
                    style={{
                      background: `radial-gradient(ellipse at center, ${primaryHex}70 0%, transparent 72%)`,
                    }}
                  />

                  {shockwaveTick > 0 && !showVideo && (
                    <div
                      key={`fx-${shockwaveTick}`}
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div
                        className="w-44 h-44 rounded-full border-2 animate-equip-shockwave"
                        style={{ borderColor: primaryHex }}
                      />
                      <div
                        className="absolute inset-x-10 h-16 animate-holo-scan"
                        style={{
                          background: `linear-gradient(180deg, transparent, ${primaryHex}38, transparent)`,
                        }}
                      />
                    </div>
                  )}

                  {showVideo && selectedOutfit.showcaseVideo ? (
                    <iframe
                      title={selectedOutfit.name}
                      src={`https://www.youtube-nocookie.com/embed/${selectedOutfit.showcaseVideo}?autoplay=1&rel=0&modestbranding=1`}
                      className="w-full h-full rounded-xl border border-[#283040]"
                      allow="autoplay; encrypted-media; fullscreen"
                    />
                  ) : (
                    heroImg && (
                      <AnimatePresence mode="popLayout">
                        <m.div
                          key={`${selectedOutfit.id}-${activeVariantImg ?? 'base'}`}
                          initial={{ opacity: 0, scale: 0.9, y: 18 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.94, y: -12 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          style={{
                            rotateX: stageRotateX,
                            rotateY: stageRotateY,
                            transformStyle: 'preserve-3d',
                          }}
                          className="flex items-center justify-center h-full w-full"
                        >
                          <img
                            src={heroImg}
                            alt={selectedOutfit.name}
                            decoding="async"
                            onClick={() =>
                              onSelectItem(selectedOutfit, shopById.get(selectedOutfit.id))
                            }
                            className="animate-hero-float max-h-[370px] w-auto object-contain cursor-pointer drop-shadow-[0_14px_28px_rgba(0,0,0,0.65)]"
                          />
                        </m.div>
                      </AnimatePresence>
                    )
                  )}
                </div>

                {/* Bottom Edit Styles + Color Swatch Strip */}
                <div className="relative space-y-2 z-10">
                  {selectedOutfit.variants.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-display font-bold uppercase tracking-wider text-[#00E5FF] shrink-0 mr-1">
                        <Layers className="w-3 h-3" />
                        {ru ? 'СТИЛИ:' : 'STYLES:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('style', soundEnabled);
                          setActiveVariantImg(null);
                          setSelectedVariants({});
                          setShockwaveTick((n) => n + 1);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-display font-bold uppercase border cursor-pointer shrink-0 ${
                          !activeVariantImg && Object.keys(selectedVariants).length === 0
                            ? 'bg-[#00E5FF] border-[#00E5FF] text-[#0B0D11]'
                            : 'bg-[#161B24] border-[#283040] text-slate-300 hover:text-white'
                        }`}
                      >
                        {ru ? 'БАЗОВЫЙ' : 'DEFAULT'}
                      </button>
                      {selectedOutfit.variants.flatMap((ch) =>
                        ch.options.map((opt) => {
                          const myTags = unlockedVariants?.[selectedOutfit.id];
                          const isLocked =
                            ownedSet.has(selectedOutfit.id) &&
                            myTags &&
                            myTags.length > 0 &&
                            !myTags.some((ut) => ut.toLowerCase().endsWith(opt.tag.toLowerCase()));
                          const isChosenStyle =
                            selectedVariants[ch.channel] === opt.tag ||
                            (activeVariantImg === opt.image && Boolean(opt.image));
                          return (
                            <button
                              key={`${ch.channel}-${opt.tag}`}
                              type="button"
                              onClick={() => {
                                playUiSound('style', soundEnabled);
                                if (opt.image) setActiveVariantImg(opt.image);
                                if (!isLocked) {
                                  setSelectedVariants((prev) => ({
                                    ...prev,
                                    [ch.channel]: opt.tag,
                                  }));
                                }
                                setShockwaveTick((n) => n + 1);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-display font-bold uppercase border cursor-pointer shrink-0 ${
                                isChosenStyle
                                  ? 'bg-[#00E5FF] border-[#00E5FF] text-[#0B0D11]'
                                  : isLocked
                                    ? 'bg-[#10131A] border-[#283040] text-slate-500'
                                    : 'bg-[#161B24] border-[#283040] text-slate-300 hover:text-white'
                              }`}
                            >
                              {!isLocked && selectedVariants[ch.channel] === opt.tag && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0B0D11]" />
                              )}
                              {opt.image && (
                                <img
                                  src={toCachedImgUrl(selectedOutfit.id, opt.image)}
                                  alt={opt.name}
                                  decoding="async"
                                  className="w-4 h-4 rounded object-contain"
                                />
                              )}
                              <span>{opt.name}</span>
                              {isLocked && <Lock className="w-2.5 h-2.5 text-amber-400" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}

                  {outfitPalette.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#283040]/75">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-400">
                          {ru ? 'ПАЛИТРА (КЛИК — АКЦЕНТ):' : 'PALETTE (CLICK ACCENT):'}
                        </span>
                        {focusHex && (
                          <button
                            type="button"
                            onClick={() => setFocusHex(null)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/60 font-display text-[9px] font-bold uppercase text-[#00E5FF] cursor-pointer"
                          >
                            <Crosshair className="w-2.5 h-2.5" />
                            {ru ? 'СБРОС' : 'ALL'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {outfitPalette.slice(0, 4).map((sw, idx) => {
                          const isFocused = focusHex === sw.hex;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                playUiSound('style', soundEnabled);
                                setFocusHex((prev) => (prev === sw.hex ? null : sw.hex));
                              }}
                              title={
                                ru
                                  ? `Подбирать аксессуары под акцент ${sw.hex}`
                                  : `Lock accessory matching to ${sw.hex}`
                              }
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded transition-all cursor-pointer ${
                                isFocused
                                  ? 'bg-[#1D2536] border border-[#00E5FF] shadow-[0_0_10px_rgba(0,229,255,0.28)]'
                                  : 'bg-[#161B24] border border-[#283040] hover:border-slate-500'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-white/25"
                                style={{ backgroundColor: sw.hex }}
                              />
                              <span
                                className={`text-[10px] font-mono ${
                                  isFocused ? 'text-[#00E5FF] font-bold' : 'text-slate-300'
                                }`}
                              >
                                {sw.hex}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                {t(lang, 'comboPickOutfit')}
              </div>
            )}
          </SpotlightCard>

          {/* Compact Preset Dock + Full Searchable Preset, Community & DK1 Manager */}
          <div className="w-full max-w-full min-w-0 rounded-xl bg-[#10131A] border border-[#283040] px-3 py-2 shrink-0 flex items-center justify-between gap-2 overflow-hidden">
            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto pr-1">
              <span className="font-display text-[10px] font-bold uppercase tracking-wider text-[#FF7B1C] flex items-center gap-1 shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
                {ru ? 'ПРЕСЕТЫ:' : 'PRESETS:'}
              </span>
              {savedCombos.length === 0 && (gamePresets?.length ?? 0) === 0 && (
                <span className="text-[11px] text-slate-400 truncate">
                  {ru
                    ? 'Сохрани комбо, открой сборки сообщества или вставь код DK1'
                    : 'Save a combo, browse Community builds, or import a DK1 code'}
                </span>
              )}
              {(gamePresets ?? []).slice(0, savedCombos.length > 0 ? 2 : 4).map((preset, idx) => {
                const o = preset.outfitId ? itemById.get(preset.outfitId) : undefined;
                return (
                  <button
                    key={`fn-${preset.presetName}-${preset.outfitId ?? idx}-${idx}`}
                    type="button"
                    onClick={() => applyGamePreset(preset)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161B24] border border-[#00E5FF]/40 hover:border-[#00E5FF] cursor-pointer shrink-0"
                  >
                    <span className="px-1 py-0.2 rounded bg-[#00E5FF] text-[#0B0D11] font-mono text-[9px] font-bold">
                      FN
                    </span>
                    {o && (
                      <img
                        src={getCosmeticSmallThumb(o)}
                        alt={o.name}
                        decoding="async"
                        className="w-5 h-5 rounded object-contain"
                      />
                    )}
                    <span className="font-display text-[11px] font-bold uppercase text-white max-w-[110px] truncate">
                      {preset.presetName}
                    </span>
                  </button>
                );
              })}
              {savedCombos.slice(0, (gamePresets?.length ?? 0) > 0 ? 3 : 5).map((combo) => {
                const o = itemById.get(combo.outfitId);
                return (
                  <div
                    key={combo.id}
                    onClick={() => applySavedCombo(combo)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/60 cursor-pointer shrink-0"
                  >
                    {o && (
                      <img
                        src={getCosmeticSmallThumb(o)}
                        alt={o.name}
                        decoding="async"
                        className="w-5 h-5 rounded object-contain"
                      />
                    )}
                    <span className="font-display text-[11px] font-bold uppercase text-white max-w-[110px] truncate">
                      {combo.name}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#00E676]">
                      {combo.harmonyScore}%
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCombo(combo.id);
                      }}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer ml-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                playUiSound('tab', soundEnabled);
                setPresetsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161B24] hover:bg-[#1D2536] border border-[#00E5FF]/45 text-[#00E5FF] font-display text-[10px] font-bold uppercase tracking-wider shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              {ru
                ? `ХАБ / DK1 (${savedCombos.length + (gamePresets?.length ?? 0)})`
                : `HUB / DK1 (${savedCombos.length + (gamePresets?.length ?? 0)})`}
            </button>
          </div>
        </div>

        {/* ZONE 3: FORTNITE 3-COLUMN VISUAL TILE PICKER FOR ACTIVE SLOT */}
        <div className="vp-contain-column vp-container-inline flex flex-col rounded-xl bg-[#10131A] border border-[#283040] overflow-hidden min-h-0 min-w-0">
          <div className="p-2.5 border-b border-[#283040] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                {ru ? `ВЫБОР: ${activeSlotTitle?.ruLabel}` : `SELECT: ${activeSlotTitle?.enLabel}`}
              </span>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {tileCandidates.length}
              </span>
            </div>

            <SegmentedControl
              groupId="combo-picker-source"
              value={pickerSource}
              onChange={(next) => {
                playUiSound('tab', soundEnabled);
                setPickerSource(next);
              }}
              className="w-full"
              options={[
                {
                  value: 'locker',
                  label: ru ? 'МОЙ ШКАФЧИК' : 'MY LOCKER',
                  activeClassName: 'text-[#00E676]',
                },
                {
                  value: 'shop',
                  label: (
                    <>
                      <ShoppingBag className="w-3 h-3" />
                      {ru ? 'МАГАЗИН ДНЯ' : 'ITEM SHOP'}
                    </>
                  ),
                  activeClassName: 'text-[#FF7B1C]',
                },
              ]}
            />

            <div className="grid grid-cols-[1fr_130px] gap-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder={ru ? 'Поиск...' : 'Search...'}
                  className="w-full pl-8 pr-6 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
                {pickerQuery && (
                  <button
                    type="button"
                    onClick={() => setPickerQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <select
                value={pickerRarity}
                onChange={(e) => setPickerRarity(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-[11px] text-slate-200 focus:outline-none focus:border-[#00E5FF] truncate"
              >
                <option value="all">{ru ? 'Все редкости' : 'All Rarities'}</option>
                {rarityOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {ru ? opt.ru : opt.en} ({opt.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {pickerSource === 'locker' && !epicAccount && ownedSet.size === 0 && !loadingLocker ? (
            <div className="flex-1 flex flex-col items-center justify-center p-5 text-center gap-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                {ru
                  ? 'Войди через Epic Games, чтобы все твои скины, кирки и рюкзаки из Fortnite появились в шкафчике!'
                  : 'Sign in with Epic Games to load all your Fortnite skins, pickaxes, and back blings!'}
              </p>
              <button
                type="button"
                onClick={onOpenEpicLogin}
                className="py-2 px-4 rounded-lg bg-[#FF7B1C] text-[#0B0D11] font-display text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {ru ? 'ВОЙТИ В EPIC GAMES' : 'SIGN IN WITH EPIC'}
              </button>
            </div>
          ) : loadingLocker && tileCandidates.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#00E5FF]" />
            </div>
          ) : tileCandidates.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-4 text-xs text-slate-500 text-center">
              {ru ? 'В этой категории предметов не найдено' : 'No cosmetics found in this slot'}
            </div>
          ) : (
            <VirtualLockerTileGrid
              items={tileCandidates}
              selectedId={selectedSlotId}
              ownedSet={ownedSet}
              lang={lang}
              resetKey={`${activeSlot}|${pickerSource}|${pickerRarity}|${deferredQuery}|${selectedOutfitId ?? ''}|${focusHex ?? ''}`}
              onPick={(item) => {
                playUiSound('equip', soundEnabled);
                if (activeSlot === 'outfit') {
                  setSelectedOutfitId(item.id);
                  setActiveVariantImg(null);
                  setSelectedVariants({});
                  setShowVideo(false);
                } else {
                  const slotKey = activeSlot;
                  setSlots((prev) => {
                    const removing = prev[slotKey] === item.id;
                    if (slotKey === 'shoe' || slotKey === 'contrail') {
                      setClearedOptionalSlots((c) => ({ ...c, [slotKey]: removing }));
                    }
                    return {
                      ...prev,
                      [slotKey]: removing ? null : item.id,
                    };
                  });
                }
                setShockwaveTick((n) => n + 1);
              }}
              onInspect={(item, se) => onSelectItem(item, se)}
            />
          )}
        </div>
      </div>

      {presetsModalOpen && (
        <PresetsModal
          lang={lang}
          savedCombos={savedCombos}
          gamePresets={gamePresets ?? []}
          itemById={itemById}
          canOverwriteCurrent={Boolean(selectedOutfit && onUpdateCombo)}
          authorDisplayName={epicAccount?.displayName ?? null}
          onClose={() => setPresetsModalOpen(false)}
          onLoadSavedCombo={applySavedCombo}
          onLoadGamePreset={applyGamePreset}
          onTrySharePayload={applySharePayload}
          onImportCombos={(incoming) => onImportCombos?.(incoming)}
          onRenameCombo={(id, nextName) => onUpdateCombo?.(id, { name: nextName })}
          onOverwriteCombo={(id) => {
            if (!selectedOutfit || !onUpdateCombo) return;
            playUiSound('equip', soundEnabled);
            onUpdateCombo(id, {
              outfitId: selectedOutfit.id,
              backpackId: slots.backpack,
              pickaxeId: slots.pickaxe,
              gliderId: slots.glider,
              shoeId: slots.shoe,
              contrailId: slots.contrail,
              wrapId: slots.wrap,
              variants: Object.keys(selectedVariants).length > 0 ? selectedVariants : undefined,
              harmonyScore: overallHarmony || 90,
            });
            onNotifyToast?.('ok', ru ? 'Пресет обновлён текущим сетом!' : 'Preset overwritten!');
          }}
          onDeleteCombo={onDeleteCombo}
        />
      )}
    </div>
  );
});

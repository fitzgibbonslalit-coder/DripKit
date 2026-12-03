import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Globe,
  Heart,
  Loader2,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ActiveLobbyLoadout, CosmeticItem, Language, SavedCombo } from '../types/fortnite';
import type { CloudUserSummary, PublicComboEntry } from '../types/supabase';
import {
  copyTextReliable,
  decodeComboShareCode,
  encodeGamePresetCode,
  encodeSavedComboCode,
  exportPresetPackDownload,
  extractComboShareCodesFromText,
  parsePresetPackFile,
  payloadToSavedCombo,
  type ShareableComboPayload,
} from '../utils/comboShareCode';
import { getCosmeticSmallThumb, toCachedImgUrl } from '../utils/rarityVisuals';
import {
  deleteOwnCommunityCombo,
  fetchCommunityCombos,
  getCloudUser,
  isSupabaseConfigured,
  publishCommunityCombo,
  toggleCommunityComboLike,
} from '../utils/supabaseClient';
import { ModalDialog } from './ui/ModalDialog';

interface PresetsModalProps {
  lang: Language;
  savedCombos: SavedCombo[];
  gamePresets: ActiveLobbyLoadout[];
  itemById: Map<string, CosmeticItem>;
  canOverwriteCurrent: boolean;
  authorDisplayName?: string | null;
  onClose: () => void;
  onLoadSavedCombo: (combo: SavedCombo) => void;
  onLoadGamePreset: (preset: ActiveLobbyLoadout) => void;
  onTrySharePayload: (payload: ShareableComboPayload) => void;
  onImportCombos: (combos: SavedCombo[]) => void;
  onRenameCombo: (id: string, nextName: string) => void;
  onOverwriteCombo: (id: string) => void;
  onDeleteCombo: (id: string) => void;
}

type ModalSection = 'saved' | 'community' | 'fortnite';

export function PresetsModal({
  lang,
  savedCombos,
  gamePresets,
  itemById,
  canOverwriteCurrent,
  authorDisplayName,
  onClose,
  onLoadSavedCombo,
  onLoadGamePreset,
  onTrySharePayload,
  onImportCombos,
  onRenameCombo,
  onOverwriteCombo,
  onDeleteCombo,
}: PresetsModalProps) {
  const titleId = useId();
  const packInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [section, setSection] = useState<ModalSection>('saved');
  const [query, setQuery] = useState('');
  const [shareInput, setShareInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  // Community Hub (Supabase)
  const cloudEnabled = isSupabaseConfigured();
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(null);
  const [communitySort, setCommunitySort] = useState<'popular' | 'recent'>('popular');
  const [communityCombos, setCommunityCombos] = useState<PublicComboEntry[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [likingId, setLikingId] = useState<number | null>(null);

  const ru = lang === 'ru';
  const q = query.trim().toLowerCase();

  useEffect(() => {
    void getCloudUser().then(setCloudUser);
  }, []);

  const showBanner = useCallback((ok: boolean, text: string) => {
    setFeedback({ ok, text });
    setTimeout(() => setFeedback(null), 3600);
  }, []);

  const loadCommunityList = useCallback(async () => {
    if (!cloudEnabled) return;
    setCommunityLoading(true);
    setCommunityError(null);
    try {
      const rows = await fetchCommunityCombos({
        sort: communitySort,
        limit: 48,
      });
      setCommunityCombos(rows);
    } catch (err) {
      setCommunityError(err instanceof Error ? err.message : String(err));
    } finally {
      setCommunityLoading(false);
    }
  }, [cloudEnabled, communitySort]);

  useEffect(() => {
    if (section === 'community') {
      void loadCommunityList();
    }
  }, [section, loadCommunityList]);

  const handleCopyCode = async (rowId: string, code: string | null) => {
    if (!code) return;
    const ok = await copyTextReliable(code);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (ok) {
      setCopiedId(rowId);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    } else {
      showBanner(false, ru ? 'Не удалось скопировать в буфер обмена' : 'Clipboard copy failed');
    }
  };

  const handlePublishSavedCombo = async (combo: SavedCombo) => {
    if (!cloudEnabled || publishingId) return;
    setPublishingId(combo.id);
    try {
      const sk = itemById.get(combo.outfitId);
      await publishCommunityCombo({
        name: combo.name,
        authorDisplayName:
          authorDisplayName?.trim() || (ru ? 'Игрок DripKit' : 'DripKit Player'),
        outfitId: combo.outfitId,
        outfitName: sk?.name ?? combo.outfitId,
        outfitIcon: sk?.smallIcon ?? sk?.icon ?? null,
        backpackId: combo.backpackId,
        pickaxeId: combo.pickaxeId,
        gliderId: combo.gliderId,
        wrapId: combo.wrapId,
        shoeId: combo.shoeId ?? null,
        contrailId: combo.contrailId ?? null,
        variants: combo.variants,
        harmonyScore: combo.harmonyScore,
      });
      showBanner(
        true,
        ru
          ? `Сет «${combo.name}» опубликован в ленте сообщества!`
          : `"${combo.name}" published to Community Hub!`
      );
      if (section === 'community') {
        void loadCommunityList();
      }
    } catch (err) {
      showBanner(false, err instanceof Error ? err.message : String(err));
    } finally {
      setPublishingId(null);
    }
  };

  const handleToggleLike = async (entry: PublicComboEntry) => {
    if (likingId !== null) return;
    setLikingId(entry.id);
    try {
      const nextLiked = await toggleCommunityComboLike(entry.id, entry.likedByMe);
      setCommunityCombos((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                likedByMe: nextLiked,
                likesCount: Math.max(0, item.likesCount + (nextLiked ? 1 : -1)),
              }
            : item
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'AUTH_REQUIRED') {
        showBanner(
          false,
          ru
            ? 'Войди в DripKit Cloud в Настройках, чтобы оценивать сборки сообщества.'
            : 'Sign in to DripKit Cloud in Settings to like community combos.'
        );
      } else {
        showBanner(false, msg);
      }
    } finally {
      setLikingId(null);
    }
  };

  const handleDeletePublicCombo = async (entry: PublicComboEntry) => {
    try {
      await deleteOwnCommunityCombo(entry.id);
      setCommunityCombos((prev) => prev.filter((c) => c.id !== entry.id));
      showBanner(true, ru ? 'Публикация удалена' : 'Community combo removed');
    } catch (err) {
      showBanner(false, err instanceof Error ? err.message : String(err));
    }
  };

  const communityEntryToPayload = (entry: PublicComboEntry): ShareableComboPayload => {
    try {
      return decodeComboShareCode(entry.shareCode);
    } catch {
      return {
        name: entry.name,
        outfitId: entry.outfitId,
        backpackId: entry.backpackId,
        pickaxeId: entry.pickaxeId,
        gliderId: entry.gliderId,
        wrapId: entry.wrapId,
        shoeId: entry.shoeId,
        contrailId: entry.contrailId,
        variants: entry.variants,
        harmonyScore: entry.harmonyScore,
      };
    }
  };

  const handleDecodeAndAction = (mode: 'try' | 'save') => {
    if (!shareInput.trim()) return;
    try {
      const decoded = extractComboShareCodesFromText(shareInput);
      if (decoded.length === 0) {
        showBanner(
          false,
          ru
            ? 'Код DK1-... / VP1-... не распознан'
            : 'No valid DK1-... or VP1-... share code found'
        );
        return;
      }
      if (mode === 'try') {
        onTrySharePayload(decoded[0]);
        setShareInput('');
        onClose();
        return;
      }
      const imported = decoded.map((p, i) => payloadToSavedCombo(p, i));
      onImportCombos(imported);
      setShareInput('');
      showBanner(
        true,
        ru
          ? `Импортировано комбо по коду: ${imported.length}`
          : `Imported ${imported.length} combo(s) from code`
      );
    } catch {
      showBanner(
        false,
        ru
          ? 'Неверный или повреждённый код комбо (поддерживаются DK1-... и VP1-...)'
          : 'Invalid or corrupted DK1-... / VP1-... share code'
      );
    }
  };

  const handlePackFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const combos = parsePresetPackFile(String(reader.result ?? ''));
        if (combos.length === 0) {
          showBanner(false, ru ? 'В пакете не найдено пресетов' : 'No combos found in pack');
          return;
        }
        onImportCombos(combos);
        showBanner(
          true,
          ru
            ? `Пакет успешно загружен: +${combos.length} пресетов!`
            : `Preset pack imported: +${combos.length} combos!`
        );
      } catch {
        showBanner(
          false,
          ru ? 'Ошибка чтения пакета .dkpack.json' : 'Failed to parse preset pack'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredGame = useMemo(
    () =>
      gamePresets.filter((p) => {
        if (!q) return true;
        const sk = p.outfitId ? itemById.get(p.outfitId)?.name ?? '' : '';
        return p.presetName.toLowerCase().includes(q) || sk.toLowerCase().includes(q);
      }),
    [gamePresets, itemById, q]
  );

  const filteredSaved = useMemo(
    () =>
      savedCombos.filter((c) => {
        if (!q) return true;
        const sk = itemById.get(c.outfitId)?.name ?? '';
        return c.name.toLowerCase().includes(q) || sk.toLowerCase().includes(q);
      }),
    [savedCombos, itemById, q]
  );

  const filteredCommunity = useMemo(
    () =>
      communityCombos.filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.outfitName.toLowerCase().includes(q) ||
          c.authorDisplayName.toLowerCase().includes(q)
        );
      }),
    [communityCombos, q]
  );

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-4xl" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header + Pack Export/Import */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#161B24] border-b border-[#283040]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FF7B1C]" />
            <h1
              id={titleId}
              className="font-display text-sm font-bold uppercase tracking-wider text-white"
            >
              {ru ? 'ПРЕСЕТЫ, ОБЛАКО И КОДЫ DK1' : 'PRESET HUB, COMMUNITY & DK1 CODES'}
            </h1>
            <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#283040] font-mono text-[10px] text-slate-400">
              {savedCombos.length + gamePresets.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {savedCombos.length > 0 && (
              <button
                type="button"
                onClick={() => exportPresetPackDownload(savedCombos)}
                title={ru ? 'Экспортировать все комбо в файл .dkpack.json' : 'Export .dkpack.json'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B0E14] border border-[#283040] hover:border-[#00E5FF]/60 text-[11px] font-display font-bold uppercase text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00E5FF]" />
                {ru ? 'ПАКЕТ' : 'EXPORT PACK'}
              </button>
            )}
            <button
              type="button"
              onClick={() => packInputRef.current?.click()}
              title={ru ? 'Импортировать пакет .dkpack.json или список кодов' : 'Import pack'}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B0E14] border border-[#283040] hover:border-[#FF7B1C]/60 text-[11px] font-display font-bold uppercase text-slate-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#FF7B1C]" />
              {ru ? 'ИМПОРТ' : 'IMPORT PACK'}
            </button>
            <input
              ref={packInputRef}
              type="file"
              accept=".json,.txt"
              className="hidden"
              onChange={handlePackFileChange}
            />

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={ru ? 'Поиск по имени или скину...' : 'Search preset or skin...'}
                className="w-48 pl-8 pr-3 py-1 rounded-lg bg-[#0B0E14] border border-[#283040] text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              />
            </div>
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

        {/* Section Tabs */}
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 bg-[#121620] border-b border-[#283040] flex-wrap">
          <div className="inline-flex items-center gap-1 rounded-xl bg-[#0B0E14] border border-[#283040] p-1">
            <button
              type="button"
              onClick={() => setSection('saved')}
              className={`px-3 py-1.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide transition cursor-pointer ${
                section === 'saved'
                  ? 'bg-[#00E676]/20 text-[#5CFFAC] border border-[#00E676]/45'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {ru ? `Мои пресеты (${filteredSaved.length})` : `My Presets (${filteredSaved.length})`}
            </button>
            <button
              type="button"
              onClick={() => setSection('community')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide transition cursor-pointer ${
                section === 'community'
                  ? 'bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/45'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {ru ? 'Сборки сообщества' : 'Community Combos'}
            </button>
            <button
              type="button"
              onClick={() => setSection('fortnite')}
              className={`px-3 py-1.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide transition cursor-pointer ${
                section === 'fortnite'
                  ? 'bg-[#FF7B1C]/20 text-[#FF9E58] border border-[#FF7B1C]/45'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {ru ? `Из Fortnite (${filteredGame.length})` : `In-Game FN (${filteredGame.length})`}
            </button>
          </div>

          {section === 'community' && cloudEnabled && (
            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#283040] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCommunitySort('popular')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    communitySort === 'popular'
                      ? 'bg-[#FF7B1C]/20 text-[#FF9E58]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {ru ? 'Топ лайков' : 'Popular'}
                </button>
                <button
                  type="button"
                  onClick={() => setCommunitySort('recent')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    communitySort === 'recent'
                      ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {ru ? 'Свежие' : 'Recent'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => void loadCommunityList()}
                disabled={communityLoading}
                title={ru ? 'Обновить ленту' : 'Refresh feed'}
                className="p-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${communityLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Autonomous Offline Share Code Import Bar */}
          <div className="rounded-xl bg-[#161B24] border border-[#00E5FF]/35 p-3 space-y-2">
            <div className="text-[11px] font-display font-bold uppercase tracking-wider text-[#00E5FF]">
              {ru
                ? 'КОД СЕТА DK1 / VP1 (DISCORD / TELEGRAM / БЕЗ ЛОГИНА)'
                : 'SELF-CONTAINED COMBO SHARE CODE (DK1-... / VP1-...)'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={shareInput}
                onChange={(e) => setShareInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    handleDecodeAndAction('try');
                  }
                }}
                placeholder={
                  ru
                    ? 'Вставь один или несколько кодов DK1-... (или VP1-...)...'
                    : 'Paste one or multiple DK1-... (or VP1-...) combo codes...'
                }
                className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#283040] font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
              />
              <button
                type="button"
                disabled={!shareInput.trim()}
                onClick={() => handleDecodeAndAction('try')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00E5FF] disabled:opacity-40 text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {ru ? 'ПРИМЕРИТЬ' : 'TRY ON STAGE'}
              </button>
              <button
                type="button"
                disabled={!shareInput.trim()}
                onClick={() => handleDecodeAndAction('save')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF7B1C] disabled:opacity-40 text-[#0B0D11] font-display text-xs font-bold uppercase cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {ru ? 'В ПРЕСЕТЫ' : 'SAVE ALL'}
              </button>
            </div>
            {feedback && (
              <div
                role="status"
                className={`text-xs font-medium ${feedback.ok ? 'text-[#5CFFAC]' : 'text-rose-400'}`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          {/* SECTION 1: Saved DripKit Combos */}
          {section === 'saved' && (
            <div className="space-y-2.5">
              {filteredSaved.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#161B24] border border-[#283040] text-center space-y-1.5">
                  <div className="font-display text-xs font-bold uppercase text-slate-200">
                    {ru ? 'Пока нет сохранённых пресетов' : 'No saved presets yet'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {ru
                      ? 'Собери комбо на сцене и нажми «Пресет», вставь код DK1 выше или загляни во вкладку «Сборки сообщества».'
                      : 'Build a loadout in Combo Studio and click Save, paste a DK1 code above, or explore Community Combos.'}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredSaved.map((combo) => {
                    const sk = itemById.get(combo.outfitId);
                    const isEditing = editingId === combo.id;
                    const isRowCopied = copiedId === combo.id;
                    const isPublishing = publishingId === combo.id;

                    return (
                      <div
                        key={combo.id}
                        className="rounded-xl bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/55 p-3 flex items-center justify-between gap-3 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) return;
                            onLoadSavedCombo(combo);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-lg bg-[#0B0E14] border border-[#283040] shrink-0 overflow-hidden flex items-center justify-center">
                            {sk && (
                              <img
                                src={getCosmeticSmallThumb(sk)}
                                alt={sk.name}
                                decoding="async"
                                className="w-full h-full object-contain p-0.5"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <input
                                type="text"
                                value={draftName}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setDraftName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                    if (draftName.trim()) {
                                      onRenameCombo(combo.id, draftName.trim());
                                      setEditingId(null);
                                    }
                                  }
                                }}
                                className="w-full px-2 py-0.5 rounded bg-[#0B0E14] border border-[#00E5FF] text-xs text-white focus:outline-none"
                              />
                            ) : (
                              <div className="font-display text-xs font-bold uppercase text-white truncate">
                                {combo.name}
                              </div>
                            )}
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {sk ? sk.name : combo.outfitId} •{' '}
                              <span className="font-mono font-bold text-[#00E676]">
                                {combo.harmonyScore}%
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {cloudEnabled && (
                            <button
                              type="button"
                              disabled={isPublishing}
                              onClick={() => void handlePublishSavedCombo(combo)}
                              title={
                                ru
                                  ? 'Опубликовать в Сборках сообщества (Supabase)'
                                  : 'Publish to Community Combos'
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#FF7B1C] hover:bg-[#0B0E14] disabled:opacity-45 cursor-pointer"
                            >
                              {isPublishing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7B1C]" />
                              ) : (
                                <Share2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyCode(combo.id, encodeSavedComboCode(combo))
                            }
                            aria-label={
                              ru
                                ? `Скопировать код DK1 для ${combo.name}`
                                : `Copy DK1 code for ${combo.name}`
                            }
                            title={ru ? 'Скопировать код DK1' : 'Copy DK1 share code'}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              isRowCopied
                                ? 'bg-[#00E676]/20 text-[#00E676]'
                                : 'text-slate-400 hover:text-[#00E5FF] hover:bg-[#0B0E14]'
                            }`}
                          >
                            {isRowCopied ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (draftName.trim()) onRenameCombo(combo.id, draftName.trim());
                                setEditingId(null);
                              }}
                              title={ru ? 'Сохранить имя' : 'Save name'}
                              className="p-1.5 rounded-lg bg-[#00E676]/20 text-[#00E676] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(combo.id);
                                setDraftName(combo.name);
                              }}
                              title={ru ? 'Переименовать пресет' : 'Rename preset'}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#0B0E14] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canOverwriteCurrent && (
                            <button
                              type="button"
                              onClick={() => onOverwriteCombo(combo.id)}
                              title={
                                ru
                                  ? 'Перезаписать текущим сетом со сцены'
                                  : 'Overwrite with current stage loadout'
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#00E5FF] hover:bg-[#0B0E14] cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteCombo(combo.id)}
                            title={ru ? 'Удалить пресет' : 'Delete preset'}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-[#0B0E14] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: Community Public Combos (Supabase) */}
          {section === 'community' && (
            <div className="space-y-3">
              {!cloudEnabled ? (
                <div className="p-5 rounded-xl bg-[#161B24] border border-[#283040] text-center text-xs text-slate-400">
                  {ru
                    ? 'Лента сборок сообщества требует настроенных VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY в .env.'
                    : 'Community Combos require VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.'}
                </div>
              ) : communityLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#00E5FF]" />
                  <span className="font-display text-xs uppercase tracking-wider">
                    {ru ? 'Загружаем публичные сборки сообщества...' : 'Loading community combos...'}
                  </span>
                </div>
              ) : communityError ? (
                <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/45 flex items-center justify-between gap-3 text-xs text-rose-200">
                  <span>{communityError}</span>
                  <button
                    type="button"
                    onClick={() => void loadCommunityList()}
                    className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-semibold shrink-0 cursor-pointer"
                  >
                    {ru ? 'Повторить' : 'Retry'}
                  </button>
                </div>
              ) : filteredCommunity.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#161B24] border border-[#283040] text-center space-y-1.5">
                  <div className="font-display text-xs font-bold uppercase text-white">
                    {ru ? 'Пока нет опубликованных сборок' : 'No published combos yet'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {ru
                      ? 'Нажми «В ленту» на сцене конструктора или иконку публикации рядом с пресетом во вкладке «Мои пресеты»!'
                      : 'Click "Publish" on the stage or the Share icon next to any preset in "My Presets"!'}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredCommunity.map((entry) => {
                    const sk = itemById.get(entry.outfitId);
                    const thumbSrc = sk
                      ? getCosmeticSmallThumb(sk)
                      : entry.outfitIcon
                        ? toCachedImgUrl(entry.outfitId, entry.outfitIcon)
                        : '';
                    const accIds = [
                      entry.backpackId,
                      entry.pickaxeId,
                      entry.gliderId,
                      entry.shoeId,
                      entry.contrailId,
                      entry.wrapId,
                    ].filter((x): x is string => Boolean(x));
                    const rowKey = `pub-${entry.id}`;
                    const isCopied = copiedId === rowKey;
                    const isMine = Boolean(cloudUser && entry.authorUserId === cloudUser.id);

                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-[#161B24] border border-[#283040] hover:border-[#00E5FF]/55 p-3.5 flex flex-col justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-12 h-12 rounded-xl bg-[#0B0E14] border border-[#283040] shrink-0 overflow-hidden flex items-center justify-center">
                              {thumbSrc ? (
                                <img
                                  src={thumbSrc}
                                  alt={entry.outfitName}
                                  decoding="async"
                                  className="w-full h-full object-contain p-0.5"
                                />
                              ) : (
                                <Sparkles className="w-4 h-4 text-slate-500" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-display text-xs font-bold uppercase text-white truncate">
                                {entry.name}
                              </div>
                              <div className="text-[11px] text-slate-300 truncate">
                                {sk?.name ?? entry.outfitName} •{' '}
                                <span className="font-mono font-bold text-[#5CFFAC]">
                                  {entry.harmonyScore}%
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {ru ? 'Автор:' : 'By'} {entry.authorDisplayName}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={likingId === entry.id}
                            onClick={() => void handleToggleLike(entry)}
                            title={
                              cloudUser
                                ? ru
                                  ? 'Оценить сборку'
                                  : 'Like combo'
                                : ru
                                  ? 'Войди в DripKit Cloud в Настройках, чтобы ставить лайки'
                                  : 'Sign in to DripKit Cloud in Settings to like combos'
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-mono text-[11px] shrink-0 transition cursor-pointer ${
                              entry.likedByMe
                                ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                                : 'bg-[#0B0E14] border-[#283040] text-slate-300 hover:border-rose-400/50'
                            }`}
                          >
                            <Heart
                              className={`w-3 h-3 ${
                                entry.likedByMe ? 'fill-rose-400 text-rose-400' : ''
                              }`}
                            />
                            <span>{entry.likesCount}</span>
                          </button>
                        </div>

                        {accIds.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            {accIds.map((aid) => {
                              const acc = itemById.get(aid);
                              return (
                                <div
                                  key={`${entry.id}-${aid}`}
                                  title={acc?.name ?? aid}
                                  className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-[#283040] overflow-hidden flex items-center justify-center"
                                >
                                  {acc ? (
                                    <img
                                      src={getCosmeticSmallThumb(acc)}
                                      alt={acc.name}
                                      decoding="async"
                                      className="w-full h-full object-contain p-0.5"
                                    />
                                  ) : (
                                    <span className="text-[9px] font-mono text-slate-500">•</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#283040]/70">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onTrySharePayload(communityEntryToPayload(entry));
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/50 text-[#00E5FF] font-display text-[11px] font-bold uppercase cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              {ru ? 'Примерить' : 'Try'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const saved = payloadToSavedCombo(communityEntryToPayload(entry));
                                onImportCombos([saved]);
                                showBanner(
                                  true,
                                  ru
                                    ? `«${entry.name}» добавлено в Мои пресеты`
                                    : `"${entry.name}" saved to My Presets`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B0E14] hover:border-[#FF7B1C]/60 border border-[#283040] text-slate-200 font-display text-[11px] font-bold uppercase cursor-pointer"
                            >
                              <PlusCircle className="w-3 h-3 text-[#FF7B1C]" />
                              {ru ? 'Сохранить' : 'Save'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(rowKey, entry.shareCode)}
                              title={ru ? 'Скопировать код DK1' : 'Copy DK1 code'}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isCopied
                                  ? 'bg-[#00E676]/20 text-[#00E676]'
                                  : 'text-slate-400 hover:text-[#00E5FF] hover:bg-[#0B0E14]'
                              }`}
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => void handleDeletePublicCombo(entry)}
                                title={ru ? 'Удалить свою публикацию' : 'Delete your post'}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-[#0B0E14] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: Fortnite Server Presets */}
          {section === 'fortnite' && (
            <div className="space-y-2.5">
              {filteredGame.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#161B24] border border-[#283040] text-center text-xs text-slate-400">
                  {ru
                    ? 'Внутриигровые пресеты Fortnite появятся здесь после синхронизации аккаунта Epic Games.'
                    : 'In-game Fortnite presets appear here automatically once your Epic Games account is connected.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {filteredGame.map((preset, idx) => {
                    const sk = preset.outfitId ? itemById.get(preset.outfitId) : undefined;
                    const fnRowId = `fn-${idx}-${preset.presetName}`;
                    const isRowCopied = copiedId === fnRowId;
                    return (
                      <div
                        key={`fn-grid-${preset.presetName}-${idx}`}
                        className="rounded-xl bg-[#161B24] border border-[#00E5FF]/35 hover:border-[#00E5FF] p-2.5 flex items-center justify-between gap-2 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onLoadGamePreset(preset);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-lg bg-[#0B0E14] border border-[#283040] shrink-0 overflow-hidden flex items-center justify-center">
                            {sk && (
                              <img
                                src={getCosmeticSmallThumb(sk)}
                                alt={sk.name}
                                decoding="async"
                                className="w-full h-full object-contain p-0.5"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1 py-0.2 rounded bg-[#00E5FF] text-[#0B0D11] font-mono text-[9px] font-bold shrink-0">
                                FN
                              </span>
                              <span className="font-display text-xs font-bold uppercase text-white truncate">
                                {preset.presetName}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {sk ? sk.name : preset.outfitId ?? '—'}
                            </div>
                          </div>
                        </button>

                        {preset.outfitId && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyCode(fnRowId, encodeGamePresetCode(preset))
                            }
                            aria-label={
                              ru
                                ? `Скопировать код DK1 для ${preset.presetName}`
                                : `Copy DK1 code for ${preset.presetName}`
                            }
                            title={ru ? 'Скопировать код DK1' : 'Copy DK1 share code'}
                            className={`p-1.5 rounded-lg shrink-0 cursor-pointer ${
                              isRowCopied
                                ? 'bg-[#00E676]/20 text-[#00E676]'
                                : 'text-slate-400 hover:text-[#00E5FF] hover:bg-[#0B0E14]'
                            }`}
                          >
                            {isRowCopied ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}

import { useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ActiveLobbyLoadout, CosmeticItem, Language, SavedCombo } from '../types/fortnite';
import {
  copyTextReliable,
  encodeGamePresetCode,
  encodeSavedComboCode,
  exportPresetPackDownload,
  extractComboShareCodesFromText,
  parsePresetPackFile,
  payloadToSavedCombo,
  type ShareableComboPayload,
} from '../utils/comboShareCode';
import { getCosmeticSmallThumb } from '../utils/rarityVisuals';
import { ModalDialog } from './ui/ModalDialog';

interface PresetsModalProps {
  lang: Language;
  savedCombos: SavedCombo[];
  gamePresets: ActiveLobbyLoadout[];
  itemById: Map<string, CosmeticItem>;
  canOverwriteCurrent: boolean;
  onClose: () => void;
  onLoadSavedCombo: (combo: SavedCombo) => void;
  onLoadGamePreset: (preset: ActiveLobbyLoadout) => void;
  onTrySharePayload: (payload: ShareableComboPayload) => void;
  onImportCombos: (combos: SavedCombo[]) => void;
  onRenameCombo: (id: string, nextName: string) => void;
  onOverwriteCombo: (id: string) => void;
  onDeleteCombo: (id: string) => void;
}

export function PresetsModal({
  lang,
  savedCombos,
  gamePresets,
  itemById,
  canOverwriteCurrent,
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

  const [query, setQuery] = useState('');
  const [shareInput, setShareInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const ru = lang === 'ru';

  const q = query.trim().toLowerCase();

  const showBanner = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    setTimeout(() => setFeedback(null), 3200);
  };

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

  const handleDecodeAndAction = (mode: 'try' | 'save') => {
    if (!shareInput.trim()) return;
    try {
      const decoded = extractComboShareCodesFromText(shareInput);
      if (decoded.length === 0) {
        showBanner(false, ru ? 'Код VP1-... не распознан' : 'No valid VP1-... code found');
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
          ? 'Неверный или повреждённый код комбо (ожидается формат VP1-...)'
          : 'Invalid or corrupted VP1-... share code'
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
        showBanner(false, ru ? 'Ошибка чтения пакета .vppack.json' : 'Failed to parse preset pack');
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

  return (
    <ModalDialog labelledBy={titleId} maxWidthClass="max-w-3xl" onClose={onClose}>
      <div className="w-full rounded-2xl bg-[#10131A] border border-[#283040] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header + Pack Export/Import */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#161B24] border-b border-[#283040]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FF7B1C]" />
            <h1
              id={titleId}
              className="font-display text-sm font-bold uppercase tracking-wider text-white"
            >
              {ru ? 'ПРЕСЕТЫ И ОФЛАЙН-КОДЫ VP1' : 'PRESET MANAGER & VP1 SHARE CODES'}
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
                title={ru ? 'Экспортировать все комбо в файл .vppack.json' : 'Export .vppack.json'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B0E14] border border-[#283040] hover:border-[#00E5FF]/60 text-[11px] font-display font-bold uppercase text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00E5FF]" />
                {ru ? 'ПАКЕТ' : 'EXPORT PACK'}
              </button>
            )}
            <button
              type="button"
              onClick={() => packInputRef.current?.click()}
              title={ru ? 'Импортировать пакет .vppack.json или список кодов' : 'Import pack'}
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

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Autonomous Offline Share Code Import Bar */}
          <div className="rounded-xl bg-[#161B24] border border-[#00E5FF]/35 p-3 space-y-2">
            <div className="text-[11px] font-display font-bold uppercase tracking-wider text-[#00E5FF]">
              {ru
                ? 'АВТОНОМНЫЙ ОФЛАЙН-КОД СЕТА (БЕЗ ОБЛАКА — DISCORD / TELEGRAM)'
                : 'OFFLINE SELF-CONTAINED COMBO SHARE CODE (VP1-...)'}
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
                    ? 'Вставь один или несколько кодов VP1-... от друга...'
                    : 'Paste one or multiple VP1-... combo codes...'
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
                className={`text-xs font-medium ${feedback.ok ? 'text-[#00E676]' : 'text-rose-400'}`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          {/* Saved VaultPulse Combos */}
          <div className="space-y-2.5">
            <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00E676]">
              {ru
                ? `СОХРАНЁННЫЕ КОМБО VAULTPULSE (${filteredSaved.length})`
                : `SAVED VAULTPULSE COMBOS (${filteredSaved.length})`}
            </div>

            {filteredSaved.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#161B24] border border-[#283040] text-xs text-slate-400">
                {ru
                  ? 'Сохранённых локальных пресетов пока нет — нажми кнопку «Пресет» слева в Шкафчике или вставь код VP1 выше.'
                  : 'No saved local combos yet — click "Save" in Locker Studio or paste a VP1 code above.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredSaved.map((combo) => {
                  const sk = itemById.get(combo.outfitId);
                  const isEditing = editingId === combo.id;
                  const isRowCopied = copiedId === combo.id;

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
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(combo.id, encodeSavedComboCode(combo))}
                          aria-label={ru ? `Скопировать код VP1 для ${combo.name}` : `Copy VP1 code for ${combo.name}`}
                          title={ru ? 'Скопировать офлайн-код VP1' : 'Copy offline VP1 share code'}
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

          {/* Fortnite Server Presets */}
          {filteredGame.length > 0 && (
            <div className="space-y-2.5">
              <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                {ru
                  ? `ВНУТРИИГРОВЫЕ ПРЕСЕТЫ FORTNITE (${filteredGame.length})`
                  : `IN-GAME FORTNITE PRESETS (${filteredGame.length})`}
              </div>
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
                          aria-label={ru ? `Скопировать код VP1 для ${preset.presetName}` : `Copy VP1 code for ${preset.presetName}`}
                          title={ru ? 'Скопировать офлайн-код VP1' : 'Copy offline VP1 share code'}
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
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}

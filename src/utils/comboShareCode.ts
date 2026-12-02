import type { ActiveLobbyLoadout, SavedCombo } from '../types/fortnite';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

export interface ShareableComboPayload {
  name: string;
  harmonyScore: number;
  outfitId: string;
  backpackId: string | null;
  pickaxeId: string | null;
  gliderId: string | null;
  shoeId: string | null;
  contrailId: string | null;
  wrapId: string | null;
  variants?: Record<string, string>;
}

/**
 * 16-bit FNV-1a checksum folded from 32-bit FNV-1a over raw UTF-8 payload bytes.
 * Detects accidental truncation or character typos in pasted Discord/Telegram share codes.
 */
function fnv1aHex4(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const folded = ((hash >>> 16) ^ (hash & 0xffff)) & 0xffff;
  return folded.toString(16).padStart(4, '0');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  // Chunked 1-byte-per-code-unit binary string for `btoa` (Modern Web Guidance `js` compliant)
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function sanitizeField(val: string | null | undefined, maxLen = 80): string {
  if (!val) return '';
  return val.replace(/[\r\n|\t]/g, ' ').trim().slice(0, maxLen);
}

/**
 * Encodes a 7-slot Fortnite combo + Edit Styles into a compact self-contained offline code:
 * `VP1-<base64url>.<fnv4>`
 */
export function encodeComboShareCode(combo: ShareableComboPayload): string {
  const variantsStr = Object.entries(combo.variants ?? {})
    .filter(([ch, tag]) => ch && tag)
    .map(([ch, tag]) => `${encodeURIComponent(ch)}=${encodeURIComponent(tag)}`)
    .join(',');

  const wire = [
    '1',
    sanitizeField(combo.name, 48),
    String(Math.max(0, Math.min(100, Math.round(combo.harmonyScore || 90)))),
    sanitizeField(combo.outfitId),
    sanitizeField(combo.backpackId),
    sanitizeField(combo.pickaxeId),
    sanitizeField(combo.gliderId),
    sanitizeField(combo.shoeId),
    sanitizeField(combo.contrailId),
    sanitizeField(combo.wrapId),
    variantsStr,
  ].join('|');

  const bytes = utf8Encoder.encode(wire);
  return `VP1-${bytesToBase64Url(bytes)}.${fnv1aHex4(bytes)}`;
}

export function encodeSavedComboCode(combo: SavedCombo): string {
  return encodeComboShareCode({
    name: combo.name,
    harmonyScore: combo.harmonyScore,
    outfitId: combo.outfitId,
    backpackId: combo.backpackId,
    pickaxeId: combo.pickaxeId,
    gliderId: combo.gliderId,
    shoeId: combo.shoeId ?? null,
    contrailId: combo.contrailId ?? null,
    wrapId: combo.wrapId,
    variants: combo.variants,
  });
}

export function encodeGamePresetCode(preset: ActiveLobbyLoadout): string | null {
  if (!preset.outfitId) return null;
  return encodeComboShareCode({
    name: preset.presetName || 'FN Preset',
    harmonyScore: 92,
    outfitId: preset.outfitId,
    backpackId: preset.backpackId,
    pickaxeId: preset.pickaxeId,
    gliderId: preset.gliderId,
    shoeId: preset.shoeId ?? null,
    contrailId: preset.contrailId ?? null,
    wrapId: preset.wrapId,
  });
}

export function decodeComboShareCode(token: string): ShareableComboPayload {
  const trimmed = token.trim();
  const match = /^VP1-([A-Za-z0-9_-]+)\.([0-9a-fA-F]{4})$/.exec(trimmed);
  if (!match) {
    throw new Error('Invalid VP1 share code format');
  }
  const [, b64, expectedCrc] = match;
  const bytes = base64UrlToBytes(b64);
  const actualCrc = fnv1aHex4(bytes);
  if (actualCrc.toLowerCase() !== expectedCrc.toLowerCase()) {
    throw new Error('Share code checksum mismatch (truncated or modified)');
  }

  const wire = utf8Decoder.decode(bytes);
  const parts = wire.split('|');
  if (parts[0] !== '1' || parts.length < 10) {
    throw new Error('Unsupported VP1 share code version');
  }

  const outfitId = parts[3]?.trim() ?? '';
  if (!outfitId) {
    throw new Error('Share code has empty outfitId');
  }

  const variants: Record<string, string> = {};
  const rawVars = parts[10] ?? '';
  if (rawVars) {
    for (const pair of rawVars.split(',')) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const ch = decodeURIComponent(pair.slice(0, eqIdx));
        const tag = decodeURIComponent(pair.slice(eqIdx + 1));
        if (ch && tag) variants[ch] = tag;
      }
    }
  }

  const harmonyNum = Number.parseInt(parts[2] ?? '90', 10);

  return {
    name: parts[1]?.trim() || outfitId,
    harmonyScore: Number.isFinite(harmonyNum) ? Math.max(0, Math.min(100, harmonyNum)) : 90,
    outfitId,
    backpackId: parts[4]?.trim() || null,
    pickaxeId: parts[5]?.trim() || null,
    gliderId: parts[6]?.trim() || null,
    shoeId: parts[7]?.trim() || null,
    contrailId: parts[8]?.trim() || null,
    wrapId: parts[9]?.trim() || null,
    variants: Object.keys(variants).length > 0 ? variants : undefined,
  };
}

/**
 * Extracts and decodes all `VP1-...` tokens found inside arbitrary pasted chat/Discord text.
 */
export function extractComboShareCodesFromText(text: string): ShareableComboPayload[] {
  const re = /VP1-[A-Za-z0-9_-]+\.[0-9a-fA-F]{4}/g;
  const matches = text.match(re) ?? [];
  const results: ShareableComboPayload[] = [];
  for (const raw of matches) {
    try {
      results.push(decodeComboShareCode(raw));
    } catch {
      // skip invalid token if mixed with valid ones
    }
  }
  if (results.length === 0 && text.trim()) {
    // Throw a descriptive error when user pasted a single malformed token
    results.push(decodeComboShareCode(text.trim()));
  }
  return results;
}

export function payloadToSavedCombo(p: ShareableComboPayload, idxOffset = 0): SavedCombo {
  return {
    id: `combo-${Date.now()}-${idxOffset}`,
    name: p.name,
    outfitId: p.outfitId,
    backpackId: p.backpackId,
    pickaxeId: p.pickaxeId,
    gliderId: p.gliderId,
    shoeId: p.shoeId,
    contrailId: p.contrailId,
    wrapId: p.wrapId,
    variants: p.variants,
    harmonyScore: p.harmonyScore,
    createdAt: Date.now() + idxOffset,
  };
}

export interface PresetPackEnvelope {
  kind: 'vaultpulse-preset-pack';
  version: 1;
  exportedAt: string;
  count: number;
  combos: SavedCombo[];
  codes: string[];
}

export function exportPresetPackDownload(combos: SavedCombo[], filenamePrefix = 'vaultpulse-combos') {
  const payload: PresetPackEnvelope = {
    kind: 'vaultpulse-preset-pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    count: combos.length,
    combos,
    codes: combos.map(encodeSavedComboCode),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.vppack.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parsePresetPackFile(raw: string): SavedCombo[] {
  const trimmed = raw.trim();
  if (trimmed.startsWith('VP1-') || trimmed.includes('VP1-')) {
    try {
      const parsedJson = JSON.parse(trimmed) as Partial<PresetPackEnvelope>;
      if (Array.isArray(parsedJson?.combos)) {
        return parsedJson.combos.filter(
          (c): c is SavedCombo => Boolean(c && typeof c.outfitId === 'string' && c.outfitId)
        );
      }
    } catch {
      // Plain text list of VP1 codes
      return extractComboShareCodesFromText(trimmed).map((p, i) => payloadToSavedCombo(p, i));
    }
  }
  const parsed = JSON.parse(trimmed) as Partial<PresetPackEnvelope> & { savedCombos?: SavedCombo[] };
  const arr = Array.isArray(parsed.combos)
    ? parsed.combos
    : Array.isArray(parsed.savedCombos)
      ? parsed.savedCombos
      : [];
  return arr.filter(
    (c): c is SavedCombo => Boolean(c && typeof c.outfitId === 'string' && c.outfitId)
  );
}

/**
 * Reliable text clipboard helper with synchronous fallback (Modern Web Guidance `copy-button`).
 */
export async function copyTextReliable(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previousFocus = document.activeElement as HTMLElement | null;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } finally {
      field.remove();
      previousFocus?.focus({ preventScroll: true });
    }
  }
}

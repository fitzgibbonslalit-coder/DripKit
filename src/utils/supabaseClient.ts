import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  SavedCombo,
  ShopHistoryDay,
  ShopHistoryHighlight,
  ShopResponse,
  UserState,
} from '../types/fortnite';
import type {
  CloudUserSummary,
  Database,
  DuelHistoryRecord,
  Json,
  PublicComboEntry,
} from '../types/supabase';
import { encodeComboShareCode, encodeSavedComboCode } from './comboShareCode';
import { fetchShopHistory } from './tauriBridge';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_KEY = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim();

export const DONATION_ALERTS_URL =
  (import.meta.env.VITE_DONATION_ALERTS_URL ?? '').trim() ||
  'https://www.donationalerts.com/r/monkeyzxc';

const LOCAL_DUELS_KEY = 'dripkit_duel_history_v1';

let clientSingleton: SupabaseClient<Database> | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY && SUPABASE_URL.startsWith('https://'));
}

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured()) return null;
  if (!clientSingleton) {
    clientSingleton = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'dripkit_supabase_auth_v1',
      },
    });
  }
  return clientSingleton;
}

function parseVariantsJson(raw: Json | null | undefined): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && k && v) {
      out[k] = v;
    }
  }
  return out;
}

function parseStringArrayJson(raw: Json | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

// --- 1. CLOUD AUTHENTICATION (Email + Password / 6-digit OTP) ---

export async function getCloudUser(): Promise<CloudUserSummary | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb.auth.getSession();
    if (error || !data.session?.user) return null;
    return {
      id: data.session.user.id,
      email: data.session.user.email ?? null,
    };
  } catch {
    return null;
  }
}

export function subscribeCloudAuth(
  callback: (user: CloudUserSummary | null) => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      callback({
        id: session.user.id,
        email: session.user.email ?? null,
      });
    } else {
      callback(null);
    }
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signInCloudPassword(
  email: string,
  password: string
): Promise<CloudUserSummary> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase is not configured in .env');
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? 'Failed to sign in');
  }
  return { id: data.user.id, email: data.user.email ?? null };
}

export async function signUpCloudPassword(
  email: string,
  password: string
): Promise<{ user: CloudUserSummary | null; confirmationRequired: boolean }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase is not configured in .env');
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }
  const hasSession = Boolean(data.session?.user);
  return {
    user: hasSession && data.user ? { id: data.user.id, email: data.user.email ?? null } : null,
    confirmationRequired: !hasSession,
  };
}

export async function verifyCloudSignupOtp(
  email: string,
  token: string
): Promise<CloudUserSummary> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase is not configured in .env');
  const { data, error } = await sb.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'signup',
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? 'Invalid verification code');
  }
  return { id: data.user.id, email: data.user.email ?? null };
}

export async function signOutCloud(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

// --- 2. USER PROFILES & SAVED PRESETS BI-DIRECTIONAL SYNC ---

export async function syncStateToCloud(
  userState: UserState,
  seasonLevel = 0
): Promise<{ syncedPresets: number }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase not configured');
  const cloudUser = await getCloudUser();
  if (!cloudUser) throw new Error('Cloud account not signed in');

  const profilePayload: Database['public']['Tables']['user_profiles']['Insert'] = {
    user_id: cloudUser.id,
    epic_account_id: userState.epicAccount?.accountId ?? null,
    epic_display_name: userState.epicAccount?.displayName ?? null,
    locker_ids: userState.lockerIds,
    wishlist_ids: userState.wishlistIds,
    season_level: Math.max(0, seasonLevel),
    vbucks_balance: Math.max(0, userState.epicAccount?.vbucksBalance ?? 0),
    preferred_language: userState.settings.language,
    updated_at: new Date().toISOString(),
  };

  const { error: profErr } = await sb
    .from('user_profiles')
    .upsert(profilePayload, { onConflict: 'user_id' });
  if (profErr) {
    throw new Error(profErr.message);
  }

  if (userState.savedCombos.length > 0) {
    const presetRows: Database['public']['Tables']['saved_presets']['Insert'][] =
      userState.savedCombos.slice(0, 200).map((c) => ({
        user_id: cloudUser.id,
        client_preset_id: c.id,
        name: c.name.trim().slice(0, 80) || 'Combo',
        outfit_id: c.outfitId,
        backpack_id: c.backpackId,
        pickaxe_id: c.pickaxeId,
        glider_id: c.gliderId,
        wrap_id: c.wrapId,
        shoe_id: c.shoeId ?? null,
        contrail_id: c.contrailId ?? null,
        variants: (c.variants ?? {}) as Json,
        harmony_score: Math.max(0, Math.min(100, Math.round(c.harmonyScore))),
        share_code: encodeSavedComboCode(c),
        preset_created_at: c.createdAt,
        updated_at: new Date().toISOString(),
      }));

    const { error: presErr } = await sb
      .from('saved_presets')
      .upsert(presetRows, { onConflict: 'user_id,client_preset_id' });
    if (presErr) {
      throw new Error(presErr.message);
    }
  }

  return { syncedPresets: userState.savedCombos.length };
}

export async function pullStateFromCloud(): Promise<{
  lockerIds: string[];
  wishlistIds: string[];
  savedCombos: SavedCombo[];
} | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const cloudUser = await getCloudUser();
  if (!cloudUser) return null;

  const [profRes, presetsRes] = await Promise.all([
    sb.from('user_profiles').select('*').eq('user_id', cloudUser.id).maybeSingle(),
    sb
      .from('saved_presets')
      .select('*')
      .eq('user_id', cloudUser.id)
      .order('preset_created_at', { ascending: false })
      .limit(200),
  ]);

  if (profRes.error) throw new Error(profRes.error.message);
  if (presetsRes.error) throw new Error(presetsRes.error.message);

  const lockerIds = profRes.data ? parseStringArrayJson(profRes.data.locker_ids) : [];
  const wishlistIds = profRes.data ? parseStringArrayJson(profRes.data.wishlist_ids) : [];

  const savedCombos: SavedCombo[] = (presetsRes.data ?? []).map((row) => {
    const vars = parseVariantsJson(row.variants);
    return {
      id: row.client_preset_id,
      name: row.name,
      outfitId: row.outfit_id,
      backpackId: row.backpack_id,
      pickaxeId: row.pickaxe_id,
      gliderId: row.glider_id,
      wrapId: row.wrap_id,
      shoeId: row.shoe_id,
      contrailId: row.contrail_id,
      variants: Object.keys(vars).length > 0 ? vars : undefined,
      harmonyScore: row.harmony_score,
      createdAt: row.preset_created_at,
    };
  });

  return { lockerIds, wishlistIds, savedCombos };
}

export async function deletePresetFromCloud(clientPresetId: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const cloudUser = await getCloudUser();
  if (!cloudUser) return;
  await sb
    .from('saved_presets')
    .delete()
    .eq('user_id', cloudUser.id)
    .eq('client_preset_id', clientPresetId);
}

// --- 3. PUBLIC COMMUNITY COMBOS & LIKES ---

export async function fetchCommunityCombos(params?: {
  outfitId?: string;
  sort?: 'popular' | 'recent';
  limit?: number;
}): Promise<PublicComboEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];

  const cloudUser = await getCloudUser();
  let query = sb.from('public_combos').select('*');

  if (params?.outfitId) {
    query = query.eq('outfit_id', params.outfitId);
  }
  if (params?.sort === 'recent') {
    query = query.order('created_at', { ascending: false });
  } else {
    query = query
      .order('likes_count', { ascending: false })
      .order('created_at', { ascending: false });
  }

  const { data, error } = await query.limit(params?.limit ?? 40);
  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to fetch community combos');
  }

  let likedComboIds = new Set<number>();
  if (cloudUser && data.length > 0) {
    const ids = data.map((r) => r.id);
    const { data: likeRows } = await sb
      .from('public_combo_likes')
      .select('combo_id')
      .eq('user_id', cloudUser.id)
      .in('combo_id', ids);
    if (likeRows) {
      likedComboIds = new Set(likeRows.map((l) => l.combo_id));
    }
  }

  return data.map((row) => ({
    id: row.id,
    authorUserId: row.author_user_id,
    authorDisplayName: row.author_display_name,
    name: row.name,
    outfitId: row.outfit_id,
    outfitName: row.outfit_name,
    outfitIcon: row.outfit_icon,
    backpackId: row.backpack_id,
    pickaxeId: row.pickaxe_id,
    gliderId: row.glider_id,
    wrapId: row.wrap_id,
    shoeId: row.shoe_id,
    contrailId: row.contrail_id,
    variants: parseVariantsJson(row.variants),
    harmonyScore: row.harmony_score,
    shareCode: row.share_code,
    likesCount: row.likes_count,
    likedByMe: likedComboIds.has(row.id),
    createdAt: row.created_at,
  }));
}

export async function publishCommunityCombo(input: {
  name: string;
  authorDisplayName: string;
  outfitId: string;
  outfitName: string;
  outfitIcon: string | null;
  backpackId: string | null;
  pickaxeId: string | null;
  gliderId: string | null;
  wrapId: string | null;
  shoeId: string | null;
  contrailId: string | null;
  variants?: Record<string, string>;
  harmonyScore: number;
}): Promise<PublicComboEntry> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase is not configured');

  const cloudUser = await getCloudUser();
  const cleanName = input.name.trim().slice(0, 80);
  const finalName = cleanName.length >= 2 ? cleanName : `${input.outfitName} Set`.slice(0, 80);
  const cleanAuthor =
    input.authorDisplayName.trim().slice(0, 48) ||
    (cloudUser?.email ? cloudUser.email.split('@')[0].slice(0, 32) : 'Looper');

  const shareCode = encodeComboShareCode({
    name: finalName,
    harmonyScore: input.harmonyScore,
    outfitId: input.outfitId,
    backpackId: input.backpackId,
    pickaxeId: input.pickaxeId,
    gliderId: input.gliderId,
    shoeId: input.shoeId,
    contrailId: input.contrailId,
    wrapId: input.wrapId,
    variants: input.variants,
  });

  const existing = await sb
    .from('public_combos')
    .select('*')
    .eq('share_code', shareCode)
    .maybeSingle();

  if (existing.data) {
    const r = existing.data;
    return {
      id: r.id,
      authorUserId: r.author_user_id,
      authorDisplayName: r.author_display_name,
      name: r.name,
      outfitId: r.outfit_id,
      outfitName: r.outfit_name,
      outfitIcon: r.outfit_icon,
      backpackId: r.backpack_id,
      pickaxeId: r.pickaxe_id,
      gliderId: r.glider_id,
      wrapId: r.wrap_id,
      shoeId: r.shoe_id,
      contrailId: r.contrail_id,
      variants: parseVariantsJson(r.variants),
      harmonyScore: r.harmony_score,
      shareCode: r.share_code,
      likesCount: r.likes_count,
      likedByMe: false,
      createdAt: r.created_at,
    };
  }

  const rowToInsert: Database['public']['Tables']['public_combos']['Insert'] = {
    author_user_id: cloudUser?.id ?? null,
    author_display_name: cleanAuthor,
    name: finalName,
    outfit_id: input.outfitId,
    outfit_name: input.outfitName.trim().slice(0, 120) || input.outfitId,
    outfit_icon: input.outfitIcon,
    backpack_id: input.backpackId,
    pickaxe_id: input.pickaxeId,
    glider_id: input.gliderId,
    wrap_id: input.wrapId,
    shoe_id: input.shoeId,
    contrail_id: input.contrailId,
    variants: (input.variants ?? {}) as Json,
    harmony_score: Math.max(0, Math.min(100, Math.round(input.harmonyScore))),
    share_code: shareCode,
    likes_count: 0,
  };

  const { data, error } = await sb
    .from('public_combos')
    .insert(rowToInsert)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to publish combo');
  }

  return {
    id: data.id,
    authorUserId: data.author_user_id,
    authorDisplayName: data.author_display_name,
    name: data.name,
    outfitId: data.outfit_id,
    outfitName: data.outfit_name,
    outfitIcon: data.outfit_icon,
    backpackId: data.backpack_id,
    pickaxeId: data.pickaxe_id,
    gliderId: data.glider_id,
    wrapId: data.wrap_id,
    shoeId: data.shoe_id,
    contrailId: data.contrail_id,
    variants: parseVariantsJson(data.variants),
    harmonyScore: data.harmony_score,
    shareCode: data.share_code,
    likesCount: data.likes_count,
    likedByMe: false,
    createdAt: data.created_at,
  };
}

export async function toggleCommunityComboLike(
  comboId: number,
  currentlyLiked: boolean
): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase not configured');
  const cloudUser = await getCloudUser();
  if (!cloudUser) {
    throw new Error('AUTH_REQUIRED');
  }

  if (currentlyLiked) {
    const { error } = await sb
      .from('public_combo_likes')
      .delete()
      .eq('combo_id', comboId)
      .eq('user_id', cloudUser.id);
    if (error) throw new Error(error.message);
    return false;
  }

  const { error } = await sb.from('public_combo_likes').insert({
    combo_id: comboId,
    user_id: cloudUser.id,
  });
  if (error) throw new Error(error.message);
  return true;
}

export async function deleteOwnCommunityCombo(comboId: number): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb.from('public_combos').delete().eq('id', comboId);
  if (error) throw new Error(error.message);
}

// --- 4. SHOP HISTORY SNAPSHOTS CLOUD ARCHIVE ---

function buildClientShopSnapshot(shop: ShopResponse): ShopHistoryDay {
  const rawDate = shop.date.trim();
  const date =
    /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

  const vaulted150Count = shop.items.filter(
    (s) => s.item.rarityStats.returnGapDays >= 150
  ).length;
  const positivePrices = shop.items.map((s) => s.finalPrice).filter((p) => p > 0);
  const minPrice = positivePrices.length > 0 ? Math.min(...positivePrices) : 0;
  const maxGapDays = shop.items.reduce(
    (mx, s) => Math.max(mx, s.item.rarityStats.returnGapDays),
    0
  );

  const secMap = new Map<string, number>();
  for (const s of shop.items) {
    if (s.sectionName) {
      secMap.set(s.sectionName, (secMap.get(s.sectionName) ?? 0) + 1);
    }
  }
  const topSections = Array.from(secMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6);

  const highlights: ShopHistoryHighlight[] = [...shop.items]
    .sort(
      (a, b) =>
        b.item.rarityStats.returnGapDays - a.item.rarityStats.returnGapDays ||
        b.finalPrice - a.finalPrice ||
        a.item.name.localeCompare(b.item.name)
    )
    .slice(0, 18)
    .map((s) => ({
      id: s.item.id,
      name: s.item.name,
      itemType: s.item.itemType,
      rarity: s.item.rarity,
      rarityDisplay: s.item.rarityDisplay,
      finalPrice: s.finalPrice,
      returnGapDays: s.item.rarityStats.returnGapDays,
      sectionName: s.sectionName,
      icon: s.item.smallIcon ?? s.item.icon,
    }));

  return {
    date,
    recordedAt: shop.fetchedAt || Math.floor(Date.now() / 1000),
    totalItems: shop.items.length,
    vaulted150Count,
    minPrice,
    maxGapDays,
    topSections,
    highlights,
  };
}

export async function syncTodayShopToCloud(shop: ShopResponse): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || shop.items.length === 0) return;

  const snap = buildClientShopSnapshot(shop);
  const { data: existing } = await sb
    .from('shop_history_snapshots')
    .select('shop_date')
    .eq('shop_date', snap.date)
    .maybeSingle();

  if (existing) return;

  const cloudUser = await getCloudUser();
  await sb.from('shop_history_snapshots').insert({
    shop_date: snap.date,
    recorded_at: snap.recordedAt,
    total_items: snap.totalItems,
    vaulted_150_count: snap.vaulted150Count,
    min_price: snap.minPrice,
    max_gap_days: snap.maxGapDays,
    top_sections: snap.topSections as unknown as Json,
    highlights: snap.highlights as unknown as Json,
    submitted_by: cloudUser?.id ?? null,
  });
}

export async function fetchMergedShopHistory(): Promise<{
  days: ShopHistoryDay[];
  cloudCount: number;
}> {
  const [localDays, cloudRes] = await Promise.all([
    fetchShopHistory().catch(() => [] as ShopHistoryDay[]),
    (async () => {
      const sb = getSupabaseClient();
      if (!sb) return [] as ShopHistoryDay[];
      const { data, error } = await sb
        .from('shop_history_snapshots')
        .select('*')
        .order('shop_date', { ascending: false })
        .limit(90);
      if (error || !data) return [] as ShopHistoryDay[];
      return data.map((r) => ({
        date: r.shop_date,
        recordedAt: r.recorded_at,
        totalItems: r.total_items,
        vaulted150Count: r.vaulted_150_count,
        minPrice: r.min_price,
        maxGapDays: r.max_gap_days,
        topSections: Array.isArray(r.top_sections)
          ? (r.top_sections as [string, number][])
          : [],
        highlights: Array.isArray(r.highlights)
          ? (r.highlights as unknown as ShopHistoryHighlight[])
          : [],
      }));
    })(),
  ]);

  const byDate = new Map<string, ShopHistoryDay>();
  for (const d of cloudRes) {
    byDate.set(d.date, d);
  }
  for (const d of localDays) {
    const cur = byDate.get(d.date);
    if (!cur || d.highlights.length >= cur.highlights.length) {
      byDate.set(d.date, d);
    }
  }

  const merged = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  return { days: merged, cloudCount: cloudRes.length };
}

// --- 5. FRIEND DUELS TELEMETRY HISTORY ---

function readLocalDuels(): DuelHistoryRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_DUELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DuelHistoryRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalDuels(records: DuelHistoryRecord[]): void {
  try {
    localStorage.setItem(LOCAL_DUELS_KEY, JSON.stringify(records.slice(0, 40)));
  } catch {
    // ignore quota errors
  }
}

export async function recordFriendDuel(
  entry: Omit<DuelHistoryRecord, 'id' | 'createdAt'>
): Promise<DuelHistoryRecord> {
  const created: DuelHistoryRecord = {
    ...entry,
    id: `duel-${Date.now()}-${entry.opponentAccountId.slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };

  const existing = readLocalDuels().filter(
    (d) =>
      !(
        d.meAccountId === entry.meAccountId &&
        d.opponentAccountId === entry.opponentAccountId &&
        Date.now() - Date.parse(d.createdAt) < 120_000
      )
  );
  writeLocalDuels([created, ...existing]);

  const sb = getSupabaseClient();
  const cloudUser = await getCloudUser();
  if (sb && cloudUser) {
    const { data } = await sb
      .from('friend_duels')
      .insert({
        user_id: cloudUser.id,
        me_account_id: entry.meAccountId,
        me_display_name: entry.meDisplayName,
        opponent_account_id: entry.opponentAccountId,
        opponent_display_name: entry.opponentDisplayName,
        me_kd: Number(entry.meKd.toFixed(2)),
        opponent_kd: Number(entry.opponentKd.toFixed(2)),
        me_wins: Math.max(0, Math.round(entry.meWins)),
        opponent_wins: Math.max(0, Math.round(entry.opponentWins)),
        me_winrate: Number(entry.meWinrate.toFixed(2)),
        opponent_winrate: Number(entry.opponentWinrate.toFixed(2)),
        me_top_rank: entry.meTopRank,
        opponent_top_rank: entry.opponentTopRank,
        score_me: entry.scoreMe,
        score_opponent: entry.scoreOpponent,
        stats_private: entry.statsPrivate,
      })
      .select('id')
      .maybeSingle();

    if (data?.id) {
      created.cloudId = data.id;
    }
  }

  return created;
}

export async function fetchFriendDuelHistory(): Promise<{
  records: DuelHistoryRecord[];
  syncedWithCloud: boolean;
}> {
  const local = readLocalDuels();
  const sb = getSupabaseClient();
  const cloudUser = await getCloudUser();

  if (!sb || !cloudUser) {
    return { records: local, syncedWithCloud: false };
  }

  const { data, error } = await sb
    .from('friend_duels')
    .select('*')
    .eq('user_id', cloudUser.id)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error || !data) {
    return { records: local, syncedWithCloud: false };
  }

  const cloudRecords: DuelHistoryRecord[] = data.map((r) => ({
    id: `cloud-${r.id}`,
    cloudId: r.id,
    meAccountId: r.me_account_id,
    meDisplayName: r.me_display_name,
    opponentAccountId: r.opponent_account_id,
    opponentDisplayName: r.opponent_display_name,
    meKd: Number(r.me_kd),
    opponentKd: Number(r.opponent_kd),
    meWins: r.me_wins,
    opponentWins: r.opponent_wins,
    meWinrate: Number(r.me_winrate),
    opponentWinrate: Number(r.opponent_winrate),
    meTopRank: r.me_top_rank,
    opponentTopRank: r.opponent_top_rank,
    scoreMe: r.score_me,
    scoreOpponent: r.score_opponent,
    statsPrivate: r.stats_private,
    createdAt: r.created_at,
  }));

  const seenKeys = new Set(
    cloudRecords.map(
      (r) => `${r.opponentAccountId}|${r.scoreMe}-${r.scoreOpponent}|${r.createdAt.slice(0, 16)}`
    )
  );
  const merged = [...cloudRecords];
  for (const l of local) {
    const k = `${l.opponentAccountId}|${l.scoreMe}-${l.scoreOpponent}|${l.createdAt.slice(0, 16)}`;
    if (!seenKeys.has(k)) {
      merged.push(l);
    }
  }
  merged.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { records: merged.slice(0, 30), syncedWithCloud: true };
}

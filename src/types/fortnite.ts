export type Language = 'ru' | 'en';
export type WindowMode = 'widget' | 'hub';
export type StartMode = 'widget' | 'hub' | 'tray';

export type VaultTier =
  | 'og_return'
  | 'rare_return'
  | 'notable'
  | 'debut'
  | 'recent'
  | 'exclusive';

export interface RarityStats {
  returnGapDays: number;
  daysSinceLastSeen: number;
  appearances: number;
  firstSeen: string | null;
  lastSeen: string | null;
  previousSeen: string | null;
  recentHistory: string[];
  vaultTier: VaultTier;
}

export interface VariantOption {
  tag: string;
  name: string;
  image: string | null;
}

export interface CosmeticVariantChannel {
  channel: string;
  styleType: string;
  options: VariantOption[];
}

export interface CosmeticItem {
  id: string;
  name: string;
  description: string;
  itemType: string;
  typeDisplay: string;
  rarity: string;
  rarityDisplay: string;
  setName: string | null;
  chapter: string | null;
  season: string | null;
  introducedText: string | null;
  smallIcon: string | null;
  icon: string | null;
  featured: string | null;
  showcaseVideo: string | null;
  variants: CosmeticVariantChannel[];
  added: string | null;
  rarityStats: RarityStats;
}

export interface ShopItem {
  item: CosmeticItem;
  regularPrice: number;
  finalPrice: number;
  discountAmount: number;
  isBundleOnly: boolean;
  bundleName: string | null;
  bundlePrice: number | null;
  bundleImage: string | null;
  renderImages: string[];
  sectionName: string;
  inDate: string | null;
  outDate: string | null;
  accentColor: string | null;
}

export interface ShopResponse {
  date: string;
  vbuckIcon: string | null;
  language: string;
  fetchedAt: number;
  totalEntries: number;
  items: ShopItem[];
}

export interface NewCosmeticsResponse {
  build: string;
  date: string;
  language: string;
  fetchedAt: number;
  items: CosmeticItem[];
}

export interface CatalogResponse {
  language: string;
  fetchedAt: number;
  total: number;
  items: CosmeticItem[];
}

export interface PaletteSwatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  weight: number;
  l: number;
  a: number;
  bLab: number;
}

export type PaletteMap = Record<string, PaletteSwatch[]>;

export interface SavedCombo {
  id: string;
  name: string;
  outfitId: string;
  backpackId: string | null;
  pickaxeId: string | null;
  wrapId: string | null;
  gliderId: string | null;
  shoeId?: string | null;
  contrailId?: string | null;
  variants?: Record<string, string>;
  harmonyScore: number;
  createdAt: number;
}

export interface UserSettings {
  language: Language;
  startMode: StartMode;
  alwaysOnTop: boolean;
  closeToTray: boolean;
  notifyWishlist: boolean;
  autostart: boolean;
  soundFx: boolean;
  fortniteApiKey?: string | null;
}

export interface EpicAccountSummary {
  accountId: string;
  displayName: string;
  vbucksBalance: number;
  lastSyncedAt: number;
  syncedCount: number;
}

export interface EpicDeviceCodeSession {
  deviceCode: string;
  userCode: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
}

export interface EpicSyncResult {
  account: EpicAccountSummary;
  syncedLockerIds: string[];
}

export type EpicPollStatus =
  | { status: 'pending' }
  | { status: 'authorized'; result: EpicSyncResult }
  | { status: 'expired'; message: string };

export interface UserState {
  lockerIds: string[];
  wishlistIds: string[];
  savedCombos: SavedCombo[];
  settings: UserSettings;
  lastNotifiedShopDate: string | null;
  epicAccount?: EpicAccountSummary | null;
}

export interface PlatformInfo {
  os: string;
  isWayland: boolean;
  isHyprland: boolean;
  desktop: string;
  desktopWidgetAvailable: boolean;
}

export interface CatalogQueryParams {
  language: Language;
  pool: 'owned' | 'wishlist' | 'all' | 'custom';
  customPoolIds?: string[];
  query: string;
  itemType: string;
  rarity: string;
  chapter: string;
  onlyStyles: boolean;
  onlyExclusive: boolean;
  onlyVaulted300: boolean;
  sort: 'rarity' | 'vault_days' | 'newest' | 'oldest_og' | 'styles' | 'name';
  offset: number;
  limit: number;
}

export interface CatalogPageResponse {
  total: number;
  poolTotal: number;
  items: CosmeticItem[];
  typeCounts: Record<string, number>;
  rarityCounts: Record<string, number>;
  chapters: string[];
  exclusiveOwnedCount: number;
  rarestOwnedName: string | null;
  rarestOwnedDays: number;
}

export interface IpcCommand {
  action: string;
  itemId: string | null;
  tab: string | null;
}

export interface ComboMatchResult {
  score: number;
  sameSet: boolean;
  reason: 'same_set' | 'palette_harmony' | 'accent_match';
  sharedSwatches: [string, string][];
}

export interface ShopLockerMatch {
  shopItem: ShopItem;
  matchedOutfit: CosmeticItem;
  match: ComboMatchResult;
}

export interface PastSeasonStat {
  seasonNumber: number;
  numWins: number;
  seasonLevel: number;
  bookLevel: number;
  purchasedVip: boolean;
}

export interface RankedTrackInfo {
  trackId: string;
  modeRu: string;
  modeEn: string;
  division: number;
  divisionNameRu: string;
  divisionNameEn: string;
  divisionColor: string;
  progressPct: number;
  playerRanking: number | null;
}

export interface BrModeStat {
  modeId: string;
  labelRu: string;
  labelEn: string;
  wins: number;
  kills: number;
  deaths: number;
  matches: number;
  kd: number;
  winrate: number;
  hoursPlayed: number;
}

export interface VbucksPlatformEntry {
  platform: string;
  source: string;
  amount: number;
}

export interface MtxPurchaseRecord {
  purchaseId: string;
  purchaseDate: string;
  totalMtxPaid: number;
  freeRefundEligible: boolean;
  isRefunded: boolean;
  lootIds: string[];
  lootNames: string[];
}

export interface StwQuestEntry {
  name: string;
  vbucks: number;
}

export interface EpicFriendItem {
  accountId: string;
  displayName: string;
}

export interface ActiveLobbyLoadout {
  presetName: string;
  outfitId: string | null;
  backpackId: string | null;
  pickaxeId: string | null;
  gliderId: string | null;
  wrapId: string | null;
  shoeId?: string | null;
  contrailId?: string | null;
}

export interface LockerValuation {
  totalVbucksValue: number;
  shopItemsCount: number;
  exclusiveItemsCount: number;
  outfitsCount: number;
  pickaxesCount: number;
  backblingsCount: number;
  glidersCount: number;
  emotesCount: number;
  wrapsCount: number;
}

export interface EpicFullDashboard {
  accountId: string;
  displayName: string;
  fetchedAt: number;
  seasonNumber: number;
  seasonLevel: number;
  accountLevel: number;
  bookLevel: number;
  bookPurchased: boolean;
  battlestars: number;
  xp: number;
  superchargedXp: number;
  hasVictoryCrown: boolean;
  crownedWins: number;
  totalCrownsBestowed: number;
  pastSeasons: PastSeasonStat[];
  favoriteIds: string[];
  archivedIds: string[];
  unlockedVariants: Record<string, string[]>;
  activeLoadout: ActiveLobbyLoadout;
  gamePresets: ActiveLobbyLoadout[];
  valuation: LockerValuation;
  vbucksTotal: number;
  vbucksBreakdown: VbucksPlatformEntry[];
  refundCredits: number;
  refundsUsed: number;
  nextRefundDate: string | null;
  dailyGiftsRemaining: number;
  giftsSentTotal: number;
  giftsReceivedTotal: number;
  affiliateSlug: string | null;
  affiliateSetTime: string | null;
  purchases: MtxPurchaseRecord[];
  stwOwned: boolean;
  stwFounder: boolean;
  stwDailyQuests: StwQuestEntry[];
  rankedTracks: RankedTrackInfo[];
  brStats: BrModeStat[];
  friends: EpicFriendItem[];
  friendsTotal: number;
}

export interface JamTrackItem {
  id: string;
  title: string;
  artist: string;
  releaseYear: number | null;
  durationSec: number;
  albumArt: string | null;
  isOwned: boolean;
}

export interface CarCosmeticItem {
  id: string;
  name: string;
  vehicleType: string;
  rarityDisplay: string;
  icon: string | null;
  isOwned: boolean;
}

export interface MapPoiItem {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface BrNewsEntry {
  id: string;
  title: string;
  tabTitle: string | null;
  body: string;
  image: string | null;
}

export interface IslandNewsPayload {
  fetchedAt: number;
  mapImagePois: string | null;
  mapImageBlank: string | null;
  pois: MapPoiItem[];
  news: BrNewsEntry[];
}

export interface EquipVariantChoice {
  channel: string;
  tag: string;
}

export interface FriendComparisonProfile {
  accountId: string;
  displayName: string;
  statsPrivate: boolean;
  rankedTracks: RankedTrackInfo[];
  brStats: BrModeStat[];
}

export interface CalendarEventEntry {
  eventType: string;
  label: string;
  activeSince: string | null;
  activeUntil: string | null;
}

export interface FortniteCalendarPayload {
  fetchedAt: number;
  seasonNumber: number;
  seasonBegin: string | null;
  seasonEnd: string | null;
  dailyStoreEnd: string | null;
  stwWeeklyStoreEnd: string | null;
  activeEvents: CalendarEventEntry[];
}

export interface SessionDeltaSummary {
  accountId: string;
  dateStr: string;
  startedAt: number;
  matches: number;
  wins: number;
  kills: number;
  deaths: number;
  seasonLevel: number;
  rankedProgressByTrack: Record<string, { division: number; progressPct: number }>;
}

export interface ShopHistoryHighlight {
  id: string;
  name: string;
  itemType: string;
  rarity: string;
  rarityDisplay: string;
  finalPrice: number;
  returnGapDays: number;
  sectionName: string;
  icon: string | null;
}

export interface ShopHistoryDay {
  date: string;
  recordedAt: number;
  totalItems: number;
  vaulted150Count: number;
  minPrice: number;
  maxGapDays: number;
  topSections: [string, number][];
  highlights: ShopHistoryHighlight[];
}

export interface PalettePrecomputeReport {
  totalCandidates: number;
  alreadyCached: number;
  newlyComputed: number;
  totalCachedNow: number;
}

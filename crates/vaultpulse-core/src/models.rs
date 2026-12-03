use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RarityStats {
    pub return_gap_days: i64,
    pub days_since_last_seen: i64,
    pub appearances: usize,
    pub first_seen: Option<String>,
    pub last_seen: Option<String>,
    pub previous_seen: Option<String>,
    pub recent_history: Vec<String>,
    pub vault_tier: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VariantOption {
    pub tag: String,
    pub name: String,
    pub image: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CosmeticVariantChannel {
    pub channel: String,
    pub style_type: String,
    pub options: Vec<VariantOption>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CosmeticItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub item_type: String,
    pub type_display: String,
    pub rarity: String,
    pub rarity_display: String,
    pub set_name: Option<String>,
    pub chapter: Option<String>,
    pub season: Option<String>,
    pub introduced_text: Option<String>,
    pub small_icon: Option<String>,
    pub icon: Option<String>,
    pub featured: Option<String>,
    pub showcase_video: Option<String>,
    pub variants: Vec<CosmeticVariantChannel>,
    pub added: Option<String>,
    pub rarity_stats: RarityStats,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShopItem {
    pub item: CosmeticItem,
    pub regular_price: i64,
    pub final_price: i64,
    pub discount_amount: i64,
    pub is_bundle_only: bool,
    pub bundle_name: Option<String>,
    pub bundle_price: Option<i64>,
    pub bundle_image: Option<String>,
    pub render_images: Vec<String>,
    pub section_name: String,
    pub in_date: Option<String>,
    pub out_date: Option<String>,
    pub accent_color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShopResponse {
    pub date: String,
    pub vbuck_icon: Option<String>,
    pub language: String,
    pub fetched_at: i64,
    pub total_entries: usize,
    pub items: Vec<ShopItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewCosmeticsResponse {
    pub build: String,
    pub date: String,
    pub language: String,
    pub fetched_at: i64,
    pub items: Vec<CosmeticItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogResponse {
    pub language: String,
    pub fetched_at: i64,
    pub total: usize,
    pub items: Vec<CosmeticItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaletteSwatch {
    pub hex: String,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub weight: f32,
    pub l: f32,
    pub a: f32,
    pub b_lab: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedCombo {
    pub id: String,
    pub name: String,
    pub outfit_id: String,
    pub backpack_id: Option<String>,
    pub pickaxe_id: Option<String>,
    pub wrap_id: Option<String>,
    pub glider_id: Option<String>,
    #[serde(default)]
    pub shoe_id: Option<String>,
    #[serde(default)]
    pub contrail_id: Option<String>,
    #[serde(default)]
    pub variants: Option<HashMap<String, String>>,
    pub harmony_score: u8,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSettings {
    pub language: String,
    pub start_mode: String,
    pub always_on_top: bool,
    pub close_to_tray: bool,
    pub notify_wishlist: bool,
    pub autostart: bool,
    #[serde(default = "default_true")]
    pub sound_fx: bool,
    #[serde(default)]
    pub fortnite_api_key: Option<String>,
}

fn default_true() -> bool {
    true
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            language: "ru".to_string(),
            start_mode: "hub".to_string(),
            always_on_top: false,
            close_to_tray: true,
            notify_wishlist: true,
            autostart: false,
            sound_fx: true,
            fortnite_api_key: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpicAccountSummary {
    pub account_id: String,
    pub display_name: String,
    pub vbucks_balance: i64,
    pub last_synced_at: i64,
    pub synced_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpicDeviceCodeSession {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri_complete: String,
    pub expires_in: u64,
    pub interval: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpicSyncResult {
    pub account: EpicAccountSummary,
    pub synced_locker_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum EpicPollStatus {
    Pending,
    Authorized { result: EpicSyncResult },
    Expired { message: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserState {
    pub locker_ids: Vec<String>,
    pub wishlist_ids: Vec<String>,
    pub saved_combos: Vec<SavedCombo>,
    pub settings: UserSettings,
    pub last_notified_shop_date: Option<String>,
    #[serde(default)]
    pub epic_account: Option<EpicAccountSummary>,
}

impl Default for UserState {
    fn default() -> Self {
        Self {
            locker_ids: Vec::new(),
            wishlist_ids: Vec::new(),
            saved_combos: Vec::new(),
            settings: UserSettings::default(),
            last_notified_shop_date: None,
            epic_account: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub is_wayland: bool,
    pub is_hyprland: bool,
    pub desktop: String,
    pub desktop_widget_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaletteRequestItem {
    pub id: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogQueryParams {
    pub language: String,
    pub pool: String, // "owned" | "wishlist" | "all" | "custom"
    #[serde(default)]
    pub custom_pool_ids: Vec<String>,
    pub query: String,
    pub item_type: String,
    pub rarity: String,
    pub chapter: String,
    pub only_styles: bool,
    pub only_exclusive: bool,
    pub only_vaulted300: bool,
    pub sort: String, // "rarity" | "vault_days" | "newest" | "oldest_og" | "styles" | "name"
    pub offset: usize,
    pub limit: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogPageResponse {
    pub total: usize,
    pub pool_total: usize,
    pub items: Vec<CosmeticItem>,
    pub type_counts: HashMap<String, usize>,
    pub rarity_counts: HashMap<String, usize>,
    pub chapters: Vec<String>,
    pub exclusive_owned_count: usize,
    pub rarest_owned_name: Option<String>,
    pub rarest_owned_days: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IpcCommand {
    pub action: String,
    pub item_id: Option<String>,
    pub tab: Option<String>,
}

pub type PaletteMap = HashMap<String, Vec<PaletteSwatch>>;

// --- FULL EPIC ACCOUNT & PUBLIC API EXPANSION MODELS ---

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PastSeasonStat {
    pub season_number: i64,
    pub num_wins: i64,
    pub season_level: i64,
    pub book_level: i64,
    pub purchased_vip: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RankedTrackInfo {
    pub track_id: String,
    pub mode_ru: String,
    pub mode_en: String,
    pub division: i64,
    pub division_name_ru: String,
    pub division_name_en: String,
    pub division_color: String,
    pub progress_pct: u8,
    pub player_ranking: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrModeStat {
    pub mode_id: String,
    pub label_ru: String,
    pub label_en: String,
    pub wins: i64,
    pub kills: i64,
    pub deaths: i64,
    pub matches: i64,
    pub kd: f64,
    pub winrate: f64,
    pub hours_played: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VbucksPlatformEntry {
    pub platform: String,
    pub source: String,
    pub amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MtxPurchaseRecord {
    pub purchase_id: String,
    pub purchase_date: String,
    pub total_mtx_paid: i64,
    pub free_refund_eligible: bool,
    pub is_refunded: bool,
    pub loot_ids: Vec<String>,
    pub loot_names: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StwQuestEntry {
    pub name: String,
    pub vbucks: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpicFriendItem {
    pub account_id: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveLobbyLoadout {
    pub preset_name: String,
    pub outfit_id: Option<String>,
    pub backpack_id: Option<String>,
    pub pickaxe_id: Option<String>,
    pub glider_id: Option<String>,
    pub wrap_id: Option<String>,
    #[serde(default)]
    pub shoe_id: Option<String>,
    #[serde(default)]
    pub contrail_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockerValuation {
    pub total_vbucks_value: i64,
    pub shop_items_count: usize,
    pub exclusive_items_count: usize,
    pub outfits_count: usize,
    pub pickaxes_count: usize,
    pub backblings_count: usize,
    pub gliders_count: usize,
    pub emotes_count: usize,
    pub wraps_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpicFullDashboard {
    pub account_id: String,
    pub display_name: String,
    pub fetched_at: i64,
    // Athena progression
    pub season_number: i64,
    pub season_level: i64,
    pub account_level: i64,
    pub book_level: i64,
    pub book_purchased: bool,
    pub battlestars: i64,
    pub xp: i64,
    pub supercharged_xp: i64,
    pub has_victory_crown: bool,
    pub crowned_wins: i64,
    pub total_crowns_bestowed: i64,
    pub past_seasons: Vec<PastSeasonStat>,
    // Locker metadata
    pub favorite_ids: Vec<String>,
    pub archived_ids: Vec<String>,
    pub unlocked_variants: HashMap<String, Vec<String>>,
    pub active_loadout: ActiveLobbyLoadout,
    pub game_presets: Vec<ActiveLobbyLoadout>,
    pub valuation: LockerValuation,
    // Wallet & Refunds (common_core)
    pub vbucks_total: i64,
    pub vbucks_breakdown: Vec<VbucksPlatformEntry>,
    pub refund_credits: i64,
    pub refunds_used: i64,
    pub next_refund_date: Option<String>,
    pub daily_gifts_remaining: i64,
    pub gifts_sent_total: i64,
    pub gifts_received_total: i64,
    pub affiliate_slug: Option<String>,
    pub affiliate_set_time: Option<String>,
    pub purchases: Vec<MtxPurchaseRecord>,
    // Save the World (campaign)
    pub stw_owned: bool,
    pub stw_founder: bool,
    pub stw_daily_quests: Vec<StwQuestEntry>,
    // Ranked & Stats & Friends
    pub ranked_tracks: Vec<RankedTrackInfo>,
    pub br_stats: Vec<BrModeStat>,
    pub friends: Vec<EpicFriendItem>,
    pub friends_total: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JamTrackItem {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub release_year: Option<i64>,
    pub duration_sec: i64,
    pub album_art: Option<String>,
    pub is_owned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CarCosmeticItem {
    pub id: String,
    pub name: String,
    pub vehicle_type: String,
    pub rarity_display: String,
    pub icon: Option<String>,
    pub is_owned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MapPoiItem {
    pub id: String,
    pub name: String,
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrNewsEntry {
    pub id: String,
    pub title: String,
    pub tab_title: Option<String>,
    pub body: String,
    pub image: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IslandNewsPayload {
    pub fetched_at: i64,
    pub map_image_pois: Option<String>,
    pub map_image_blank: Option<String>,
    pub pois: Vec<MapPoiItem>,
    pub news: Vec<BrNewsEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipVariantChoice {
    pub channel: String,
    pub tag: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FriendComparisonProfile {
    pub account_id: String,
    pub display_name: String,
    pub stats_private: bool,
    pub ranked_tracks: Vec<RankedTrackInfo>,
    pub br_stats: Vec<BrModeStat>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEventEntry {
    pub event_type: String,
    pub label: String,
    pub active_since: Option<String>,
    pub active_until: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FortniteCalendarPayload {
    pub fetched_at: i64,
    pub season_number: i64,
    pub season_begin: Option<String>,
    pub season_end: Option<String>,
    pub daily_store_end: Option<String>,
    pub stw_weekly_store_end: Option<String>,
    pub active_events: Vec<CalendarEventEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComboMatchDto {
    pub score: u8,
    pub same_set: bool,
    pub reason: String,
    pub shared_swatches: Vec<(String, String)>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShopLockerMatchDto {
    pub shop_item: ShopItem,
    pub matched_outfit: CosmeticItem,
    #[serde(rename = "match")]
    pub match_result: ComboMatchDto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShopHistoryHighlight {
    pub id: String,
    pub name: String,
    pub item_type: String,
    pub rarity: String,
    pub rarity_display: String,
    pub final_price: i64,
    pub return_gap_days: i64,
    pub section_name: String,
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShopHistoryDay {
    pub date: String,
    pub recorded_at: i64,
    pub total_items: usize,
    pub vaulted_150_count: usize,
    pub min_price: i64,
    pub max_gap_days: i64,
    pub top_sections: Vec<(String, usize)>,
    pub highlights: Vec<ShopHistoryHighlight>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PalettePrecomputeReport {
    pub total_candidates: usize,
    pub already_cached: usize,
    pub newly_computed: usize,
    pub total_cached_now: usize,
}

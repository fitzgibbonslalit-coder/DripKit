use crate::models::{
    CatalogPageResponse, CatalogQueryParams, CatalogResponse, CosmeticItem, CosmeticVariantChannel,
    NewCosmeticsResponse, RarityStats, ShopItem, ShopResponse, VariantOption,
};
use crate::storage;
use chrono::{DateTime, Utc};
use serde::Deserialize;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

const API_BASE: &str = "https://fortnite-api.com/v2";
const SHOP_CACHE_TTL_SECS: i64 = 15 * 60;
const NEW_CACHE_TTL_SECS: i64 = 60 * 60;
const CATALOG_CACHE_TTL_SECS: i64 = 6 * 60 * 60;

static HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static CATALOG_MEM_CACHE: OnceLock<Mutex<HashMap<String, Arc<CatalogResponse>>>> = OnceLock::new();
static CATALOG_INFLIGHT: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();

fn catalog_inflight_lock() -> &'static tokio::sync::Mutex<()> {
    CATALOG_INFLIGHT.get_or_init(|| tokio::sync::Mutex::new(()))
}

pub fn build_http_client() -> Result<reqwest::Client, String> {
    if let Some(existing) = HTTP_CLIENT.get() {
        return Ok(existing.clone());
    }
    let built = reqwest::Client::builder()
        .user_agent("DripKit/0.3.0 (+https://github.com/dripkit)")
        .connect_timeout(Duration::from_secs(7))
        .timeout(Duration::from_secs(30))
        .pool_max_idle_per_host(12)
        .build()
        .map_err(|e| format!("Failed to initialize shared HTTP client: {e}"))?;
    let _ = HTTP_CLIENT.set(built.clone());
    Ok(HTTP_CLIENT.get().cloned().unwrap_or(built))
}

fn configured_fortnite_api_key() -> Option<String> {
    storage::load_user_state()
        .ok()
        .and_then(|s| s.settings.fortnite_api_key)
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())
}

/// Sends a GET request to Fortnite-API.com with optional user API key & polite 429/5xx retry.
pub async fn send_fortnite_api_get(url: &str) -> Result<reqwest::Response, String> {
    let client = build_http_client()?;
    let api_key = configured_fortnite_api_key();

    for attempt in 0..2u8 {
        let mut req = client.get(url);
        if let Some(ref key) = api_key {
            req = req.header("Authorization", key);
        }

        match req.send().await {
            Ok(resp) => {
                let code = resp.status().as_u16();
                if resp.status().is_success() {
                    return Ok(resp);
                }
                if attempt == 0 && matches!(code, 429 | 502 | 503 | 504) {
                    let wait_ms = resp
                        .headers()
                        .get("retry-after")
                        .and_then(|h| h.to_str().ok())
                        .and_then(|s| s.parse::<u64>().ok())
                        .map(|secs| (secs * 1000).clamp(600, 3000))
                        .unwrap_or(900);
                    tokio::time::sleep(Duration::from_millis(wait_ms)).await;
                    continue;
                }
                return Err(format!("Fortnite API HTTP {}", resp.status()));
            }
            Err(e) => {
                if attempt == 0 {
                    tokio::time::sleep(Duration::from_millis(650)).await;
                    continue;
                }
                return Err(format!("Failed to reach Fortnite API: {e}"));
            }
        }
    }

    Err("Fortnite API unreachable after retry".to_string())
}

fn sanitize_lang(lang: &str) -> &'static str {
    match lang.to_lowercase().as_str() {
        "ru" => "ru",
        _ => "en",
    }
}

#[derive(Debug, Deserialize)]
struct ApiEnvelope<T> {
    data: T,
}

#[derive(Debug, Deserialize)]
struct RawTypeOrRarity {
    value: Option<String>,
    #[serde(rename = "displayValue")]
    display_value: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawSet {
    value: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawIntro {
    chapter: Option<String>,
    season: Option<String>,
    text: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawImages {
    #[serde(rename = "smallIcon")]
    small_icon: Option<String>,
    icon: Option<String>,
    featured: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawVariantOption {
    tag: Option<String>,
    name: Option<String>,
    image: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawVariantChannel {
    channel: Option<String>,
    #[serde(rename = "type")]
    style_type: Option<String>,
    options: Option<Vec<RawVariantOption>>,
}

#[derive(Debug, Deserialize)]
struct RawBrItem {
    id: String,
    name: Option<String>,
    description: Option<String>,
    #[serde(rename = "type")]
    item_type: Option<RawTypeOrRarity>,
    rarity: Option<RawTypeOrRarity>,
    set: Option<RawSet>,
    introduction: Option<RawIntro>,
    images: Option<RawImages>,
    #[serde(rename = "showcaseVideo")]
    showcase_video: Option<String>,
    variants: Option<Vec<RawVariantChannel>>,
    added: Option<String>,
    #[serde(rename = "shopHistory")]
    shop_history: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
struct RawShopBundle {
    name: Option<String>,
    image: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawShopLayout {
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawShopColors {
    color1: Option<String>,
    color3: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawRenderImage {
    image: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawNewDisplayAsset {
    #[serde(rename = "renderImages")]
    render_images: Option<Vec<RawRenderImage>>,
}

#[derive(Debug, Deserialize)]
struct RawShopEntry {
    #[serde(rename = "regularPrice")]
    regular_price: Option<i64>,
    #[serde(rename = "finalPrice")]
    final_price: Option<i64>,
    #[serde(rename = "inDate")]
    in_date: Option<String>,
    #[serde(rename = "outDate")]
    out_date: Option<String>,
    bundle: Option<RawShopBundle>,
    layout: Option<RawShopLayout>,
    colors: Option<RawShopColors>,
    #[serde(rename = "newDisplayAsset")]
    new_display_asset: Option<RawNewDisplayAsset>,
    #[serde(rename = "brItems")]
    br_items: Option<Vec<RawBrItem>>,
}

#[derive(Debug, Deserialize)]
struct RawShopData {
    date: Option<String>,
    #[serde(rename = "vbuckIcon")]
    vbuck_icon: Option<String>,
    entries: Option<Vec<RawShopEntry>>,
}

#[derive(Debug, Deserialize)]
struct RawNewItems {
    br: Option<Vec<RawBrItem>>,
}

#[derive(Debug, Deserialize)]
struct RawNewData {
    build: Option<String>,
    date: Option<String>,
    items: Option<RawNewItems>,
}

fn parse_utc(date_str: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(date_str)
        .ok()
        .map(|dt| dt.with_timezone(&Utc))
}

pub fn calculate_rarity_stats(history: Option<&[String]>, in_shop_today: bool) -> RarityStats {
    let now = Utc::now();
    let Some(raw_dates) = history else {
        return RarityStats {
            return_gap_days: 0,
            days_since_last_seen: 0,
            appearances: 0,
            first_seen: None,
            last_seen: None,
            previous_seen: None,
            recent_history: Vec::new(),
            vault_tier: "exclusive".to_string(),
        };
    };

    if raw_dates.is_empty() {
        return RarityStats {
            return_gap_days: 0,
            days_since_last_seen: 0,
            appearances: 0,
            first_seen: None,
            last_seen: None,
            previous_seen: None,
            recent_history: Vec::new(),
            vault_tier: "exclusive".to_string(),
        };
    }

    let mut unique_days: BTreeSet<String> = BTreeSet::new();
    for s in raw_dates {
        if let Some(dt) = parse_utc(s) {
            unique_days.insert(dt.format("%Y-%m-%d").to_string());
        } else if let Some(prefix) = s.get(..10) {
            unique_days.insert(prefix.to_string());
        }
    }

    let sorted_days: Vec<String> = unique_days.into_iter().collect();
    let dts: Vec<DateTime<Utc>> = sorted_days
        .iter()
        .filter_map(|d| parse_utc(&format!("{d}T00:00:00Z")))
        .collect();

    let Some(&latest_dt) = dts.last() else {
        return RarityStats {
            return_gap_days: 0,
            days_since_last_seen: 0,
            appearances: 0,
            first_seen: None,
            last_seen: None,
            previous_seen: None,
            recent_history: Vec::new(),
            vault_tier: "exclusive".to_string(),
        };
    };

    let appearances = dts.len();
    let first_seen = sorted_days.first().cloned();
    let last_seen = sorted_days.last().cloned();
    let days_since_last_seen = if in_shop_today {
        0
    } else {
        (now - latest_dt).num_days().max(0)
    };

    let mut run_start_idx = dts.len() - 1;
    while run_start_idx > 0 && (dts[run_start_idx] - dts[run_start_idx - 1]).num_days() <= 2 {
        run_start_idx -= 1;
    }

    let (return_gap_days, previous_seen, is_debut) = if run_start_idx == 0 {
        (0, None, true)
    } else {
        let gap = (dts[run_start_idx] - dts[run_start_idx - 1]).num_days().max(0);
        let prev = sorted_days.get(run_start_idx - 1).cloned();
        (gap, prev, false)
    };

    let effective_vault_days = if in_shop_today {
        return_gap_days
    } else {
        days_since_last_seen
    };

    let vault_tier = if is_debut && in_shop_today {
        "debut"
    } else if effective_vault_days >= 365 {
        "og_return"
    } else if effective_vault_days >= 150 {
        "rare_return"
    } else if effective_vault_days >= 60 {
        "notable"
    } else {
        "recent"
    }
    .to_string();

    let recent_history = sorted_days.iter().rev().take(12).cloned().collect();

    RarityStats {
        return_gap_days,
        days_since_last_seen,
        appearances,
        first_seen,
        last_seen,
        previous_seen,
        recent_history,
        vault_tier,
    }
}

fn normalize_variants(raw_variants: Option<Vec<RawVariantChannel>>) -> Vec<CosmeticVariantChannel> {
    raw_variants
        .unwrap_or_default()
        .into_iter()
        .filter_map(|ch| {
            let options: Vec<VariantOption> = ch
                .options
                .unwrap_or_default()
                .into_iter()
                .map(|opt| VariantOption {
                    tag: opt.tag.unwrap_or_default(),
                    name: opt.name.unwrap_or_else(|| "Style".to_string()),
                    image: opt.image,
                })
                .collect();
            if options.is_empty() {
                None
            } else {
                Some(CosmeticVariantChannel {
                    channel: ch.channel.unwrap_or_else(|| "Style".to_string()),
                    style_type: ch.style_type.unwrap_or_else(|| "Style".to_string()),
                    options,
                })
            }
        })
        .collect()
}

fn normalize_br_item(raw: RawBrItem, in_shop_today: bool) -> CosmeticItem {
    let item_type = raw
        .item_type
        .as_ref()
        .and_then(|t| t.value.as_deref())
        .unwrap_or("unknown")
        .to_lowercase();
    let type_display = raw
        .item_type
        .as_ref()
        .and_then(|t| t.display_value.clone())
        .unwrap_or_else(|| item_type.clone());

    let rarity = raw
        .rarity
        .as_ref()
        .and_then(|r| r.value.as_deref())
        .unwrap_or("common")
        .to_lowercase();
    let rarity_display = raw
        .rarity
        .as_ref()
        .and_then(|r| r.display_value.clone())
        .unwrap_or_else(|| rarity.clone());

    let rarity_stats = calculate_rarity_stats(raw.shop_history.as_deref(), in_shop_today);
    let variants = normalize_variants(raw.variants);

    let (small_icon, icon, featured) = match raw.images {
        Some(img) => (img.small_icon, img.icon, img.featured),
        None => (None, None, None),
    };

    let (chapter, season, introduced_text) = match raw.introduction {
        Some(intro) => (intro.chapter, intro.season, intro.text),
        None => (None, None, None),
    };

    CosmeticItem {
        id: raw.id,
        name: raw.name.unwrap_or_else(|| "Unknown".to_string()),
        description: raw.description.unwrap_or_default(),
        item_type,
        type_display,
        rarity,
        rarity_display,
        set_name: raw.set.and_then(|s| s.value),
        chapter,
        season,
        introduced_text,
        small_icon,
        icon,
        featured,
        showcase_video: raw.showcase_video,
        variants,
        added: raw.added,
        rarity_stats,
    }
}

fn normalize_hex_color(raw: Option<String>) -> Option<String> {
    let s = raw?.trim().trim_start_matches('#').to_string();
    if s.len() >= 6 && s.chars().take(6).all(|c| c.is_ascii_hexdigit()) {
        Some(format!("#{}", &s[..6]))
    } else {
        None
    }
}

pub async fn fetch_shop(language: &str, force_refresh: bool) -> Result<ShopResponse, String> {
    let lang = sanitize_lang(language);
    let cache_path = storage::cache_dir()?.join(format!("shop_{lang}.json"));
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<ShopResponse>(&cache_path).ok().flatten();
    if !force_refresh {
        if let Some(ref cached) = stale_cached {
            if now - cached.fetched_at < SHOP_CACHE_TTL_SECS {
                return Ok(cached.clone());
            }
        }
    }

    let url = format!("{API_BASE}/shop?language={lang}&responseFlags=4");
    let resp = match send_fortnite_api_get(&url).await {
        Ok(r) => r,
        Err(err) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(err);
        }
    };

    let env: ApiEnvelope<RawShopData> = match resp.json().await {
        Ok(parsed) => parsed,
        Err(e) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(format!("Failed to parse Fortnite Shop JSON: {e}"));
        }
    };

    let raw_entries = env.data.entries.unwrap_or_default();
    let total_entries = raw_entries.len();

    let mut by_id: HashMap<String, ShopItem> = HashMap::new();

    for entry in raw_entries {
        let Some(br_items) = entry.br_items else {
            continue;
        };
        if br_items.is_empty() {
            continue;
        }

        let is_bundle = entry.bundle.is_some() || br_items.len() > 2;
        let bundle_name = entry.bundle.as_ref().and_then(|b| b.name.clone());
        let bundle_image = entry.bundle.as_ref().and_then(|b| b.image.clone());
        let render_images: Vec<String> = entry
            .new_display_asset
            .and_then(|nda| nda.render_images)
            .unwrap_or_default()
            .into_iter()
            .filter_map(|ri| ri.image)
            .collect();

        let section_name = entry
            .layout
            .as_ref()
            .and_then(|l| l.name.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Featured".to_string());
        let reg_price = entry.regular_price.unwrap_or(0);
        let fin_price = entry.final_price.unwrap_or(reg_price);
        let discount_amount = (reg_price - fin_price).max(0);
        let accent_color = entry
            .colors
            .as_ref()
            .and_then(|c| normalize_hex_color(c.color3.clone().or_else(|| c.color1.clone())));

        for raw_item in br_items {
            let item = normalize_br_item(raw_item, true);
            if matches!(
                item.item_type.as_str(),
                "banner" | "spray" | "emoji" | "loadingscreen"
            ) {
                continue;
            }
            let id = item.id.clone();

            match by_id.get_mut(&id) {
                Some(existing) => {
                    if !is_bundle && existing.is_bundle_only {
                        existing.regular_price = reg_price;
                        existing.final_price = fin_price;
                        existing.discount_amount = discount_amount;
                        existing.is_bundle_only = false;
                        existing.section_name = section_name.clone();
                    } else if is_bundle && existing.bundle_name.is_none() {
                        existing.bundle_name = bundle_name.clone();
                        existing.bundle_price = Some(fin_price);
                        existing.bundle_image = bundle_image.clone();
                    }
                    if existing.render_images.is_empty() && !render_images.is_empty() {
                        existing.render_images = render_images.clone();
                    }
                    if existing.accent_color.is_none() {
                        existing.accent_color = accent_color.clone();
                    }
                }
                None => {
                    by_id.insert(
                        id,
                        ShopItem {
                            item,
                            regular_price: reg_price,
                            final_price: fin_price,
                            discount_amount,
                            is_bundle_only: is_bundle,
                            bundle_name: if is_bundle { bundle_name.clone() } else { None },
                            bundle_price: if is_bundle { Some(fin_price) } else { None },
                            bundle_image: if is_bundle { bundle_image.clone() } else { None },
                            render_images: render_images.clone(),
                            section_name: section_name.clone(),
                            in_date: entry.in_date.clone(),
                            out_date: entry.out_date.clone(),
                            accent_color: accent_color.clone(),
                        },
                    );
                }
            }
        }
    }

    let mut items: Vec<ShopItem> = by_id.into_values().collect();
    items.sort_by(|a, b| {
        b.item
            .rarity_stats
            .return_gap_days
            .cmp(&a.item.rarity_stats.return_gap_days)
            .then_with(|| {
                let pa = if a.item.item_type == "outfit" { 0 } else { 1 };
                let pb = if b.item.item_type == "outfit" { 0 } else { 1 };
                pa.cmp(&pb)
            })
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    let result = ShopResponse {
        date: env.data.date.unwrap_or_else(|| Utc::now().to_rfc3339()),
        vbuck_icon: env.data.vbuck_icon,
        language: lang.to_string(),
        fetched_at: now,
        total_entries,
        items,
    };

    let _ = storage::write_json_atomic(&cache_path, &result);
    let _ = crate::shop_history::record_shop_snapshot(&result);
    Ok(result)
}

pub async fn fetch_new_cosmetics(
    language: &str,
    force_refresh: bool,
) -> Result<NewCosmeticsResponse, String> {
    let lang = sanitize_lang(language);
    let cache_path = storage::cache_dir()?.join(format!("new_{lang}.json"));
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<NewCosmeticsResponse>(&cache_path)
        .ok()
        .flatten();
    if !force_refresh {
        if let Some(ref cached) = stale_cached {
            if now - cached.fetched_at < NEW_CACHE_TTL_SECS {
                return Ok(cached.clone());
            }
        }
    }

    let url = format!("{API_BASE}/cosmetics/new?language={lang}");
    let resp = match send_fortnite_api_get(&url).await {
        Ok(r) => r,
        Err(err) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(err);
        }
    };

    let env: ApiEnvelope<RawNewData> = match resp.json().await {
        Ok(parsed) => parsed,
        Err(e) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(format!("Failed to parse New Cosmetics JSON: {e}"));
        }
    };

    let mut items: Vec<CosmeticItem> = env
        .data
        .items
        .and_then(|i| i.br)
        .unwrap_or_default()
        .into_iter()
        .map(|raw| normalize_br_item(raw, false))
        .filter(|c| {
            !matches!(
                c.item_type.as_str(),
                "banner" | "spray" | "emoji" | "loadingscreen"
            )
        })
        .collect();

    let type_rank = |t: &str| -> u8 {
        match t {
            "outfit" => 0,
            "pickaxe" => 1,
            "backpack" => 2,
            "wrap" => 3,
            "glider" => 4,
            "emote" => 5,
            _ => 6,
        }
    };
    items.sort_by(|a, b| {
        type_rank(&a.item_type)
            .cmp(&type_rank(&b.item_type))
            .then_with(|| a.name.cmp(&b.name))
    });

    let result = NewCosmeticsResponse {
        build: env.data.build.unwrap_or_else(|| "Latest Patch".to_string()),
        date: env.data.date.unwrap_or_else(|| Utc::now().to_rfc3339()),
        language: lang.to_string(),
        fetched_at: now,
        items,
    };

    let _ = storage::write_json_atomic(&cache_path, &result);
    Ok(result)
}

fn catalog_mem_lock() -> &'static Mutex<HashMap<String, Arc<CatalogResponse>>> {
    CATALOG_MEM_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub async fn fetch_br_catalog_arc(
    language: &str,
    force_refresh: bool,
) -> Result<Arc<CatalogResponse>, String> {
    let lang = sanitize_lang(language);
    let now = Utc::now().timestamp();

    if !force_refresh {
        if let Ok(guard) = catalog_mem_lock().lock() {
            if let Some(mem) = guard.get(lang) {
                if now - mem.fetched_at < CATALOG_CACHE_TTL_SECS {
                    return Ok(mem.clone());
                }
            }
        }

        let cache_path = storage::cache_dir()?.join(format!("catalog_{lang}.json"));
        let disk_cached = tokio::task::spawn_blocking(move || {
            storage::read_json::<CatalogResponse>(&cache_path)
        })
        .await
        .map_err(|e| e.to_string())??;

        if let Some(cached) = disk_cached {
            if now - cached.fetched_at < CATALOG_CACHE_TTL_SECS {
                let arc = Arc::new(cached);
                if let Ok(mut guard) = catalog_mem_lock().lock() {
                    guard.insert(lang.to_string(), arc.clone());
                }
                return Ok(arc);
            }
        }
    }

    // Singleflight lock so concurrent cold-start callers share a single 20MB fetch + parse!
    let _inflight_guard = catalog_inflight_lock().lock().await;
    if !force_refresh {
        if let Ok(guard) = catalog_mem_lock().lock() {
            if let Some(mem) = guard.get(lang) {
                if Utc::now().timestamp() - mem.fetched_at < CATALOG_CACHE_TTL_SECS {
                    return Ok(mem.clone());
                }
            }
        }
    }

    let url = format!("{API_BASE}/cosmetics/br?language={lang}&responseFlags=4");
    let resp = match send_fortnite_api_get(&url).await {
        Ok(r) => r,
        Err(err) => {
            // SWR fallback: return stale disk catalog if network fails!
            let fallback_path = storage::cache_dir()?.join(format!("catalog_{lang}.json"));
            if let Ok(Ok(Some(stale))) = tokio::task::spawn_blocking(move || {
                storage::read_json::<CatalogResponse>(&fallback_path)
            })
            .await
            {
                let arc = Arc::new(stale);
                if let Ok(mut guard) = catalog_mem_lock().lock() {
                    guard.insert(lang.to_string(), arc.clone());
                }
                return Ok(arc);
            }
            return Err(err);
        }
    };

    let bytes = match resp.bytes().await {
        Ok(b) => b,
        Err(e) => {
            let fallback_path = storage::cache_dir()?.join(format!("catalog_{lang}.json"));
            if let Ok(Ok(Some(stale))) = tokio::task::spawn_blocking(move || {
                storage::read_json::<CatalogResponse>(&fallback_path)
            })
            .await
            {
                let arc = Arc::new(stale);
                if let Ok(mut guard) = catalog_mem_lock().lock() {
                    guard.insert(lang.to_string(), arc.clone());
                }
                return Ok(arc);
            }
            return Err(format!("Failed to read BR Catalog bytes: {e}"));
        }
    };

    let lang_owned = lang.to_string();
    let result = tokio::task::spawn_blocking(move || -> Result<CatalogResponse, String> {
        let env: ApiEnvelope<Vec<RawBrItem>> = serde_json::from_slice(&bytes)
            .map_err(|e| format!("Failed to parse BR Catalog JSON: {e}"))?;

        let mut items: Vec<CosmeticItem> = env
            .data
            .into_iter()
            .filter(|raw| {
                let t = raw
                    .item_type
                    .as_ref()
                    .and_then(|x| x.value.as_deref())
                    .unwrap_or("");
                matches!(
                    t,
                    "outfit"
                        | "backpack"
                        | "pickaxe"
                        | "wrap"
                        | "glider"
                        | "emote"
                        | "shoe"
                        | "sidekick"
                        | "contrail"
                )
            })
            .map(|raw| normalize_br_item(raw, false))
            .collect();

        items.sort_by(|a, b| {
            b.added
                .as_deref()
                .unwrap_or("")
                .cmp(a.added.as_deref().unwrap_or(""))
                .then_with(|| a.name.cmp(&b.name))
        });

        let total = items.len();
        let res = CatalogResponse {
            language: lang_owned.clone(),
            fetched_at: now,
            total,
            items,
        };
        if let Ok(cdir) = storage::cache_dir() {
            let _ = storage::write_json_atomic(&cdir.join(format!("catalog_{lang_owned}.json")), &res);
        }
        Ok(res)
    })
    .await
    .map_err(|e| e.to_string())??;

    let arc = Arc::new(result);
    if let Ok(mut guard) = catalog_mem_lock().lock() {
        guard.insert(lang.to_string(), arc.clone());
    }
    Ok(arc)
}

pub async fn fetch_br_catalog(
    language: &str,
    force_refresh: bool,
) -> Result<CatalogResponse, String> {
    let arc = fetch_br_catalog_arc(language, force_refresh).await?;
    Ok((*arc).clone())
}

/// Fast IPC helper: returns ONLY the requested cosmetic IDs.
/// Uses a dedicated ~250KB `locker_slice` disk cache for <2ms cold-start before the 20MB catalog warms up!
pub async fn fetch_cosmetics_by_ids(
    language: &str,
    ids: &[String],
) -> Result<Vec<CosmeticItem>, String> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let lang = sanitize_lang(language);

    let mut id_hash: u64 = 0xcbf29ce484222325;
    for s in ids {
        for b in s.as_bytes() {
            id_hash ^= *b as u64;
            id_hash = id_hash.wrapping_mul(0x100000001b3);
        }
        id_hash ^= 0xff;
    }

    let slice_path = storage::cache_dir()?.join(format!("locker_slice_{lang}_{id_hash:016x}.json"));

    // Instant <2ms cold-start fast path if RAM catalog isn't loaded yet!
    let mem_ready = catalog_mem_lock()
        .lock()
        .map(|g| g.contains_key(lang))
        .unwrap_or(false);

    if !mem_ready && slice_path.exists() {
        let sp = slice_path.clone();
        if let Ok(Ok(Some(cached))) =
            tokio::task::spawn_blocking(move || storage::read_json::<Vec<CosmeticItem>>(&sp)).await
        {
            return Ok(cached);
        }
    }

    let cat = fetch_br_catalog_arc(lang, false).await?;
    let wanted: HashSet<&str> = ids.iter().map(|s| s.as_str()).collect();
    let matched: Vec<CosmeticItem> = cat
        .items
        .iter()
        .filter(|c| wanted.contains(c.id.as_str()))
        .cloned()
        .collect();

    if ids.len() >= 10 {
        let matched_clone = matched.clone();
        tokio::task::spawn_blocking(move || {
            let _ = storage::write_json_atomic(&slice_path, &matched_clone);
        });
    }

    Ok(matched)
}

/// Deterministic local NVMe disk cache path for any icon URL
pub fn cached_icon_path(item_id: &str, url: &str) -> Result<PathBuf, String> {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in url.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    let safe_prefix: String = item_id
        .chars()
        .take(24)
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect();
    Ok(storage::icons_cache_dir()?.join(format!("{safe_prefix}_{hash:016x}.png")))
}

const MAX_ICON_BYTES: usize = 15 * 1024 * 1024;

pub fn validate_safe_asset_url(raw_url: &str) -> Result<url::Url, String> {
    let parsed = url::Url::parse(raw_url.trim()).map_err(|_| "Invalid asset URL".to_string())?;
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Only HTTPS CDN asset URLs are permitted".to_string());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Missing asset URL host".to_string())?
        .to_ascii_lowercase();
    let allowed = host == "fortnite-api.com"
        || host.ends_with(".fortnite-api.com")
        || host.ends_with(".epicgames.com")
        || host.ends_with(".unrealengine.com")
        || host.ends_with(".ytimg.com")
        || host.ends_with(".supabase.co");
    if !allowed {
        return Err(format!("Disallowed asset host: {host}"));
    }
    Ok(parsed)
}

/// Downloads and caches any Fortnite PNG/WebP URL keyed by deterministic URL hash so
/// smallIcon, featured (1024x1024), renderImages, and Edit Style variants never collide.
pub async fn fetch_icon_cached(item_id: &str, url: &str) -> Result<PathBuf, String> {
    let validated = validate_safe_asset_url(url)?;
    let path = cached_icon_path(item_id, validated.as_str())?;
    if path.exists() {
        return Ok(path);
    }
    let client = build_http_client()?;
    let mut resp = client
        .get(validated)
        .send()
        .await
        .map_err(|e| format!("Icon download error: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Icon HTTP {}", resp.status()));
    }
    if let Some(len) = resp.content_length() {
        if len > MAX_ICON_BYTES as u64 {
            return Err("Icon payload exceeds 15 MB limit".to_string());
        }
    }
    let mut buf = Vec::new();
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        if buf.len().saturating_add(chunk.len()) > MAX_ICON_BYTES {
            return Err("Icon stream exceeded 15 MB limit".to_string());
        }
        buf.extend_from_slice(&chunk);
    }
    if buf.is_empty() {
        return Err("Empty icon response".to_string());
    }
    let tmp = storage::next_temp_path(&path);
    if let Err(e) = fs::write(&tmp, &buf) {
        let _ = fs::remove_file(&tmp);
        return Err(e.to_string());
    }
    storage::commit_temp_file(&tmp, &path)?;
    Ok(path)
}

/// Evicts oldest-modified cached icons if `cache/icons/` exceeds `max_bytes` (e.g. 350 MB).
pub fn prune_icons_cache(max_bytes: u64) {
    let Ok(dir) = storage::icons_cache_dir() else {
        return;
    };
    let Ok(rd) = fs::read_dir(&dir) else {
        return;
    };

    let mut files: Vec<(PathBuf, u64, std::time::SystemTime)> = Vec::new();
    let mut total_bytes = 0u64;

    for entry in rd.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            let len = meta.len();
            let mtime = meta.modified().unwrap_or(std::time::UNIX_EPOCH);
            total_bytes += len;
            files.push((p, len, mtime));
        }
    }

    if total_bytes <= max_bytes {
        return;
    }

    // Oldest modified first
    files.sort_by_key(|f| f.2);
    let target_bytes = (max_bytes * 80) / 100;
    for (p, len, _) in files {
        if total_bytes <= target_bytes {
            break;
        }
        if fs::remove_file(&p).is_ok() {
            total_bytes = total_bytes.saturating_sub(len);
        }
    }
}

struct IndexedEntry {
    item: CosmeticItem,
    search_blob: String,
    rarity_key: String,
    rarity_rank: u8,
    styles_count: u16,
    chapter_num: u16,
    season_num: u16,
}

struct IndexedCatalog {
    fetched_at: i64,
    entries: Vec<IndexedEntry>,
    by_id: HashMap<String, usize>,
}

static INDEX_MEM_CACHE: OnceLock<Mutex<HashMap<String, Arc<IndexedCatalog>>>> = OnceLock::new();

fn index_mem_lock() -> &'static Mutex<HashMap<String, Arc<IndexedCatalog>>> {
    INDEX_MEM_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn normalize_rarity_key_rust(raw: &str) -> (&'static str, u8) {
    let clean: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphabetic())
        .map(|c| c.to_ascii_lowercase())
        .collect();
    if clean.contains("icon") {
        ("icon", 96)
    } else if clean.contains("marvel") {
        ("marvel", 94)
    } else if clean.contains("gaming") {
        ("gaminglegends", 92)
    } else if clean.contains("starwars") {
        ("starwars", 90)
    } else if clean == "dc" || clean.contains("dcseries") {
        ("dc", 88)
    } else if clean.contains("dark") {
        ("dark", 85)
    } else if clean.contains("lava") {
        ("lava", 84)
    } else if clean.contains("frozen") {
        ("frozen", 83)
    } else if clean.contains("slurp") {
        ("slurp", 82)
    } else if clean.contains("shadow") {
        ("shadow", 81)
    } else {
        match clean.as_str() {
            "legendary" => ("legendary", 100),
            "epic" => ("epic", 70),
            "rare" => ("rare", 50),
            "uncommon" => ("uncommon", 30),
            _ => ("common", 10),
        }
    }
}

async fn ensure_indexed_catalog(language: &str) -> Result<Arc<IndexedCatalog>, String> {
    let lang = sanitize_lang(language);
    let cat = fetch_br_catalog_arc(lang, false).await?;

    if let Ok(guard) = index_mem_lock().lock() {
        if let Some(existing) = guard.get(lang) {
            if existing.fetched_at == cat.fetched_at {
                return Ok(existing.clone());
            }
        }
    }

    let built = tokio::task::spawn_blocking(move || {
        let mut entries = Vec::with_capacity(cat.items.len());
        let mut by_id = HashMap::with_capacity(cat.items.len());

        for (idx, item) in cat.items.iter().cloned().enumerate() {
            let (r_key, r_rank) = normalize_rarity_key_rust(&item.rarity);
            let search_blob = format!(
                "{} {} {}",
                item.name.to_lowercase(),
                item.set_name.as_deref().unwrap_or("").to_lowercase(),
                item.rarity_display.to_lowercase()
            );
            let styles_count = item
                .variants
                .iter()
                .fold(0u16, |acc, v| acc.saturating_add(v.options.len().min(u16::MAX as usize) as u16));
            let chapter_num = item
                .chapter
                .as_deref()
                .and_then(|s| s.parse::<u16>().ok())
                .unwrap_or(99);
            let season_num = item
                .season
                .as_deref()
                .and_then(|s| s.parse::<u16>().ok())
                .unwrap_or(99);

            by_id.insert(item.id.clone(), idx);
            entries.push(IndexedEntry {
                item,
                search_blob,
                rarity_key: r_key.to_string(),
                rarity_rank: r_rank,
                styles_count,
                chapter_num,
                season_num,
            });
        }

        Arc::new(IndexedCatalog {
            fetched_at: cat.fetched_at,
            entries,
            by_id,
        })
    })
    .await
    .map_err(|e| e.to_string())?;

    if let Ok(mut guard) = index_mem_lock().lock() {
        guard.insert(lang.to_string(), built.clone());
    }
    Ok(built)
}

pub async fn warm_indexed_catalog(language: &str) {
    let _ = ensure_indexed_catalog(language).await;
}

pub async fn get_cosmetic_by_id(language: &str, id: &str) -> Result<Option<CosmeticItem>, String> {
    let idx = ensure_indexed_catalog(language).await?;
    Ok(idx.by_id.get(id).map(|&i| idx.entries[i].item.clone()))
}

/// Server-side paginated catalog & locker query engine (~0.2ms in Rust, sends ONLY `limit` items over IPC!)
pub async fn query_catalog_page(
    params: CatalogQueryParams,
    owned_ids: &[String],
    wishlist_ids: &[String],
) -> Result<CatalogPageResponse, String> {
    let idx = ensure_indexed_catalog(&params.language).await?;
    let owned_set: HashSet<&str> = owned_ids.iter().map(|s| s.as_str()).collect();
    let wish_set: HashSet<&str> = wishlist_ids.iter().map(|s| s.as_str()).collect();
    let custom_set: HashSet<&str> = params.custom_pool_ids.iter().map(|s| s.as_str()).collect();

    let effective_pool = if owned_set.is_empty() && wish_set.is_empty() && params.pool == "owned" {
        "all"
    } else {
        params.pool.as_str()
    };

    let q_lower = params.query.trim().to_lowercase();

    let mut type_counts: HashMap<String, usize> = HashMap::new();
    let mut rarity_counts: HashMap<String, usize> = HashMap::new();
    let mut chapters_set: BTreeSet<u16> = BTreeSet::new();
    let mut pool_total: usize = 0;

    let mut exclusive_owned_count: usize = 0;
    let mut rarest_owned_name: Option<String> = None;
    let mut rarest_owned_days: i64 = -1;

    let mut matched_indices: Vec<usize> = Vec::new();

    for (i, entry) in idx.entries.iter().enumerate() {
        let is_owned = owned_set.contains(entry.item.id.as_str());
        if is_owned {
            if entry.item.rarity_stats.appearances == 0 {
                exclusive_owned_count += 1;
            } else if entry.item.rarity_stats.days_since_last_seen > rarest_owned_days {
                rarest_owned_days = entry.item.rarity_stats.days_since_last_seen;
                rarest_owned_name = Some(entry.item.name.clone());
            }
        }

        let in_pool = match effective_pool {
            "owned" => is_owned,
            "wishlist" => wish_set.contains(entry.item.id.as_str()),
            "custom" => custom_set.contains(entry.item.id.as_str()),
            _ => true,
        };
        if !in_pool {
            continue;
        }

        pool_total += 1;
        *type_counts.entry(entry.item.item_type.clone()).or_insert(0) += 1;
        if params.item_type == "all" || entry.item.item_type == params.item_type {
            *rarity_counts.entry(entry.rarity_key.clone()).or_insert(0) += 1;
        }
        if entry.chapter_num < 90 {
            chapters_set.insert(entry.chapter_num);
        }

        if params.item_type != "all" && entry.item.item_type != params.item_type {
            continue;
        }
        if params.rarity != "all" && entry.rarity_key != params.rarity {
            continue;
        }
        if params.chapter != "all"
            && entry.item.chapter.as_deref() != Some(params.chapter.as_str())
        {
            continue;
        }
        if params.only_styles && entry.styles_count == 0 {
            continue;
        }
        if params.only_exclusive && entry.item.rarity_stats.appearances > 0 {
            continue;
        }
        if params.only_vaulted300
            && (entry.item.rarity_stats.appearances == 0
                || entry
                    .item
                    .rarity_stats
                    .days_since_last_seen
                    .max(entry.item.rarity_stats.return_gap_days)
                    < 300)
        {
            continue;
        }
        if !q_lower.is_empty() && !entry.search_blob.contains(&q_lower) {
            continue;
        }

        matched_indices.push(i);
    }

    match params.sort.as_str() {
        "rarity" => {
            matched_indices.sort_by(|&a, &b| {
                idx.entries[b]
                    .rarity_rank
                    .cmp(&idx.entries[a].rarity_rank)
                    .then_with(|| idx.entries[a].item.name.cmp(&idx.entries[b].item.name))
            });
        }
        "vault_days" => {
            matched_indices.sort_by(|&a, &b| {
                let da = if idx.entries[a].item.rarity_stats.appearances > 0 {
                    idx.entries[a].item.rarity_stats.days_since_last_seen
                } else {
                    -1
                };
                let db = if idx.entries[b].item.rarity_stats.appearances > 0 {
                    idx.entries[b].item.rarity_stats.days_since_last_seen
                } else {
                    -1
                };
                db.cmp(&da)
                    .then_with(|| idx.entries[a].item.name.cmp(&idx.entries[b].item.name))
            });
        }
        "oldest_og" => {
            matched_indices.sort_by(|&a, &b| {
                idx.entries[a]
                    .chapter_num
                    .cmp(&idx.entries[b].chapter_num)
                    .then_with(|| idx.entries[a].season_num.cmp(&idx.entries[b].season_num))
                    .then_with(|| idx.entries[a].item.name.cmp(&idx.entries[b].item.name))
            });
        }
        "styles" => {
            matched_indices.sort_by(|&a, &b| {
                idx.entries[b]
                    .styles_count
                    .cmp(&idx.entries[a].styles_count)
                    .then_with(|| idx.entries[a].item.name.cmp(&idx.entries[b].item.name))
            });
        }
        "name" => {
            matched_indices.sort_by(|&a, &b| idx.entries[a].item.name.cmp(&idx.entries[b].item.name));
        }
        _ => {
            // "newest" — entries are already sorted by `added` desc!
        }
    }

    let total = matched_indices.len();
    let limit = params.limit.clamp(1, 250);
    let items: Vec<CosmeticItem> = matched_indices
        .into_iter()
        .skip(params.offset)
        .take(limit)
        .map(|i| idx.entries[i].item.clone())
        .collect();

    let chapters: Vec<String> = chapters_set.into_iter().map(|c| c.to_string()).collect();

    Ok(CatalogPageResponse {
        total,
        pool_total,
        items,
        type_counts,
        rarity_counts,
        chapters,
        exclusive_owned_count,
        rarest_owned_name,
        rarest_owned_days: rarest_owned_days.max(0),
    })
}

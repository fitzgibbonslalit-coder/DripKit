use crate::epic_auth::{
    get_app_client_token, get_valid_eos_token, get_valid_epic_session,
    invalidate_app_client_token_cache, invalidate_epic_session_cache, ActiveEpicSession,
    MCP_BASE_URL,
};
use crate::fortnite_api::{build_http_client, fetch_br_catalog_arc, normalize_rarity_key_rust};
use crate::models::{
    ActiveLobbyLoadout, BrModeStat, CalendarEventEntry, EpicFriendItem, EpicFullDashboard,
    EquipVariantChoice, FortniteCalendarPayload, FriendComparisonProfile, LockerValuation,
    MtxPurchaseRecord, PastSeasonStat, RankedTrackInfo, StwQuestEntry, VbucksPlatformEntry,
};
use crate::storage;
use chrono::Utc;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

const DEPLOYMENT_ID: &str = "62a9473a2dca46b29ccf17577fcf42d7";
const LOCKER_V4_BASE: &str = "https://fngw-svc-gc-livefn.ol.epicgames.com/api/locker/v4";
const STATS_BASE: &str =
    "https://statsproxy-public-service-live.ol.epicgames.com/statsproxy/api/statsv2/account";
const HABANERO_BASE: &str =
    "https://fn-service-habanero-live-public.ogs.live.on.epicgames.com/api/v1/games/fortnite/trackprogress";
const FRIENDS_BASE: &str =
    "https://friends-public-service-prod.ol.epicgames.com/friends/api/v1";
const ACCOUNT_PUB_URL: &str =
    "https://account-public-service-prod.ol.epicgames.com/account/api/public/account";
const STOREFRONT_CATALOG_URL: &str =
    "https://fngw-mcp-gc-livefn.ol.epicgames.com/fortnite/api/storefront/v2/catalog";

const DASHBOARD_TTL_SECS: i64 = 180;

fn strip_template_prefix(raw: &str) -> String {
    raw.split(':').nth(1).unwrap_or(raw).trim().to_string()
}

fn division_meta(div: i64) -> (&'static str, &'static str, &'static str) {
    match div {
        0 => ("Бронза I", "Bronze I", "#CD7F32"),
        1 => ("Бронза II", "Bronze II", "#CD7F32"),
        2 => ("Бронза III", "Bronze III", "#CD7F32"),
        3 => ("Серебро I", "Silver I", "#94A3B8"),
        4 => ("Серебро II", "Silver II", "#94A3B8"),
        5 => ("Серебро III", "Silver III", "#94A3B8"),
        6 => ("Золото I", "Gold I", "#F59E0B"),
        7 => ("Золото II", "Gold II", "#F59E0B"),
        8 => ("Золото III", "Gold III", "#F59E0B"),
        9 => ("Платина I", "Platinum I", "#2DD4BF"),
        10 => ("Платина II", "Platinum II", "#2DD4BF"),
        11 => ("Платина III", "Platinum III", "#2DD4BF"),
        12 => ("Бриллиант I", "Diamond I", "#38BDF8"),
        13 => ("Бриллиант II", "Diamond II", "#38BDF8"),
        14 => ("Бриллиант III", "Diamond III", "#38BDF8"),
        15 => ("Элита", "Elite", "#A855F7"),
        16 => ("Чемпион", "Champion", "#FF7B1C"),
        17.. => ("Нереальный (Unreal)", "Unreal", "#EC4899"),
        _ => ("Калибровка", "Unranked", "#64748B"),
    }
}

fn track_label(track_guid_or_type: &str) -> Option<(&'static str, &'static str)> {
    let lc = track_guid_or_type.to_lowercase();
    if lc.contains("nobuild") || lc.contains("zb") || lc.contains("zerobuild") {
        if lc.contains("figment") || lc.contains("og") {
            Some(("OG Нулевая высота", "OG Zero Build"))
        } else if lc.contains("blastberry") || lc.contains("reload") {
            Some(("Перезагрузка (Zero Build)", "Reload Zero Build"))
        } else {
            Some(("Нулевая высота", "Zero Build"))
        }
    } else if lc.contains("blastberry") || lc.contains("reload") {
        Some(("Перезагрузка (Стройка)", "Reload Build"))
    } else if lc.contains("figment") || lc.contains("og") {
        Some(("Fortnite OG", "Fortnite OG"))
    } else if lc.contains("delmar") || lc.contains("racing") {
        Some(("Rocket Racing", "Rocket Racing"))
    } else if lc.contains("ballistic") || lc.contains("feral") {
        Some(("Линия огня (Ballistic)", "Ballistic"))
    } else if lc.contains("br") || lc.contains("ranked-br") || lc.len() == 6 {
        Some(("Королевская битва", "Battle Royale"))
    } else {
        None
    }
}

fn estimate_item_vbucks(item_type: &str, rarity_key: &str) -> i64 {
    match item_type {
        "outfit" => match rarity_key {
            "legendary" => 2000,
            "icon" | "marvel" | "gaminglegends" | "starwars" | "dc" => 1500,
            "dark" | "lava" | "frozen" | "slurp" | "shadow" => 1500,
            "epic" => 1500,
            "rare" => 1200,
            "uncommon" => 800,
            _ => 800,
        },
        "pickaxe" | "glider" => match rarity_key {
            "legendary" => 1500,
            "epic" | "icon" | "marvel" | "gaminglegends" | "starwars" | "dc" => 1200,
            "rare" => 800,
            _ => 500,
        },
        "emote" => match rarity_key {
            "icon" | "marvel" | "epic" => 500,
            "rare" => 500,
            _ => 200,
        },
        "wrap" => match rarity_key {
            "epic" | "icon" | "marvel" => 500,
            _ => 300,
        },
        "shoe" => 800,
        _ => 400,
    }
}

fn apply_v4_slots_array(
    slots: &[Value],
    canonical_map: &HashMap<String, String>,
    out: &mut ActiveLobbyLoadout,
) {
    let canonicalize = |raw: &str| -> Option<String> {
        let stripped = strip_template_prefix(raw);
        if stripped.is_empty() {
            return None;
        }
        Some(
            canonical_map
                .get(&stripped.to_lowercase())
                .cloned()
                .unwrap_or(stripped),
        )
    };

    for slot in slots {
        let st = slot
            .get("slotTemplate")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();
        let eq = slot
            .get("equippedItemId")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if eq.is_empty() {
            continue;
        }
        if st.contains("character") {
            out.outfit_id = canonicalize(eq);
        } else if st.contains("backpack") {
            out.backpack_id = canonicalize(eq);
        } else if st.contains("pickaxe") {
            out.pickaxe_id = canonicalize(eq);
        } else if st.contains("glider") {
            out.glider_id = canonicalize(eq);
        } else if st.contains("shoe") {
            out.shoe_id = canonicalize(eq);
        } else if st.contains("contrail") {
            out.contrail_id = canonicalize(eq);
        } else if st.contains("wrap") && out.wrap_id.is_none() {
            out.wrap_id = canonicalize(eq);
        }
    }
}

fn parse_loadout_slots_from_v4(
    loadouts_obj: &Value,
    canonical_map: &HashMap<String, String>,
    preset_name: String,
) -> ActiveLobbyLoadout {
    let mut out = ActiveLobbyLoadout {
        preset_name,
        outfit_id: None,
        backpack_id: None,
        pickaxe_id: None,
        glider_id: None,
        wrap_id: None,
        shoe_id: None,
        contrail_id: None,
    };

    if let Some(map) = loadouts_obj.as_object() {
        for (_schema_key, loadout_val) in map {
            if let Some(slots) = loadout_val.get("loadoutSlots").and_then(|v| v.as_array()) {
                apply_v4_slots_array(slots, canonical_map, &mut out);
            }
        }
    }
    out
}

fn parse_habanero_tracks(arr: Vec<Value>) -> Vec<RankedTrackInfo> {
    let mut ranked_tracks: Vec<RankedTrackInfo> = Vec::new();
    let mut seen_modes: HashSet<String> = HashSet::new();
    for entry in arr {
        let guid = entry.get("trackguid").and_then(|v| v.as_str()).unwrap_or("");
        let ranking_type = entry
            .get("rankingType")
            .and_then(|v| v.as_str())
            .unwrap_or(guid);
        let div = entry.get("currentDivision").and_then(|v| v.as_i64()).unwrap_or(0);
        let prog = entry.get("promotionProgress").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let rank_pos = entry
            .get("currentPlayerRanking")
            .and_then(|v| v.as_i64())
            .filter(|&r| r > 0);
        let last_upd = entry
            .get("lastUpdated")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        // Skip completely untouched stale tracks (1970-01-01) unless division > 0
        if div == 0 && prog == 0.0 && last_upd.starts_with("1970") {
            continue;
        }

        let Some((m_ru, m_en)) = track_label(ranking_type) else {
            continue;
        };
        if seen_modes.contains(m_en) {
            continue;
        }
        seen_modes.insert(m_en.to_string());

        let (d_ru, d_en, d_col) = division_meta(div);
        ranked_tracks.push(RankedTrackInfo {
            track_id: ranking_type.to_string(),
            mode_ru: m_ru.to_string(),
            mode_en: m_en.to_string(),
            division: div,
            division_name_ru: d_ru.to_string(),
            division_name_en: d_en.to_string(),
            division_color: d_col.to_string(),
            progress_pct: (prog * 100.0).round().clamp(0.0, 100.0) as u8,
            player_ranking: rank_pos,
        });
    }
    ranked_tracks.sort_by(|a, b| b.division.cmp(&a.division));
    ranked_tracks
}

fn parse_statsproxy_v2(val: &Value) -> Vec<BrModeStat> {
    let mut br_stats: Vec<BrModeStat> = Vec::new();
    let Some(stats_obj) = val.get("stats").and_then(|s| s.as_object()) else {
        return br_stats;
    };

    #[derive(Default)]
    struct Bucket {
        wins: i64,
        kills: i64,
        deaths: i64,
        matches: i64,
        minutes: i64,
    }
    let mut all = Bucket::default();
    let mut solo = Bucket::default();
    let mut duo = Bucket::default();
    let mut squad = Bucket::default();

    for (k, v) in stats_obj {
        let Some(num) = v.as_i64() else { continue };
        if !k.starts_with("br_") {
            continue;
        }
        let is_ltm = k.contains("ltm") || k.contains("playground") || k.contains("creative");
        if is_ltm {
            continue;
        }
        let target = if k.contains("solo") {
            Some(&mut solo)
        } else if k.contains("duo") {
            Some(&mut duo)
        } else if k.contains("squad") || k.contains("trio") {
            Some(&mut squad)
        } else {
            None
        };

        let apply = |b: &mut Bucket| {
            if k.starts_with("br_placetop1_") {
                b.wins += num;
            } else if k.starts_with("br_kills_") {
                b.kills += num;
            } else if k.starts_with("br_deaths_") {
                b.deaths += num;
            } else if k.starts_with("br_matchesplayed_") {
                b.matches += num;
            } else if k.starts_with("br_minutesplayed_") {
                b.minutes += num;
            }
        };

        apply(&mut all);
        if let Some(tb) = target {
            apply(tb);
        }
    }

    let make_stat = |id: &str, ru_l: &str, en_l: &str, b: Bucket| -> BrModeStat {
        let effective_deaths = if b.deaths > 0 {
            b.deaths
        } else {
            (b.matches - b.wins).max(0)
        };
        let kd = if effective_deaths > 0 {
            ((b.kills as f64 / effective_deaths as f64) * 100.0).round() / 100.0
        } else {
            b.kills as f64
        };
        let wr = if b.matches > 0 {
            ((b.wins as f64 / b.matches as f64) * 1000.0).round() / 10.0
        } else {
            0.0
        };
        let hrs = ((b.minutes as f64 / 60.0) * 10.0).round() / 10.0;
        BrModeStat {
            mode_id: id.into(),
            label_ru: ru_l.into(),
            label_en: en_l.into(),
            wins: b.wins,
            kills: b.kills,
            deaths: effective_deaths,
            matches: b.matches,
            kd,
            winrate: wr,
            hours_played: hrs,
        }
    };

    if all.matches > 0 {
        br_stats.push(make_stat("all", "Все режимы", "Overall", all));
        br_stats.push(make_stat("solo", "Одиночки (Solo)", "Solo", solo));
        br_stats.push(make_stat("duo", "Парные (Duo)", "Duos", duo));
        br_stats.push(make_stat("squad", "Трио / Отряды", "Trios & Squads", squad));
    }
    br_stats
}

pub async fn fetch_full_epic_dashboard(
    language: &str,
    force: bool,
) -> Result<EpicFullDashboard, String> {
    let lang = if language.eq_ignore_ascii_case("ru") { "ru" } else { "en" };
    let cache_path = storage::cache_dir()?.join(format!("epic_dashboard_{lang}.json"));
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<EpicFullDashboard>(&cache_path)
        .ok()
        .flatten();

    if !force {
        if let Some(ref cached) = stale_cached {
            let stale_schema = cached.active_loadout.outfit_id.is_none()
                || cached.season_number == 0
                || (cached.account_level <= 1 && cached.valuation.outfits_count == 0)
                || cached
                    .br_stats
                    .first()
                    .map(|s| s.matches > s.wins && s.deaths == 0)
                    .unwrap_or(false);
            if now - cached.fetched_at < DASHBOARD_TTL_SECS && !stale_schema {
                return Ok(cached.clone());
            }
        }
    }

    let session = match get_valid_epic_session().await {
        Ok(s) => s,
        Err(err) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(err);
        }
    };

    let dashboard = match fetch_dashboard_with_session(lang, &session).await {
        Ok(d) => d,
        Err((401 | 403, _)) => {
            invalidate_epic_session_cache();
            let fresh = get_valid_epic_session().await?;
            match fetch_dashboard_with_session(lang, &fresh).await {
                Ok(d) => d,
                Err((_, msg)) => {
                    if let Some(stale) = stale_cached {
                        return Ok(stale);
                    }
                    return Err(msg);
                }
            }
        }
        Err((_, msg)) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(msg);
        }
    };

    let _ = storage::write_json_atomic(&cache_path, &dashboard);
    Ok(dashboard)
}

async fn fetch_dashboard_with_session(
    lang: &str,
    session: &ActiveEpicSession,
) -> Result<EpicFullDashboard, (u16, String)> {
    let now = Utc::now().timestamp();
    let client = build_http_client().map_err(|e| (0u16, e))?;
    let acc_id = &session.account_id;
    let token = &session.access_token;
    let eos_token_opt = get_valid_eos_token(session).await.ok();
    let lv4_token = eos_token_opt.as_deref().unwrap_or(token);

    let athena_url = format!("{MCP_BASE_URL}/{acc_id}/client/QueryProfile?profileId=athena&rvn=-1");
    let cc_url = format!("{MCP_BASE_URL}/{acc_id}/client/QueryProfile?profileId=common_core&rvn=-1");
    let stw_url = format!("{MCP_BASE_URL}/{acc_id}/client/QueryProfile?profileId=campaign&rvn=-1");
    let locker_v4_url = format!("{LOCKER_V4_BASE}/{DEPLOYMENT_ID}/account/{acc_id}/items");
    let stats_url = format!("{STATS_BASE}/{acc_id}");
    let hab_url = format!("{HABANERO_BASE}/{acc_id}");
    let friends_url = format!("{FRIENDS_BASE}/{acc_id}/summary");

    // Fire all 7 Epic service requests in parallel!
    let ((athena_res, cc_res, stw_res, lv4_res), (stats_res, hab_res, friends_res)) =
        futures::future::join(
            futures::future::join4(
                client.post(&athena_url).bearer_auth(token).json(&json!({})).send(),
                client.post(&cc_url).bearer_auth(token).json(&json!({})).send(),
                client.post(&stw_url).bearer_auth(token).json(&json!({})).send(),
                client.get(&locker_v4_url).bearer_auth(lv4_token).send(),
            ),
            futures::future::join3(
                client.get(&stats_url).bearer_auth(token).send(),
                client.get(&hab_url).bearer_auth(token).send(),
                client.get(&friends_url).bearer_auth(token).send(),
            ),
        )
        .await;

    let athena_resp =
        athena_res.map_err(|e| (0u16, format!("Ошибка соединения с профилем Fortnite: {e}")))?;
    if !athena_resp.status().is_success() {
        let code = athena_resp.status().as_u16();
        return Err((code, format!("Ошибка чтения профиля Fortnite (HTTP {code}).")));
    }

    let catalog = fetch_br_catalog_arc(lang, false)
        .await
        .map_err(|e| (0u16, e))?;
    let mut canonical_map: HashMap<String, String> = HashMap::with_capacity(catalog.items.len());
    let mut name_by_id: HashMap<String, String> = HashMap::with_capacity(catalog.items.len());
    for c in &catalog.items {
        canonical_map.insert(c.id.to_lowercase(), c.id.clone());
        name_by_id.insert(c.id.to_lowercase(), c.name.clone());
    }

    // 1. Parse ATHENA profile
    let mut season_number = 0;
    let mut season_level = 1;
    let mut account_level = 1;
    let mut book_level = 1;
    let mut book_purchased = false;
    let mut battlestars = 0;
    let mut xp = 0;
    let mut supercharged_xp = 0;
    let mut has_victory_crown = false;
    let mut crowned_wins = 0;
    let mut total_crowns_bestowed = 0;
    let mut past_seasons: Vec<PastSeasonStat> = Vec::new();
    let mut favorite_ids: Vec<String> = Vec::new();
    let mut archived_ids: Vec<String> = Vec::new();
    let mut unlocked_variants: HashMap<String, Vec<String>> = HashMap::new();
    let mut owned_canonical_set: HashSet<String> = HashSet::new();
    let mut fallback_loadout = ActiveLobbyLoadout {
        preset_name: if lang == "ru" { "Текущий сет".into() } else { "Active Loadout".into() },
        outfit_id: None,
        backpack_id: None,
        pickaxe_id: None,
        glider_id: None,
        wrap_id: None,
        shoe_id: None,
        contrail_id: None,
    };

    if let Ok(val) = athena_resp.json::<Value>().await {
                if let Some(prof) = val
                    .get("profileChanges")
                    .and_then(|a| a.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("profile"))
                {
                    if let Some(attrs) = prof.get("stats").and_then(|s| s.get("attributes")) {
                        season_number = attrs.get("season_num").and_then(|v| v.as_i64()).unwrap_or(0);
                        season_level = attrs.get("level").and_then(|v| v.as_i64()).unwrap_or(1);
                        account_level = attrs.get("accountLevel").and_then(|v| v.as_i64()).unwrap_or(season_level);
                        book_level = attrs.get("book_level").and_then(|v| v.as_i64()).unwrap_or(1);
                        book_purchased = attrs.get("book_purchased").and_then(|v| v.as_bool()).unwrap_or(false);
                        battlestars = attrs.get("battlestars").and_then(|v| v.as_i64()).unwrap_or(0);
                        xp = attrs.get("xp").and_then(|v| v.as_i64()).unwrap_or(0);
                        supercharged_xp = attrs.get("rested_xp").and_then(|v| v.as_i64()).unwrap_or(0);

                        if let Some(ps) = attrs.get("past_seasons").and_then(|v| v.as_array()) {
                            for s in ps {
                                let sn = s.get("seasonNumber").and_then(|v| v.as_i64()).unwrap_or(0);
                                let lvl = s.get("seasonLevel").and_then(|v| v.as_i64()).unwrap_or(0);
                                if sn > 0 && lvl > 0 {
                                    past_seasons.push(PastSeasonStat {
                                        season_number: sn,
                                        num_wins: s.get("numWins").and_then(|v| v.as_i64()).unwrap_or(0),
                                        season_level: lvl,
                                        book_level: s.get("bookLevel").and_then(|v| v.as_i64()).unwrap_or(0),
                                        purchased_vip: s.get("purchasedVIP").and_then(|v| v.as_bool()).unwrap_or(false),
                                    });
                                }
                            }
                        }
                    }

                    if let Some(items) = prof.get("items").and_then(|i| i.as_object()) {
                        for (_guid, item_val) in items {
                            let tid = item_val
                                .get("templateId")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            let tid_lc = tid.to_lowercase();

                            if tid_lc.starts_with("victorycrown:") {
                                if let Some(vc) = item_val
                                    .get("attributes")
                                    .and_then(|a| a.get("victory_crown_account_data"))
                                {
                                    has_victory_crown = vc
                                        .get("has_victory_crown")
                                        .and_then(|v| v.as_bool())
                                        .unwrap_or(false);
                                    crowned_wins = vc
                                        .get("total_royal_royales_achieved_count")
                                        .and_then(|v| v.as_i64())
                                        .unwrap_or(0);
                                    total_crowns_bestowed = vc
                                        .get("total_victory_crowns_bestowed_count")
                                        .and_then(|v| v.as_i64())
                                        .unwrap_or(0);
                                }
                                continue;
                            }

                            if tid_lc.starts_with("cosmeticlocker:") && fallback_loadout.outfit_id.is_none() {
                                if let Some(slots) = item_val
                                    .get("attributes")
                                    .and_then(|a| a.get("locker_slots_data"))
                                    .and_then(|l| l.get("slots"))
                                {
                                    let get_slot = |name: &str| -> Option<String> {
                                        let raw = slots
                                            .get(name)?
                                            .get("items")?
                                            .as_array()?
                                            .first()?
                                            .as_str()?;
                                        if raw.is_empty() {
                                            return None;
                                        }
                                        let s = strip_template_prefix(raw);
                                        Some(canonical_map.get(&s.to_lowercase()).cloned().unwrap_or(s))
                                    };
                                    fallback_loadout.outfit_id = get_slot("Character");
                                    fallback_loadout.backpack_id = get_slot("Backpack");
                                    fallback_loadout.pickaxe_id = get_slot("Pickaxe");
                                    fallback_loadout.glider_id = get_slot("Glider");
                                    fallback_loadout.wrap_id = get_slot("ItemWrap");
                                }
                                continue;
                            }

                            let raw_id = strip_template_prefix(&tid_lc);
                            if raw_id.is_empty() {
                                continue;
                            }
                            let canon_id = canonical_map
                                .get(&raw_id)
                                .cloned()
                                .unwrap_or_else(|| raw_id.clone());

                            if tid_lc.starts_with("athena")
                                || tid_lc.starts_with("cosmeticshoes:")
                                || tid_lc.starts_with("sparks")
                                || tid_lc.starts_with("vehiclecosmetics_")
                            {
                                owned_canonical_set.insert(canon_id.clone());
                            }

                            if let Some(iattrs) = item_val.get("attributes") {
                                if iattrs.get("favorite").and_then(|v| v.as_bool()) == Some(true) {
                                    favorite_ids.push(canon_id.clone());
                                }
                                if iattrs.get("archived").and_then(|v| v.as_bool()) == Some(true) {
                                    archived_ids.push(canon_id.clone());
                                }
                                if let Some(vars) = iattrs.get("variants").and_then(|v| v.as_array()) {
                                    let mut tags = Vec::new();
                                    for v in vars {
                                        if let Some(owned_arr) = v.get("owned").and_then(|o| o.as_array()) {
                                            for t in owned_arr {
                                                if let Some(ts) = t.as_str() {
                                                    tags.push(ts.to_string());
                                                }
                                            }
                                        }
                                    }
                                    if !tags.is_empty() {
                                        unlocked_variants.insert(canon_id, tags);
                                    }
                                }
                            }
                        }
                    }
                }
            }

    past_seasons.sort_by(|a, b| b.season_number.cmp(&a.season_number));

    // Compute Locker Valuation
    let mut valuation = LockerValuation {
        total_vbucks_value: 0,
        shop_items_count: 0,
        exclusive_items_count: 0,
        outfits_count: 0,
        pickaxes_count: 0,
        backblings_count: 0,
        gliders_count: 0,
        emotes_count: 0,
        wraps_count: 0,
    };

    for item in &catalog.items {
        if !owned_canonical_set.contains(&item.id) {
            continue;
        }
        match item.item_type.as_str() {
            "outfit" => valuation.outfits_count += 1,
            "pickaxe" => valuation.pickaxes_count += 1,
            "backpack" => valuation.backblings_count += 1,
            "glider" => valuation.gliders_count += 1,
            "emote" => valuation.emotes_count += 1,
            "wrap" => valuation.wraps_count += 1,
            _ => {}
        }
        if item.rarity_stats.appearances > 0 {
            valuation.shop_items_count += 1;
            let (rk, _) = normalize_rarity_key_rust(&item.rarity);
            if item.item_type != "backpack" {
                valuation.total_vbucks_value += estimate_item_vbucks(&item.item_type, rk);
            }
        } else {
            valuation.exclusive_items_count += 1;
        }
    }

    // 2. Parse LockerService v4 (Chapter 5/6/7 Active Loadout & Presets)
    let mut active_loadout = fallback_loadout;
    let mut game_presets: Vec<ActiveLobbyLoadout> = Vec::new();
    if let Ok(resp) = lv4_res {
        if resp.status().is_success() {
            if let Ok(lv4_val) = resp.json::<Value>().await {
                if let Some(alg) = lv4_val.get("activeLoadoutGroup") {
                    if let Some(ld) = alg.get("loadouts") {
                        let parsed = parse_loadout_slots_from_v4(
                            ld,
                            &canonical_map,
                            if lang == "ru" { "Сейчас в лобби".into() } else { "Live in Lobby".into() },
                        );
                        if parsed.outfit_id.is_some() {
                            active_loadout = parsed;
                        }
                    }
                }
                if let Some(presets_arr) = lv4_val.get("loadoutGroupPresets").and_then(|v| v.as_array()) {
                    for (idx, p) in presets_arr.iter().enumerate() {
                        let pname = p
                            .get("displayName")
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.trim().is_empty())
                            .map(|s| s.to_string())
                            .unwrap_or_else(|| format!("Preset #{}", idx + 1));
                        if let Some(ld) = p.get("loadouts") {
                            let parsed = parse_loadout_slots_from_v4(ld, &canonical_map, pname);
                            if parsed.outfit_id.is_some() {
                                game_presets.push(parsed);
                            }
                        }
                    }
                }
                if let Some(char_presets) = lv4_val.get("loadoutPresets").and_then(|v| v.as_array()) {
                    for (idx, p) in char_presets.iter().enumerate() {
                        let ltype = p
                            .get("loadoutType")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_lowercase();
                        if !ltype.contains("character") {
                            continue;
                        }
                        let pname = p
                            .get("displayName")
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.trim().is_empty())
                            .map(|s| s.to_string())
                            .unwrap_or_else(|| format!("Preset #{}", idx + 1));
                        if let Some(slots) = p.get("loadoutSlots").and_then(|v| v.as_array()) {
                            let mut parsed = ActiveLobbyLoadout {
                                preset_name: pname,
                                outfit_id: None,
                                backpack_id: None,
                                pickaxe_id: None,
                                glider_id: None,
                                wrap_id: None,
                                shoe_id: None,
                                contrail_id: None,
                            };
                            apply_v4_slots_array(slots, &canonical_map, &mut parsed);
                            if parsed.outfit_id.is_some()
                                && !game_presets.iter().any(|gp| {
                                    gp.preset_name == parsed.preset_name && gp.outfit_id == parsed.outfit_id
                                })
                            {
                                game_presets.push(parsed);
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Parse COMMON_CORE (Wallet, Refunds, Purchases, Gifts, SAC)
    let mut vbucks_total = 0i64;
    let mut vbucks_breakdown: Vec<VbucksPlatformEntry> = Vec::new();
    let mut refund_credits = 0i64;
    let mut refunds_used = 0i64;
    let mut next_refund_date: Option<String> = None;
    let mut daily_gifts_remaining = 5i64;
    let mut gifts_sent_total = 0i64;
    let mut gifts_received_total = 0i64;
    let mut affiliate_slug: Option<String> = None;
    let mut affiliate_set_time: Option<String> = None;
    let mut purchases: Vec<MtxPurchaseRecord> = Vec::new();

    if let Ok(resp) = cc_res {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<Value>().await {
                if let Some(prof) = val
                    .get("profileChanges")
                    .and_then(|a| a.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("profile"))
                {
                    if let Some(items) = prof.get("items").and_then(|i| i.as_object()) {
                        for (_guid, item_val) in items {
                            let tid = item_val
                                .get("templateId")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            if tid.to_lowercase().starts_with("currency:mtx") {
                                let qty = item_val.get("quantity").and_then(|v| v.as_i64()).unwrap_or(0);
                                if qty > 0 {
                                    vbucks_total += qty;
                                    let plat = item_val
                                        .get("attributes")
                                        .and_then(|a| a.get("platform"))
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("Shared")
                                        .to_string();
                                    let src = strip_template_prefix(tid);
                                    vbucks_breakdown.push(VbucksPlatformEntry {
                                        platform: plat,
                                        source: src,
                                        amount: qty,
                                    });
                                }
                            }
                        }
                    }

                    if let Some(attrs) = prof.get("stats").and_then(|s| s.get("attributes")) {
                        affiliate_slug = attrs
                            .get("mtx_affiliate")
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.is_empty())
                            .map(|s| s.to_string());
                        affiliate_set_time = attrs
                            .get("mtx_affiliate_set_time")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string());

                        if let Some(gh) = attrs.get("gift_history") {
                            gifts_sent_total = gh.get("num_sent").and_then(|v| v.as_i64()).unwrap_or(0);
                            gifts_received_total = gh.get("num_received").and_then(|v| v.as_i64()).unwrap_or(0);
                            if let Some(gifts_arr) = gh.get("gifts").and_then(|v| v.as_array()) {
                                let cutoff = Utc::now().timestamp() - 86_400;
                                let recent_sent = gifts_arr
                                    .iter()
                                    .filter(|g| {
                                        g.get("date")
                                            .and_then(|v| v.as_str())
                                            .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
                                            .map(|dt| dt.timestamp() >= cutoff)
                                            .unwrap_or(false)
                                    })
                                    .count() as i64;
                                daily_gifts_remaining = (5 - recent_sent).clamp(0, 5);
                            }
                        }

                        if let Some(ph) = attrs.get("mtx_purchase_history") {
                            refund_credits = ph.get("refundCredits").and_then(|v| v.as_i64()).unwrap_or(0);
                            refunds_used = ph.get("refundsUsed").and_then(|v| v.as_i64()).unwrap_or(0);
                            next_refund_date = ph
                                .get("tokenRefreshReferenceTime")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string());

                            if let Some(parr) = ph.get("purchases").and_then(|v| v.as_array()) {
                                for p in parr.iter().rev().take(60) {
                                    let pid = p.get("purchaseId").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                    let pdate = p.get("purchaseDate").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                    let paid = p.get("totalMtxPaid").and_then(|v| v.as_i64()).unwrap_or(0);
                                    let free_ref = p.get("freeRefundEligible").and_then(|v| v.as_bool()).unwrap_or(false);
                                    let is_refunded = p.get("refundDate").and_then(|v| v.as_str()).is_some();

                                    let mut loot_ids = Vec::new();
                                    let mut loot_names = Vec::new();
                                    if let Some(lres) = p.get("lootResult").and_then(|v| v.as_array()) {
                                        for lr in lres {
                                            if let Some(it) = lr.get("itemType").and_then(|v| v.as_str()) {
                                                let sid = strip_template_prefix(it).to_lowercase();
                                                if !sid.is_empty() && !sid.starts_with("mtx") {
                                                    let disp = name_by_id
                                                        .get(&sid)
                                                        .cloned()
                                                        .unwrap_or_else(|| sid.clone());
                                                    loot_ids.push(sid);
                                                    loot_names.push(disp);
                                                }
                                            }
                                        }
                                    }

                                    purchases.push(MtxPurchaseRecord {
                                        purchase_id: pid,
                                        purchase_date: pdate,
                                        total_mtx_paid: paid,
                                        free_refund_eligible: free_ref,
                                        is_refunded,
                                        loot_ids,
                                        loot_names,
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. Parse CAMPAIGN (Save the World / PvE Founder Check)
    let mut stw_owned = false;
    let mut stw_founder = false;
    let mut stw_daily_quests: Vec<StwQuestEntry> = Vec::new();

    if let Ok(resp) = stw_res {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<Value>().await {
                if let Some(items) = val
                    .get("profileChanges")
                    .and_then(|a| a.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("profile"))
                    .and_then(|p| p.get("items"))
                    .and_then(|i| i.as_object())
                {
                    stw_owned = !items.is_empty();
                    for (_guid, iv) in items {
                        let tid = iv
                            .get("templateId")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_lowercase();
                        if tid == "token:receivemtxcurrency" {
                            stw_founder = true;
                        }
                        if tid.starts_with("quest:daily_") {
                            let state = iv
                                .get("attributes")
                                .and_then(|a| a.get("quest_state"))
                                .and_then(|v| v.as_str())
                                .unwrap_or("Active");
                            if state.eq_ignore_ascii_case("Active") {
                                let qname = strip_template_prefix(&tid).replace('_', " ");
                                let vb = if stw_founder {
                                    if tid.contains("all") || tid.contains("missions") {
                                        130
                                    } else {
                                        80
                                    }
                                } else {
                                    0
                                };
                                stw_daily_quests.push(StwQuestEntry { name: qname, vbucks: vb });
                            }
                        }
                    }
                }
            }
        }
    }

    // 5. Parse HABANERO RANKED
    let mut ranked_tracks: Vec<RankedTrackInfo> = Vec::new();
    if let Ok(resp) = hab_res {
        if resp.status().is_success() {
            if let Ok(arr) = resp.json::<Vec<Value>>().await {
                ranked_tracks = parse_habanero_tracks(arr);
            }
        }
    }

    // 6. Parse STATSPROXY v2 (Battle Royale Combat Stats)
    let mut br_stats: Vec<BrModeStat> = Vec::new();
    if let Ok(resp) = stats_res {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<Value>().await {
                br_stats = parse_statsproxy_v2(&val);
            }
        }
    }

    // 7. Parse FRIENDS summary + resolve display names (top 40)
    let mut friends: Vec<EpicFriendItem> = Vec::new();
    let mut friends_total = 0usize;
    if let Ok(resp) = friends_res {
        if resp.status().is_success() {
            if let Ok(fval) = resp.json::<Value>().await {
                if let Some(farr) = fval.get("friends").and_then(|v| v.as_array()) {
                    friends_total = farr.len();
                    let ids: Vec<String> = farr
                        .iter()
                        .take(50)
                        .filter_map(|f| f.get("accountId").and_then(|v| v.as_str()).map(|s| s.to_string()))
                        .collect();

                    if !ids.is_empty() {
                        let qs = ids
                            .iter()
                            .map(|id| format!("accountId={id}"))
                            .collect::<Vec<_>>()
                            .join("&");
                        let lookup_url = format!("{ACCOUNT_PUB_URL}?{qs}");
                        if let Ok(lresp) = client.get(&lookup_url).bearer_auth(token).send().await {
                            if lresp.status().is_success() {
                                if let Ok(accs) = lresp.json::<Vec<Value>>().await {
                                    for a in accs {
                                        let aid = a.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                        let dname = a
                                            .get("displayName")
                                            .and_then(|v| v.as_str())
                                            .or_else(|| {
                                                a.get("externalAuths")
                                                    .and_then(|e| e.as_object())
                                                    .and_then(|m| m.values().next())
                                                    .and_then(|v| v.get("externalDisplayName"))
                                                    .and_then(|v| v.as_str())
                                            })
                                            .unwrap_or("Epic Player")
                                            .to_string();
                                        if !aid.is_empty() {
                                            friends.push(EpicFriendItem {
                                                account_id: aid,
                                                display_name: dname,
                                            });
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    friends.sort_by(|a, b| a.display_name.to_lowercase().cmp(&b.display_name.to_lowercase()));

    Ok(EpicFullDashboard {
        account_id: session.account_id.clone(),
        display_name: session.display_name.clone(),
        fetched_at: now,
        season_number,
        season_level,
        account_level,
        book_level,
        book_purchased,
        battlestars,
        xp,
        supercharged_xp,
        has_victory_crown,
        crowned_wins,
        total_crowns_bestowed,
        past_seasons,
        favorite_ids,
        archived_ids,
        unlocked_variants,
        active_loadout,
        game_presets,
        valuation,
        vbucks_total,
        vbucks_breakdown,
        refund_credits,
        refunds_used,
        next_refund_date,
        daily_gifts_remaining,
        gifts_sent_total,
        gifts_received_total,
        affiliate_slug,
        affiliate_set_time,
        purchases,
        stw_owned,
        stw_founder,
        stw_daily_quests,
        ranked_tracks,
        br_stats,
        friends,
        friends_total,
    })
}

fn upsert_v4_slot(
    slots: &mut Vec<Value>,
    slot_template: &str,
    new_equipped_id: Option<String>,
    clear_if_none: bool,
    custom_variants: Option<Vec<Value>>,
) {
    let existing = slots.iter_mut().find(|slot| {
        slot.get("slotTemplate")
            .and_then(|v| v.as_str())
            .map(|st| st.eq_ignore_ascii_case(slot_template))
            .unwrap_or(false)
    });

    if let Some(target_id) = new_equipped_id {
        if let Some(obj) = existing.and_then(|v| v.as_object_mut()) {
            let changed = obj
                .get("equippedItemId")
                .and_then(|v| v.as_str())
                .map(|prev| !prev.eq_ignore_ascii_case(&target_id))
                .unwrap_or(true);
            obj.insert("equippedItemId".to_string(), Value::String(target_id));
            if let Some(cv) = custom_variants {
                obj.insert("itemCustomizations".to_string(), Value::Array(cv));
            } else if changed || !obj.contains_key("itemCustomizations") {
                obj.insert("itemCustomizations".to_string(), json!([]));
            }
        } else {
            slots.push(json!({
                "slotTemplate": slot_template,
                "equippedItemId": target_id,
                "itemCustomizations": custom_variants.unwrap_or_default()
            }));
        }
    } else if clear_if_none {
        if let Some(obj) = existing.and_then(|v| v.as_object_mut()) {
            obj.remove("equippedItemId");
            obj.insert("itemCustomizations".to_string(), json!([]));
        }
    }
}

fn ensure_schema_slots<'a>(loadouts: &'a mut Value, schema_key: &str) -> Result<&'a mut Vec<Value>, String> {
    let map = loadouts
        .as_object_mut()
        .ok_or_else(|| "Некорректная структура loadouts в ответе LockerService v4.".to_string())?;
    let entry = map
        .entry(schema_key.to_string())
        .or_insert_with(|| json!({ "loadoutSlots": [], "shuffleType": "DISABLED" }));
    let obj = entry
        .as_object_mut()
        .ok_or_else(|| format!("Некорректный формат схемы {schema_key}."))?;
    if !obj.get("loadoutSlots").map(|v| v.is_array()).unwrap_or(false) {
        obj.insert("loadoutSlots".to_string(), json!([]));
    }
    if !obj.contains_key("shuffleType") {
        obj.insert("shuffleType".to_string(), json!("DISABLED"));
    }
    obj.get_mut("loadoutSlots")
        .and_then(|v| v.as_array_mut())
        .ok_or_else(|| format!("Не удалось открыть слоты схемы {schema_key}."))
}

/// Equips the chosen combo (with optional Edit Styles, Kicks & Contrails) onto LockerService v4.
pub async fn equip_combo_in_fortnite(
    outfit_id: Option<String>,
    backpack_id: Option<String>,
    pickaxe_id: Option<String>,
    glider_id: Option<String>,
    wrap_id: Option<String>,
    shoe_id: Option<String>,
    contrail_id: Option<String>,
    outfit_variants: Option<Vec<EquipVariantChoice>>,
) -> Result<String, String> {
    let Some(raw_outfit) = outfit_id.as_ref().filter(|s| !s.trim().is_empty()) else {
        return Err("Сначала выбери скин персонажа.".to_string());
    };

    let mut session = get_valid_epic_session().await?;
    let mut eos_token = get_valid_eos_token(&session).await?;
    let client = build_http_client()?;

    let get_url = format!("{LOCKER_V4_BASE}/{DEPLOYMENT_ID}/account/{}/items", session.account_id);
    let mut resp = client
        .get(&get_url)
        .bearer_auth(&eos_token)
        .send()
        .await
        .map_err(|e| format!("LockerService v4 connection error: {e}"))?;

    if matches!(resp.status().as_u16(), 401 | 403) {
        invalidate_epic_session_cache();
        session = get_valid_epic_session().await?;
        eos_token = get_valid_eos_token(&session).await?;
        let retry_url = format!("{LOCKER_V4_BASE}/{DEPLOYMENT_ID}/account/{}/items", session.account_id);
        resp = client
            .get(&retry_url)
            .bearer_auth(&eos_token)
            .send()
            .await
            .map_err(|e| format!("LockerService v4 retry error: {e}"))?;
    }
    let acc_id = &session.account_id;

    if !resp.status().is_success() {
        return Err(format!(
            "Сервер шкафчика Epic вернул HTTP {}. Попробуй пересинхронизировать профиль.",
            resp.status()
        ));
    }

    let lv4: Value = resp
        .json()
        .await
        .map_err(|e| format!("Не удалось разобрать ответ LockerService v4: {e}"))?;
    let alg = lv4
        .get("activeLoadoutGroup")
        .ok_or_else(|| "В ответе LockerService v4 отсутствует activeLoadoutGroup.".to_string())?;
    let mut loadouts = alg.get("loadouts").cloned().unwrap_or_else(|| json!({}));

    let char_customs: Option<Vec<Value>> = outfit_variants.and_then(|vars| {
        let arr: Vec<Value> = vars
            .into_iter()
            .filter(|v| !v.channel.trim().is_empty() && !v.tag.trim().is_empty())
            .map(|v| {
                json!({
                    "channelTag": v.channel,
                    "variantTag": v.tag,
                    "additionalData": ""
                })
            })
            .collect();
        if arr.is_empty() { None } else { Some(arr) }
    });

    {
        let c_slots = ensure_schema_slots(&mut loadouts, "CosmeticLoadout:LoadoutSchema_Character")?;
        upsert_v4_slot(
            c_slots,
            "CosmeticLoadoutSlotTemplate:LoadoutSlot_Character",
            Some(format!("AthenaCharacter:{}", raw_outfit.trim().to_lowercase())),
            false,
            char_customs,
        );
        let bp_target = backpack_id
            .as_ref()
            .filter(|s| !s.trim().is_empty())
            .map(|id| format!("AthenaBackpack:{}", id.trim().to_lowercase()));
        upsert_v4_slot(
            c_slots,
            "CosmeticLoadoutSlotTemplate:LoadoutSlot_Backpack",
            bp_target,
            true,
            None,
        );
        if let Some(pid) = pickaxe_id.as_ref().filter(|s| !s.trim().is_empty()) {
            upsert_v4_slot(
                c_slots,
                "CosmeticLoadoutSlotTemplate:LoadoutSlot_Pickaxe",
                Some(format!("AthenaPickaxe:{}", pid.trim().to_lowercase())),
                false,
                None,
            );
        }
        if let Some(gid) = glider_id.as_ref().filter(|s| !s.trim().is_empty()) {
            upsert_v4_slot(
                c_slots,
                "CosmeticLoadoutSlotTemplate:LoadoutSlot_Glider",
                Some(format!("AthenaGlider:{}", gid.trim().to_lowercase())),
                false,
                None,
            );
        }
        if let Some(ref s_raw) = shoe_id {
            let trimmed = s_raw.trim();
            if trimmed == "__clear__" {
                upsert_v4_slot(
                    c_slots,
                    "CosmeticLoadoutSlotTemplate:LoadoutSlot_Shoes",
                    None,
                    true,
                    None,
                );
            } else if !trimmed.is_empty() {
                upsert_v4_slot(
                    c_slots,
                    "CosmeticLoadoutSlotTemplate:LoadoutSlot_Shoes",
                    Some(format!("CosmeticShoes:{}", trimmed.to_lowercase())),
                    false,
                    None,
                );
            }
        }
        if let Some(ref c_raw) = contrail_id {
            let trimmed = c_raw.trim();
            if trimmed == "__clear__" {
                upsert_v4_slot(
                    c_slots,
                    "CosmeticLoadoutSlotTemplate:LoadoutSlot_Contrails",
                    None,
                    true,
                    None,
                );
            } else if !trimmed.is_empty() {
                upsert_v4_slot(
                    c_slots,
                    "CosmeticLoadoutSlotTemplate:LoadoutSlot_Contrails",
                    Some(format!("AthenaSkyDiveContrail:{}", trimmed.to_lowercase())),
                    false,
                    None,
                );
            }
        }
    }

    if let Some(wid) = wrap_id.as_ref().filter(|s| !s.trim().is_empty()) {
        let w_slots = ensure_schema_slots(&mut loadouts, "CosmeticLoadout:LoadoutSchema_Wraps")?;
        let wrap_tid = format!("AthenaItemWrap:{}", wid.trim().to_lowercase());
        for idx in 0..=6 {
            upsert_v4_slot(
                w_slots,
                &format!("CosmeticLoadoutSlotTemplate:LoadoutSlot_Wrap_{idx}"),
                Some(wrap_tid.clone()),
                false,
                None,
            );
        }
    }

    let put_url = format!("{LOCKER_V4_BASE}/{DEPLOYMENT_ID}/account/{acc_id}/active-loadout-group");
    let mut presp = client
        .put(&put_url)
        .bearer_auth(&eos_token)
        .json(&json!({ "loadouts": loadouts }))
        .send()
        .await
        .map_err(|e| format!("Ошибка отправки шкафчика в Epic: {e}"))?;

    if presp.status().as_u16() == 400 {
        let full_body = json!({
            "deploymentId": DEPLOYMENT_ID,
            "accountId": acc_id,
            "athenaItemId": alg.get("athenaItemId").cloned().unwrap_or(json!("")),
            "creationTime": alg.get("creationTime").cloned().unwrap_or(json!("")),
            "loadouts": loadouts,
            "shuffleType": "DISABLED"
        });
        presp = client
            .put(&put_url)
            .bearer_auth(&eos_token)
            .json(&full_body)
            .send()
            .await
            .map_err(|e| format!("Ошибка повторной отправки шкафчика в Epic: {e}"))?;
    }

    let put_status = presp.status();
    if put_status.is_success() {
        if let Ok(cdir) = storage::cache_dir() {
            let _ = std::fs::remove_file(cdir.join("epic_dashboard_ru.json"));
            let _ = std::fs::remove_file(cdir.join("epic_dashboard_en.json"));
        }
        return Ok("Сет успешно надет в Fortnite! (Если игра запущена, перезайди в лобби)".to_string());
    }

    let err_msg = presp.text().await.unwrap_or_default();
    Err(format!(
        "Epic отклонил смену шкафчика (HTTP {put_status}): {err_msg}"
    ))
}

/// Sets or clears Support-A-Creator code on `common_core`
pub async fn set_support_a_creator(slug: &str) -> Result<String, String> {
    let mut session = get_valid_epic_session().await?;
    let client = build_http_client()?;
    let mut url = format!(
        "{MCP_BASE_URL}/{}/client/SetAffiliateName?profileId=common_core&rvn=-1",
        session.account_id
    );
    let mut resp = client
        .post(&url)
        .bearer_auth(&session.access_token)
        .json(&json!({ "affiliateName": slug.trim() }))
        .send()
        .await
        .map_err(|e| format!("Epic SAC request failed: {e}"))?;

    if matches!(resp.status().as_u16(), 401 | 403) {
        invalidate_epic_session_cache();
        session = get_valid_epic_session().await?;
        url = format!(
            "{MCP_BASE_URL}/{}/client/SetAffiliateName?profileId=common_core&rvn=-1",
            session.account_id
        );
        resp = client
            .post(&url)
            .bearer_auth(&session.access_token)
            .json(&json!({ "affiliateName": slug.trim() }))
            .send()
            .await
            .map_err(|e| format!("Epic SAC retry failed: {e}"))?;
    }

    if !resp.status().is_success() {
        return Err("Creator code not found or rejected by Epic.".to_string());
    }
    Ok(slug.trim().to_string())
}

/// Purchases a cosmetic from Today's Fortnite Item Shop using the account's V-Bucks
/// Strictly verifies `expected_price` against Epic's live storefront catalog before executing!
pub async fn purchase_shop_cosmetic(
    cosmetic_id: &str,
    expected_price: i64,
) -> Result<i64, String> {
    if expected_price <= 0 {
        return Err("Некорректная цена предмета.".to_string());
    }
    let mut session = get_valid_epic_session().await?;
    let client = build_http_client()?;

    // 1. Fetch Epic's live storefront catalog to locate the exact OfferId & verify price
    let mut cat_resp = client
        .get(STOREFRONT_CATALOG_URL)
        .bearer_auth(&session.access_token)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch Epic storefront: {e}"))?;

    if matches!(cat_resp.status().as_u16(), 401 | 403) {
        invalidate_epic_session_cache();
        session = get_valid_epic_session().await?;
        cat_resp = client
            .get(STOREFRONT_CATALOG_URL)
            .bearer_auth(&session.access_token)
            .send()
            .await
            .map_err(|e| format!("Failed to fetch Epic storefront on retry: {e}"))?;
    }

    if !cat_resp.status().is_success() {
        return Err(format!("Epic Storefront HTTP {}", cat_resp.status()));
    }

    let cat_val: Value = cat_resp.json().await.map_err(|e| e.to_string())?;
    let target_lc = cosmetic_id.to_lowercase();
    let mut matched_offer: Option<(String, i64)> = None;

    if let Some(storefronts) = cat_val.get("storefronts").and_then(|v| v.as_array()) {
        for sf in storefronts {
            let Some(entries) = sf.get("catalogEntries").and_then(|v| v.as_array()) else {
                continue;
            };
            for entry in entries {
                let Some(offer_id) = entry.get("offerId").and_then(|v| v.as_str()) else {
                    continue;
                };
                let price_info = entry
                    .get("prices")
                    .and_then(|v| v.as_array())
                    .and_then(|a| a.first());
                let cur_type = price_info
                    .and_then(|p| p.get("currencyType"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let fin_price = price_info
                    .and_then(|p| p.get("finalPrice"))
                    .and_then(|v| v.as_i64())
                    .unwrap_or(-1);

                if cur_type != "MtxCurrency" || fin_price != expected_price {
                    continue;
                }

                let grants = entry.get("itemGrants").and_then(|v| v.as_array());
                if let Some(garr) = grants {
                    let has_target = garr.iter().any(|g| {
                        g.get("templateId")
                            .and_then(|v| v.as_str())
                            .map(|t| strip_template_prefix(t).to_lowercase() == target_lc)
                            .unwrap_or(false)
                    });
                    if has_target {
                        matched_offer = Some((offer_id.to_string(), fin_price));
                        // Prefer single-item offer over bundle if prices happen to match
                        if garr.len() == 1 {
                            break;
                        }
                    }
                }
            }
        }
    }

    let Some((offer_id, verified_price)) = matched_offer else {
        return Err(
            "Предмет не найден как отдельный оффер за эту цену (возможно, он продаётся только внутри комплекта)."
                .to_string(),
        );
    };

    // 2. Execute PurchaseCatalogEntry on `common_core`
    let buy_url = format!(
        "{MCP_BASE_URL}/{}/client/PurchaseCatalogEntry?profileId=common_core&rvn=-1",
        session.account_id
    );
    let buy_resp = client
        .post(&buy_url)
        .bearer_auth(&session.access_token)
        .json(&json!({
            "offerId": offer_id,
            "purchaseQuantity": 1,
            "currency": "MtxCurrency",
            "currencySubType": "",
            "expectedTotalPrice": verified_price,
            "gameContext": "Frontend.ItemShopScreen"
        }))
        .send()
        .await
        .map_err(|e| format!("Ошибка покупки: {e}"))?;

    if !buy_resp.status().is_success() {
        let err_txt = buy_resp.text().await.unwrap_or_default();
        return Err(format!("Покупка отклонена Epic: {err_txt}"));
    }

    // 3. Update local user_state atomically under process lock
    let cosmetic_owned = cosmetic_id.to_string();
    let updated_state = storage::update_user_state(move |state| {
        if !state
            .locker_ids
            .iter()
            .any(|x| x.eq_ignore_ascii_case(&cosmetic_owned))
        {
            state.locker_ids.push(cosmetic_owned);
        }
        let synced_len = state.locker_ids.len();
        if let Some(ref mut acc) = state.epic_account {
            acc.vbucks_balance = (acc.vbucks_balance - verified_price).max(0);
            acc.synced_count = synced_len;
        }
    })?;
    let new_balance = updated_state
        .epic_account
        .map(|a| a.vbucks_balance)
        .unwrap_or(0);

    Ok(new_balance)
}

fn percent_encode_component(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for &b in raw.as_bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

fn humanize_event_type(raw: &str) -> String {
    let stripped = raw
        .trim_start_matches("EventFlag.")
        .trim_start_matches("CalendarEvent_")
        .trim_start_matches("Event_")
        .replace('_', " ");
    let mut out = String::with_capacity(stripped.len() + 8);
    let mut prev_lower = false;
    for ch in stripped.chars() {
        if ch.is_ascii_uppercase() && prev_lower {
            out.push(' ');
        }
        out.push(ch);
        prev_lower = ch.is_ascii_lowercase();
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Fetches public Habanero Ranked tracks & StatsProxy v2 BR telemetry for a friend or any Epic Games nickname.
pub async fn lookup_player_profile(
    account_id: Option<String>,
    display_name: Option<String>,
) -> Result<FriendComparisonProfile, String> {
    let mut session = get_valid_epic_session().await?;
    let client = build_http_client()?;

    let (target_id, mut resolved_name) = if let Some(aid) = account_id.filter(|s| !s.trim().is_empty()) {
        let trimmed_id = aid.trim().to_string();
        let initial_name = display_name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "Epic Player".to_string());
        (trimmed_id, initial_name)
    } else if let Some(name) = display_name.filter(|s| !s.trim().is_empty()) {
        let encoded = percent_encode_component(name.trim());
        let lookup_url = format!("{ACCOUNT_PUB_URL}/displayName/{encoded}");
        let mut resp = client
            .get(&lookup_url)
            .bearer_auth(&session.access_token)
            .send()
            .await
            .map_err(|e| format!("Epic player lookup failed: {e}"))?;
        if matches!(resp.status().as_u16(), 401 | 403) {
            invalidate_epic_session_cache();
            session = get_valid_epic_session().await?;
            resp = client
                .get(&lookup_url)
                .bearer_auth(&session.access_token)
                .send()
                .await
                .map_err(|e| format!("Epic player lookup retry failed: {e}"))?;
        }
        if resp.status().as_u16() == 404 {
            return Err("Epic Games player with that nickname was not found.".to_string());
        }
        if !resp.status().is_success() {
            return Err(format!("Epic lookup HTTP {}", resp.status()));
        }
        let val: Value = resp.json().await.map_err(|e| e.to_string())?;
        let aid = val
            .get("id")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "Epic Games player with that nickname was not found.".to_string())?
            .to_string();
        let dname = val
            .get("displayName")
            .and_then(|v| v.as_str())
            .unwrap_or(name.trim())
            .to_string();
        (aid, dname)
    } else {
        return Err("Provide a player nickname or accountId.".to_string());
    };
    let token = &session.access_token;

    if resolved_name == "Epic Player" {
        let lookup_url = format!("{ACCOUNT_PUB_URL}?accountId={target_id}");
        if let Ok(lresp) = client.get(&lookup_url).bearer_auth(token).send().await {
            if lresp.status().is_success() {
                if let Ok(accs) = lresp.json::<Vec<Value>>().await {
                    if let Some(dname) = accs.first().and_then(|a| a.get("displayName")).and_then(|v| v.as_str()) {
                        resolved_name = dname.to_string();
                    }
                }
            }
        }
    }

    let hab_url = format!("{HABANERO_BASE}/{target_id}");
    let stats_url = format!("{STATS_BASE}/{target_id}");
    let (hab_res, stats_res) = futures::future::join(
        client.get(&hab_url).bearer_auth(token).send(),
        client.get(&stats_url).bearer_auth(token).send(),
    )
    .await;

    let mut ranked_tracks = Vec::new();
    if let Ok(resp) = hab_res {
        if resp.status().is_success() {
            if let Ok(arr) = resp.json::<Vec<Value>>().await {
                ranked_tracks = parse_habanero_tracks(arr);
            }
        }
    }

    let mut br_stats = Vec::new();
    if let Ok(resp) = stats_res {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<Value>().await {
                br_stats = parse_statsproxy_v2(&val);
            }
        }
    }

    let stats_private = br_stats.is_empty();
    Ok(FriendComparisonProfile {
        account_id: target_id,
        display_name: resolved_name,
        stats_private,
        ranked_tracks,
        br_stats,
    })
}

const CALENDAR_TIMELINE_URL: &str =
    "https://fngw-mcp-gc-livefn.ol.epicgames.com/fortnite/api/calendar/v1/timeline";
const CALENDAR_TTL_SECS: i64 = 600;

/// Fetches live Fortnite season boundaries, store timers & active event flags from Epic's Calendar Timeline.
pub async fn fetch_fortnite_calendar(force: bool) -> Result<FortniteCalendarPayload, String> {
    let cache_path = storage::cache_dir()?.join("calendar_timeline.json");
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<FortniteCalendarPayload>(&cache_path)
        .ok()
        .flatten();

    if !force {
        if let Some(ref cached) = stale_cached {
            if now - cached.fetched_at < CALENDAR_TTL_SECS && cached.season_number > 0 {
                return Ok(cached.clone());
            }
        }
    }

    let token = match get_valid_epic_session().await {
        Ok(s) => s.access_token,
        Err(_) => match get_app_client_token().await {
            Ok(t) => t,
            Err(err) => {
                if let Some(stale) = stale_cached {
                    return Ok(stale);
                }
                return Err(err);
            }
        },
    };

    let client = build_http_client()?;
    let mut resp = match client
        .get(CALENDAR_TIMELINE_URL)
        .bearer_auth(&token)
        .send()
        .await
    {
        Ok(r) => r,
        Err(e) => {
            if let Some(stale) = stale_cached {
                return Ok(stale);
            }
            return Err(format!("Epic Calendar request failed: {e}"));
        }
    };

    if matches!(resp.status().as_u16(), 401 | 403) {
        invalidate_epic_session_cache();
        invalidate_app_client_token_cache();
        if let Ok(fresh_tok) = get_app_client_token().await {
            if let Ok(retry_resp) = client
                .get(CALENDAR_TIMELINE_URL)
                .bearer_auth(&fresh_tok)
                .send()
                .await
            {
                resp = retry_resp;
            }
        }
    }

    if !resp.status().is_success() {
        if let Some(stale) = stale_cached {
            return Ok(stale);
        }
        return Err(format!("Epic Calendar HTTP {}", resp.status()));
    }

    let val: Value = resp.json().await.map_err(|e| e.to_string())?;
    let states = val
        .get("channels")
        .and_then(|c| c.get("client-events"))
        .and_then(|ce| ce.get("states"))
        .and_then(|s| s.as_array())
        .ok_or_else(|| "В ответе Epic Calendar отсутствуют client-events.".to_string())?;

    let state_wrap = states
        .iter()
        .find(|s| {
            s.get("state")
                .and_then(|st| st.get("seasonNumber"))
                .and_then(|v| v.as_i64())
                .unwrap_or(0)
                > 0
        })
        .or_else(|| states.first())
        .ok_or_else(|| "Пустой список состояний календаря Epic.".to_string())?;

    let st_inner = state_wrap.get("state").unwrap_or(&Value::Null);
    let season_number = st_inner
        .get("seasonNumber")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let season_begin = st_inner
        .get("seasonBegin")
        .and_then(|v| v.as_str())
        .filter(|s| !s.starts_with("0001"))
        .map(|s| s.to_string());
    let season_end = st_inner
        .get("seasonDisplayedEnd")
        .and_then(|v| v.as_str())
        .filter(|s| !s.starts_with("0001") && !s.starts_with("9999"))
        .or_else(|| {
            st_inner
                .get("seasonEnd")
                .and_then(|v| v.as_str())
                .filter(|s| !s.starts_with("0001") && !s.starts_with("9999"))
        })
        .map(|s| s.to_string());
    let daily_store_end = st_inner
        .get("dailyStoreEnd")
        .and_then(|v| v.as_str())
        .filter(|s| !s.starts_with("0001"))
        .map(|s| s.to_string());
    let stw_weekly_store_end = st_inner
        .get("stwWeeklyStoreEnd")
        .and_then(|v| v.as_str())
        .filter(|s| !s.starts_with("0001"))
        .map(|s| s.to_string());

    let mut seen_events: HashSet<String> = HashSet::new();
    let mut active_events: Vec<CalendarEventEntry> = Vec::new();
    let now_dt = Utc::now();

    let arrays = [
        state_wrap.get("activeEvents").and_then(|v| v.as_array()),
        st_inner.get("activeEvents").and_then(|v| v.as_array()),
    ];

    for arr_opt in arrays {
        let Some(arr) = arr_opt else { continue };
        for ev in arr {
            let etype = ev
                .get("eventType")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if etype.is_empty() || seen_events.contains(&etype) {
                continue;
            }
            let since = ev
                .get("activeSince")
                .or_else(|| ev.get("eventStart"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let until = ev
                .get("activeUntil")
                .or_else(|| ev.get("eventEnd"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            if let Some(ref u) = until {
                if u.starts_with("2099") || u.starts_with("9999") {
                    continue;
                }
                if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(u) {
                    if dt.timestamp() <= now_dt.timestamp() {
                        continue;
                    }
                }
            }

            let label = humanize_event_type(&etype);
            if label.len() < 3 {
                continue;
            }
            seen_events.insert(etype.clone());
            active_events.push(CalendarEventEntry {
                event_type: etype,
                label,
                active_since: since,
                active_until: until,
            });
        }
    }

    active_events.sort_by(|a, b| a.active_until.cmp(&b.active_until));
    active_events.truncate(12);

    let payload = FortniteCalendarPayload {
        fetched_at: now,
        season_number,
        season_begin,
        season_end,
        daily_store_end,
        stw_weekly_store_end,
        active_events,
    };

    let _ = storage::write_json_atomic(&cache_path, &payload);
    Ok(payload)
}

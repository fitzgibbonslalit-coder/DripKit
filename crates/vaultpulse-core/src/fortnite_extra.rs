use crate::fortnite_api::send_fortnite_api_get;
use crate::models::{BrNewsEntry, CarCosmeticItem, IslandNewsPayload, JamTrackItem, MapPoiItem};
use crate::storage;
use chrono::Utc;
use serde::Deserialize;
use std::collections::HashSet;

const EXTRA_TTL_SECS: i64 = 6 * 3600;
const NEWS_TTL_SECS: i64 = 30 * 60;

fn sanitize_lang(lang: &str) -> &'static str {
    if lang.eq_ignore_ascii_case("ru") {
        "ru"
    } else {
        "en"
    }
}

#[derive(Deserialize)]
struct Envelope<T> {
    data: Option<T>,
}

#[derive(Deserialize)]
struct RawTrack {
    id: Option<String>,
    #[serde(rename = "devName")]
    dev_name: Option<String>,
    title: Option<String>,
    artist: Option<String>,
    #[serde(rename = "releaseYear")]
    release_year: Option<i64>,
    duration: Option<i64>,
    #[serde(rename = "albumArt")]
    album_art: Option<String>,
}

pub async fn fetch_jam_tracks(
    language: &str,
    owned_ids: &[String],
) -> Result<Vec<JamTrackItem>, String> {
    let lang = sanitize_lang(language);
    let cache_path = storage::cache_dir()?.join(format!("tracks_{lang}.json"));
    let owned_lower: HashSet<String> = owned_ids.iter().map(|s| s.to_lowercase()).collect();
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<(i64, Vec<JamTrackItem>)>(&cache_path)
        .ok()
        .flatten();

    let mut tracks: Vec<JamTrackItem> = match stale_cached {
        Some((ts, ref cached)) if !cached.is_empty() && now - ts < EXTRA_TTL_SECS => cached.clone(),
        _ => {
            let url = format!("https://fortnite-api.com/v2/cosmetics/tracks?language={lang}");
            match send_fortnite_api_get(&url).await {
                Ok(resp) => match resp.json::<Envelope<Vec<RawTrack>>>().await {
                    Ok(env) => {
                        let mut parsed = Vec::new();
                        for rt in env.data.unwrap_or_default() {
                            let id = rt.id.or(rt.dev_name).unwrap_or_default();
                            if id.is_empty() {
                                continue;
                            }
                            parsed.push(JamTrackItem {
                                id,
                                title: rt.title.unwrap_or_else(|| "Unknown Track".into()),
                                artist: rt.artist.unwrap_or_else(|| "Fortnite Festival".into()),
                                release_year: rt.release_year,
                                duration_sec: rt.duration.unwrap_or(0),
                                album_art: rt.album_art,
                                is_owned: false,
                            });
                        }
                        if !parsed.is_empty() {
                            let _ = storage::write_json_atomic(&cache_path, &(now, &parsed));
                        } else if let Some((_, stale)) = stale_cached {
                            parsed = stale;
                        }
                        parsed
                    }
                    Err(e) => {
                        if let Some((_, stale)) = stale_cached {
                            stale
                        } else {
                            return Err(format!("Failed to parse Jam Tracks JSON: {e}"));
                        }
                    }
                },
                Err(err) => {
                    if let Some((_, stale)) = stale_cached {
                        stale
                    } else {
                        return Err(err);
                    }
                }
            }
        }
    };

    for tr in &mut tracks {
        tr.is_owned = owned_lower.contains(&tr.id.to_lowercase());
    }
    tracks.sort_by(|a, b| b.is_owned.cmp(&a.is_owned).then_with(|| a.title.cmp(&b.title)));
    Ok(tracks)
}

#[derive(Deserialize)]
struct RawCarType {
    #[serde(rename = "displayValue")]
    display_value: Option<String>,
    value: Option<String>,
}

#[derive(Deserialize)]
struct RawCarImages {
    small: Option<String>,
    large: Option<String>,
}

#[derive(Deserialize)]
struct RawCar {
    id: Option<String>,
    #[serde(rename = "vehicleId")]
    vehicle_id: Option<String>,
    name: Option<String>,
    #[serde(rename = "type")]
    car_type: Option<RawCarType>,
    rarity: Option<RawCarType>,
    images: Option<RawCarImages>,
}

pub async fn fetch_car_cosmetics(
    language: &str,
    owned_ids: &[String],
) -> Result<Vec<CarCosmeticItem>, String> {
    let lang = sanitize_lang(language);
    let cache_path = storage::cache_dir()?.join(format!("cars_{lang}.json"));
    let owned_lower: HashSet<String> = owned_ids.iter().map(|s| s.to_lowercase()).collect();
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<(i64, Vec<CarCosmeticItem>)>(&cache_path)
        .ok()
        .flatten();

    let mut cars: Vec<CarCosmeticItem> = match stale_cached {
        Some((ts, ref cached)) if !cached.is_empty() && now - ts < EXTRA_TTL_SECS => cached.clone(),
        _ => {
            let url = format!("https://fortnite-api.com/v2/cosmetics/cars?language={lang}");
            match send_fortnite_api_get(&url).await {
                Ok(resp) => match resp.json::<Envelope<Vec<RawCar>>>().await {
                    Ok(env) => {
                        let mut parsed = Vec::new();
                        for rc in env.data.unwrap_or_default() {
                            let id = rc.id.or(rc.vehicle_id).unwrap_or_default();
                            if id.is_empty() {
                                continue;
                            }
                            let name = rc.name.unwrap_or_default();
                            if name.is_empty() || name == "null" {
                                continue;
                            }
                            let vtype = rc
                                .car_type
                                .and_then(|t| t.display_value.or(t.value))
                                .unwrap_or_else(|| "Vehicle".into());
                            let rdisp = rc
                                .rarity
                                .and_then(|r| r.display_value.or(r.value))
                                .unwrap_or_else(|| "Rare".into());
                            let icon = rc.images.and_then(|i| i.small.or(i.large));

                            parsed.push(CarCosmeticItem {
                                id,
                                name,
                                vehicle_type: vtype,
                                rarity_display: rdisp,
                                icon,
                                is_owned: false,
                            });
                        }
                        if !parsed.is_empty() {
                            let _ = storage::write_json_atomic(&cache_path, &(now, &parsed));
                        } else if let Some((_, stale)) = stale_cached {
                            parsed = stale;
                        }
                        parsed
                    }
                    Err(e) => {
                        if let Some((_, stale)) = stale_cached {
                            stale
                        } else {
                            return Err(format!("Failed to parse Car Cosmetics JSON: {e}"));
                        }
                    }
                },
                Err(err) => {
                    if let Some((_, stale)) = stale_cached {
                        stale
                    } else {
                        return Err(err);
                    }
                }
            }
        }
    };

    for car in &mut cars {
        car.is_owned = owned_lower.contains(&car.id.to_lowercase());
    }
    cars.sort_by(|a, b| b.is_owned.cmp(&a.is_owned).then_with(|| a.name.cmp(&b.name)));
    Ok(cars)
}

#[derive(Deserialize)]
struct RawMapImages {
    blank: Option<String>,
    pois: Option<String>,
}

#[derive(Deserialize)]
struct RawMapLoc {
    x: Option<f64>,
    y: Option<f64>,
}

#[derive(Deserialize)]
struct RawMapPoi {
    id: Option<String>,
    name: Option<String>,
    location: Option<RawMapLoc>,
}

#[derive(Deserialize)]
struct RawMapData {
    images: Option<RawMapImages>,
    pois: Option<Vec<RawMapPoi>>,
}

#[derive(Deserialize)]
struct RawMotd {
    id: Option<String>,
    title: Option<String>,
    #[serde(rename = "tabTitle")]
    tab_title: Option<String>,
    body: Option<String>,
    image: Option<String>,
}

#[derive(Deserialize)]
struct RawNewsData {
    motds: Option<Vec<RawMotd>>,
}

pub async fn fetch_island_and_news(
    language: &str,
    force: bool,
) -> Result<IslandNewsPayload, String> {
    let lang = sanitize_lang(language);
    let cache_path = storage::cache_dir()?.join(format!("island_news_{lang}.json"));
    let now = Utc::now().timestamp();

    let stale_cached = storage::read_json::<IslandNewsPayload>(&cache_path)
        .ok()
        .flatten();

    if !force {
        if let Some(ref cached) = stale_cached {
            let has_data = cached.map_image_pois.is_some()
                || cached.map_image_blank.is_some()
                || !cached.pois.is_empty()
                || !cached.news.is_empty();
            if has_data && now - cached.fetched_at < NEWS_TTL_SECS {
                return Ok(cached.clone());
            }
        }
    }

    let map_url = format!("https://fortnite-api.com/v1/map?language={lang}");
    let news_url = format!("https://fortnite-api.com/v2/news/br?language={lang}");

    let (map_res, news_res) = futures::future::join(
        send_fortnite_api_get(&map_url),
        send_fortnite_api_get(&news_url),
    )
    .await;

    if map_res.is_err() && news_res.is_err() {
        if let Some(stale) = stale_cached {
            return Ok(stale);
        }
        return Err(map_res.err().unwrap_or_else(|| "Failed to load island map and news".to_string()));
    }

    let mut map_image_pois = None;
    let mut map_image_blank = None;
    let mut pois = Vec::new();

    if let Ok(resp) = map_res {
        if let Ok(env) = resp.json::<Envelope<RawMapData>>().await {
            if let Some(d) = env.data {
                if let Some(imgs) = d.images {
                    map_image_pois = imgs.pois;
                    map_image_blank = imgs.blank;
                }
                for p in d.pois.unwrap_or_default() {
                    let name = p.name.unwrap_or_default().trim().to_string();
                    if name.is_empty() || name.starts_with("Athena.") {
                        continue;
                    }
                    let (x, y) = p
                        .location
                        .map(|l| (l.x.unwrap_or(0.0), l.y.unwrap_or(0.0)))
                        .unwrap_or((0.0, 0.0));
                    pois.push(MapPoiItem {
                        id: p.id.unwrap_or_else(|| name.clone()),
                        name,
                        x,
                        y,
                    });
                }
            }
        }
    } else if let Some(ref stale) = stale_cached {
        map_image_pois = stale.map_image_pois.clone();
        map_image_blank = stale.map_image_blank.clone();
        pois = stale.pois.clone();
    }

    pois.sort_by(|a, b| a.name.cmp(&b.name));
    pois.dedup_by(|a, b| a.name == b.name);

    let mut news = Vec::new();
    if let Ok(resp) = news_res {
        if let Ok(env) = resp.json::<Envelope<RawNewsData>>().await {
            if let Some(d) = env.data {
                for m in d.motds.unwrap_or_default() {
                    let title = m.title.unwrap_or_default();
                    if title.is_empty() {
                        continue;
                    }
                    news.push(BrNewsEntry {
                        id: m.id.unwrap_or_else(|| title.clone()),
                        title,
                        tab_title: m.tab_title,
                        body: m.body.unwrap_or_default(),
                        image: m.image,
                    });
                }
            }
        }
    } else if let Some(ref stale) = stale_cached {
        news = stale.news.clone();
    }

    let payload = IslandNewsPayload {
        fetched_at: now,
        map_image_pois,
        map_image_blank,
        pois,
        news,
    };

    if payload.map_image_pois.is_some()
        || payload.map_image_blank.is_some()
        || !payload.pois.is_empty()
        || !payload.news.is_empty()
    {
        let _ = storage::write_json_atomic(&cache_path, &payload);
    }
    Ok(payload)
}

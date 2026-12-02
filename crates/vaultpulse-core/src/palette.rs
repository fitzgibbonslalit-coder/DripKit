use crate::models::{PaletteMap, PalettePrecomputeReport, PaletteRequestItem, PaletteSwatch};
use crate::storage;
use futures::stream::{self, StreamExt};

pub fn rgb_to_lab(r: u8, g: u8, b: u8) -> (f32, f32, f32) {
    let to_linear = |v: u8| -> f32 {
        let s = v as f32 / 255.0;
        if s <= 0.04045 {
            s / 12.92
        } else {
            ((s + 0.055) / 1.055).powf(2.4)
        }
    };
    let rl = to_linear(r);
    let gl = to_linear(g);
    let bl = to_linear(b);

    let x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
    let y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750;
    let z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

    let f = |t: f32| -> f32 {
        if t > 0.008856 {
            t.cbrt()
        } else {
            7.787 * t + 16.0 / 116.0
        }
    };
    let fx = f(x);
    let fy = f(y);
    let fz = f(z);

    let l = (116.0 * fy - 16.0).max(0.0);
    let a = 500.0 * (fx - fy);
    let b_lab = 200.0 * (fy - fz);
    (l, a, b_lab)
}

fn color_saturation(r: u8, g: u8, b: u8) -> f32 {
    let rf = r as f32 / 255.0;
    let gf = g as f32 / 255.0;
    let bf = b as f32 / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    if max <= 0.001 {
        0.0
    } else {
        (max - min) / max
    }
}

pub fn extract_palette_from_bytes(bytes: &[u8]) -> Result<Vec<PaletteSwatch>, String> {
    let img = image::load_from_memory(bytes)
        .map_err(|e| format!("Failed to decode image: {e}"))?
        .thumbnail(48, 48)
        .to_rgba8();

    let (w, h) = img.dimensions();
    let mut samples: Vec<([f32; 3], f32)> = Vec::with_capacity((w * h) as usize);

    for (x, y, px) in img.enumerate_pixels() {
        let [r, g, b, a] = px.0;
        if a < 180 || x == 0 || y == 0 || x + 1 == w || y + 1 == h {
            continue;
        }
        let sat = color_saturation(r, g, b);
        let lum = 0.2126 * (r as f32) + 0.7152 * (g as f32) + 0.0722 * (b as f32);
        let weight = if sat > 0.28 {
            1.0 + sat * 2.2
        } else if lum > 215.0 || lum < 32.0 {
            0.85
        } else {
            0.38
        };
        samples.push(([r as f32, g as f32, b as f32], weight));
    }

    if samples.is_empty() {
        return Ok(Vec::new());
    }

    let k = 4usize.min(samples.len());
    let mut centroids: Vec<[f32; 3]> = Vec::with_capacity(k);
    let first_idx = samples
        .iter()
        .enumerate()
        .max_by(|a, b| a.1 .1.total_cmp(&b.1 .1))
        .map(|(i, _)| i)
        .unwrap_or(0);
    centroids.push(samples[first_idx].0);

    while centroids.len() < k {
        let mut best_idx = 0;
        let mut best_score = -1.0f32;
        for (idx, (rgb, w)) in samples.iter().enumerate() {
            let min_dist = centroids
                .iter()
                .map(|c| {
                    let dr = rgb[0] - c[0];
                    let dg = rgb[1] - c[1];
                    let db = rgb[2] - c[2];
                    dr * dr + dg * dg + db * db
                })
                .fold(f32::MAX, f32::min);
            let score = min_dist * (*w);
            if score > best_score {
                best_score = score;
                best_idx = idx;
            }
        }
        centroids.push(samples[best_idx].0);
    }

    let mut sums = vec![[0.0f32; 3]; k];
    let mut weights = vec![0.0f32; k];

    for _ in 0..10 {
        for s in &mut sums {
            *s = [0.0, 0.0, 0.0];
        }
        for w in &mut weights {
            *w = 0.0;
        }
        for (rgb, wt) in &samples {
            let mut best_c = 0;
            let mut best_d = f32::MAX;
            for (ci, c) in centroids.iter().enumerate() {
                let dr = rgb[0] - c[0];
                let dg = rgb[1] - c[1];
                let db = rgb[2] - c[2];
                let d = dr * dr + dg * dg + db * db;
                if d < best_d {
                    best_d = d;
                    best_c = ci;
                }
            }
            sums[best_c][0] += rgb[0] * wt;
            sums[best_c][1] += rgb[1] * wt;
            sums[best_c][2] += rgb[2] * wt;
            weights[best_c] += wt;
        }
        for ci in 0..k {
            if weights[ci] > 0.001 {
                centroids[ci] = [
                    sums[ci][0] / weights[ci],
                    sums[ci][1] / weights[ci],
                    sums[ci][2] / weights[ci],
                ];
            }
        }
    }

    let total_w: f32 = weights.iter().sum::<f32>().max(0.001);
    let mut swatches: Vec<PaletteSwatch> = (0..k)
        .filter(|&ci| weights[ci] > 0.001)
        .map(|ci| {
            let r = centroids[ci][0].round().clamp(0.0, 255.0) as u8;
            let g = centroids[ci][1].round().clamp(0.0, 255.0) as u8;
            let b = centroids[ci][2].round().clamp(0.0, 255.0) as u8;
            let (l, a, b_lab) = rgb_to_lab(r, g, b);
            PaletteSwatch {
                hex: format!("#{r:02X}{g:02X}{b:02X}"),
                r,
                g,
                b,
                weight: weights[ci] / total_w,
                l,
                a,
                b_lab,
            }
        })
        .collect();

    swatches.sort_by(|a, b| b.weight.total_cmp(&a.weight));
    Ok(swatches)
}

pub async fn extract_palettes_batch(requests: Vec<PaletteRequestItem>) -> Result<PaletteMap, String> {
    let mut cached = storage::load_palettes().unwrap_or_default();

    let missing: Vec<PaletteRequestItem> = requests
        .iter()
        .filter(|req| !req.url.is_empty() && !cached.contains_key(&req.id))
        .cloned()
        .collect();

    if !missing.is_empty() {
        let fetched: Vec<(String, Vec<PaletteSwatch>)> = stream::iter(missing)
            .map(|req| async move {
                // Reuse disk icon cache so icons are downloaded at most once!
                let path = crate::fortnite_api::fetch_icon_cached(&req.id, &req.url)
                    .await
                    .ok()?;
                let swatches = tokio::task::spawn_blocking(move || {
                    let bytes = std::fs::read(&path).ok()?;
                    extract_palette_from_bytes(&bytes).ok()
                })
                .await
                .ok()??;
                if swatches.is_empty() {
                    None
                } else {
                    Some((req.id, swatches))
                }
            })
            .buffer_unordered(6)
            .filter_map(|x| async move { x })
            .collect()
            .await;

        if !fetched.is_empty() {
            for (id, swatches) in fetched {
                cached.insert(id, swatches);
            }
            let _ = storage::save_palettes(&cached);
        }
    }

    let mut response = PaletteMap::new();
    for req in &requests {
        if let Some(p) = cached.get(&req.id) {
            response.insert(req.id.clone(), p.clone());
        }
    }
    Ok(response)
}

pub async fn precompute_locker_palettes(
    language: &str,
    owned_ids: &[String],
) -> Result<PalettePrecomputeReport, String> {
    let items = crate::fortnite_api::fetch_cosmetics_by_ids(language, owned_ids).await?;
    let mut cached = storage::load_palettes().unwrap_or_default();

    let candidates: Vec<(String, String)> = items
        .into_iter()
        .filter(|c| {
            matches!(
                c.item_type.as_str(),
                "outfit" | "backpack" | "pickaxe" | "glider" | "shoe" | "contrail" | "wrap"
            )
        })
        .filter_map(|c| {
            let url = c
                .small_icon
                .or(c.icon)
                .or(c.featured)
                .unwrap_or_default();
            if url.is_empty() {
                None
            } else {
                Some((c.id, url))
            }
        })
        .collect();

    let total_candidates = candidates.len();
    let mut already_cached = 0usize;
    let mut missing: Vec<(String, String)> = Vec::new();

    for (id, url) in candidates {
        if cached.contains_key(&id) {
            already_cached += 1;
        } else {
            missing.push((id, url));
        }
    }

    let mut newly_computed = 0usize;
    for chunk in missing.chunks(40) {
        let batch_reqs = chunk.to_vec();
        let fetched: Vec<(String, Vec<PaletteSwatch>)> = stream::iter(batch_reqs)
            .map(|(id, url)| async move {
                let path = crate::fortnite_api::fetch_icon_cached(&id, &url)
                    .await
                    .ok()?;
                let swatches = tokio::task::spawn_blocking(move || {
                    let bytes = std::fs::read(&path).ok()?;
                    extract_palette_from_bytes(&bytes).ok()
                })
                .await
                .ok()??;
                if swatches.is_empty() {
                    None
                } else {
                    Some((id, swatches))
                }
            })
            .buffer_unordered(8)
            .filter_map(|x| async move { x })
            .collect()
            .await;

        if !fetched.is_empty() {
            newly_computed += fetched.len();
            for (id, sw) in fetched {
                cached.insert(id, sw);
            }
            let _ = storage::save_palettes(&cached);
        }
    }

    Ok(PalettePrecomputeReport {
        total_candidates,
        already_cached,
        newly_computed,
        total_cached_now: cached.len(),
    })
}

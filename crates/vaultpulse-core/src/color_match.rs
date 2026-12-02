use crate::models::{
    ComboMatchDto, CosmeticItem, PaletteMap, PaletteSwatch, ShopItem, ShopLockerMatchDto,
};
use std::collections::HashSet;

const COMBO_ACCESSORY_TYPES: &[&str] = &[
    "backpack", "pickaxe", "wrap", "glider", "shoe", "contrail",
];

fn delta_e(a: &PaletteSwatch, b: &PaletteSwatch) -> f32 {
    let dl = a.l - b.l;
    let da = a.a - b.a;
    let db = a.b_lab - b.b_lab;
    (dl * dl + da * da + db * db).sqrt()
}

fn chroma(s: &PaletteSwatch) -> f32 {
    (s.a * s.a + s.b_lab * s.b_lab).sqrt()
}

#[derive(Debug, Clone)]
pub struct NativeShopMatch {
    pub shop_item: ShopItem,
    pub matched_outfit_name: String,
    pub score: u8,
}

pub fn match_detail_rust(
    outfit: &CosmeticItem,
    candidate: &CosmeticItem,
    palettes: &PaletteMap,
    focus_hex: Option<&str>,
) -> Option<ComboMatchDto> {
    if outfit.id == candidate.id {
        return None;
    }

    let same_set = match (&outfit.set_name, &candidate.set_name) {
        (Some(a), Some(b)) if !a.is_empty() => a.eq_ignore_ascii_case(b),
        _ => false,
    };

    let (Some(pa), Some(pb)) = (palettes.get(&outfit.id), palettes.get(&candidate.id)) else {
        return if same_set {
            Some(ComboMatchDto {
                score: 96,
                same_set: true,
                reason: "same_set".to_string(),
                shared_swatches: Vec::new(),
            })
        } else {
            None
        };
    };
    if pa.is_empty() || pb.is_empty() {
        return if same_set {
            Some(ComboMatchDto {
                score: 96,
                same_set: true,
                reason: "same_set".to_string(),
                shared_swatches: Vec::new(),
            })
        } else {
            None
        };
    }

    let focus_swatch = focus_hex.and_then(|fh| pa.iter().find(|s| s.hex.eq_ignore_ascii_case(fh)));

    let mut weighted_ba = 0.0f32;
    let mut total_wb = 0.0f32;
    let mut has_strong_accent = false;
    let mut pairs: Vec<(f32, String, String)> = Vec::with_capacity(pb.len());

    for sb in pb {
        let mut best_d = f32::MAX;
        let mut best_sa = &pa[0];
        for sa in pa {
            let d = delta_e(sa, sb);
            if d < best_d {
                best_d = d;
                best_sa = sa;
            }
        }
        let vivid = chroma(sb) > 22.0 && chroma(best_sa) > 22.0;
        if vivid && best_d < 22.0 {
            has_strong_accent = true;
        }
        let w = sb.weight * if vivid { 1.35 } else { 1.0 };
        let sim = (-(best_d / 38.0).powf(1.45)).exp();
        weighted_ba += sim * w;
        total_wb += w;
        pairs.push((best_d, best_sa.hex.clone(), sb.hex.clone()));
    }

    let mut weighted_ab = 0.0f32;
    let mut total_wa = 0.0f32;
    for sa in pa {
        let mut best_d = f32::MAX;
        for sb in pb {
            let d = delta_e(sa, sb);
            if d < best_d {
                best_d = d;
            }
        }
        let focus_mult = if focus_swatch.map(|fs| fs.hex == sa.hex).unwrap_or(false) {
            3.0
        } else {
            1.0
        };
        let w = sa.weight * focus_mult * if chroma(sa) > 24.0 { 1.25 } else { 1.0 };
        let sim = (-(best_d / 42.0).powf(1.4)).exp();
        weighted_ab += sim * w;
        total_wa += w;
    }

    let s_ba = if total_wb > 0.0 { weighted_ba / total_wb } else { 0.0 };
    let s_ab = if total_wa > 0.0 { weighted_ab / total_wa } else { 0.0 };
    let mut raw = if let Some(fs) = focus_swatch {
        let min_focus_d = pb
            .iter()
            .map(|sb| delta_e(fs, sb))
            .fold(f32::MAX, f32::min);
        let focus_sim = (-(min_focus_d / 32.0).powf(1.35)).exp();
        s_ba * 0.40 + s_ab * 0.25 + focus_sim * 0.35
    } else {
        s_ba * 0.62 + s_ab * 0.38
    };

    if has_strong_accent {
        raw += 0.06;
    }
    if same_set {
        raw = (raw + 0.14).max(0.92);
    }

    pairs.sort_by(|a, b| a.0.total_cmp(&b.0));
    let shared_swatches: Vec<(String, String)> = pairs
        .into_iter()
        .take(3)
        .map(|(_, ha, hb)| (ha, hb))
        .collect();

    let reason = if same_set {
        "same_set"
    } else if has_strong_accent || focus_swatch.is_some() {
        "accent_match"
    } else {
        "palette_harmony"
    }
    .to_string();

    Some(ComboMatchDto {
        score: (raw * 100.0).round().clamp(12.0, 99.0) as u8,
        same_set,
        reason,
        shared_swatches,
    })
}

pub fn match_score_rust(
    outfit: &CosmeticItem,
    candidate: &CosmeticItem,
    palettes: &PaletteMap,
) -> Option<u8> {
    match_detail_rust(outfit, candidate, palettes, None).map(|m| m.score)
}

pub fn top_shop_matches_for_locker(
    shop_items: &[ShopItem],
    locker_outfits: &[CosmeticItem],
    owned_ids: &HashSet<String>,
    palettes: &PaletteMap,
) -> Vec<NativeShopMatch> {
    if locker_outfits.is_empty() {
        return Vec::new();
    }

    let mut out = Vec::new();
    for entry in shop_items {
        let t = entry.item.item_type.as_str();
        if !COMBO_ACCESSORY_TYPES.contains(&t) {
            continue;
        }
        if owned_ids.contains(&entry.item.id) {
            continue;
        }

        let mut best_score = 0u8;
        let mut best_name = String::new();
        for outfit in locker_outfits {
            if let Some(sc) = match_score_rust(outfit, &entry.item, palettes) {
                if sc > best_score {
                    best_score = sc;
                    best_name = outfit.name.clone();
                }
            }
        }

        if best_score >= 70 {
            out.push(NativeShopMatch {
                shop_item: entry.clone(),
                matched_outfit_name: best_name,
                score: best_score,
            });
        }
    }

    out.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then_with(|| {
                b.shop_item
                    .item
                    .rarity_stats
                    .return_gap_days
                    .cmp(&a.shop_item.item.rarity_stats.return_gap_days)
            })
    });
    out
}

pub fn compute_shop_matches_dto(
    shop_items: &[ShopItem],
    locker_outfits: &[CosmeticItem],
    owned_ids: &HashSet<String>,
    palettes: &PaletteMap,
) -> Vec<ShopLockerMatchDto> {
    if locker_outfits.is_empty() {
        return Vec::new();
    }

    let mut results = Vec::new();
    for entry in shop_items {
        let t = entry.item.item_type.as_str();
        if !COMBO_ACCESSORY_TYPES.contains(&t) {
            continue;
        }
        if owned_ids.contains(&entry.item.id) {
            continue;
        }

        let mut best_outfit: Option<&CosmeticItem> = None;
        let mut best_match: Option<ComboMatchDto> = None;

        for outfit in locker_outfits {
            if let Some(m) = match_detail_rust(outfit, &entry.item, palettes, None) {
                let better = best_match.as_ref().map(|bm| m.score > bm.score).unwrap_or(true);
                if better {
                    let hit_cap = m.score >= 97;
                    best_match = Some(m);
                    best_outfit = Some(outfit);
                    if hit_cap {
                        break;
                    }
                }
            }
        }

        if let (Some(bo), Some(bm)) = (best_outfit, best_match) {
            if bm.score >= 68 {
                results.push(ShopLockerMatchDto {
                    shop_item: entry.clone(),
                    matched_outfit: bo.clone(),
                    match_result: bm,
                });
            }
        }
    }

    results.sort_by(|a, b| b.match_result.score.cmp(&a.match_result.score));
    results
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::RarityStats;
    use crate::palette::rgb_to_lab;

    fn dummy_item(id: &str, item_type: &str, set_name: Option<&str>) -> CosmeticItem {
        CosmeticItem {
            id: id.to_string(),
            name: id.to_uppercase(),
            description: String::new(),
            item_type: item_type.to_string(),
            type_display: item_type.to_string(),
            rarity: "epic".to_string(),
            rarity_display: "Epic".to_string(),
            set_name: set_name.map(|s| s.to_string()),
            chapter: Some("6".to_string()),
            season: Some("1".to_string()),
            introduced_text: None,
            small_icon: None,
            icon: None,
            featured: None,
            showcase_video: None,
            variants: Vec::new(),
            added: None,
            rarity_stats: RarityStats {
                return_gap_days: 120,
                days_since_last_seen: 0,
                appearances: 3,
                first_seen: None,
                last_seen: None,
                previous_seen: None,
                recent_history: Vec::new(),
                vault_tier: "notable".to_string(),
            },
        }
    }

    fn swatch(hex: &str, r: u8, g: u8, b: u8, weight: f32) -> PaletteSwatch {
        let (l, a, b_lab) = rgb_to_lab(r, g, b);
        PaletteSwatch {
            hex: hex.to_string(),
            r,
            g,
            b,
            weight,
            l,
            a,
            b_lab,
        }
    }

    #[test]
    fn matches_shoe_and_contrail_slots_and_respects_focus_hex() {
        let outfit = dummy_item("skin_cyber", "outfit", None);
        let shoe = dummy_item("kicks_cyan", "shoe", None);
        let contrail = dummy_item("trail_same_set", "contrail", Some("CyberSet"));
        let outfit_set = dummy_item("skin_set", "outfit", Some("CyberSet"));
        let dull_pickaxe = dummy_item("pick_grey", "pickaxe", None);

        let mut palettes = PaletteMap::new();
        palettes.insert(
            outfit.id.clone(),
            vec![
                swatch("#1A1D24", 26, 29, 36, 0.78),
                swatch("#00E5FF", 0, 229, 255, 0.22),
            ],
        );
        palettes.insert(shoe.id.clone(), vec![swatch("#00E0FA", 0, 224, 250, 1.0)]);
        palettes.insert(
            dull_pickaxe.id.clone(),
            vec![swatch("#1C1F26", 28, 31, 38, 1.0)],
        );

        let cyan_focused = match_detail_rust(&outfit, &shoe, &palettes, Some("#00E5FF")).unwrap();
        let grey_focused =
            match_detail_rust(&outfit, &dull_pickaxe, &palettes, Some("#00E5FF")).unwrap();
        assert!(
            cyan_focused.score > grey_focused.score,
            "Focus hex #00E5FF should rank cyan kicks ({}) above grey pickaxe ({})",
            cyan_focused.score,
            grey_focused.score
        );

        let shop = vec![
            ShopItem {
                item: shoe,
                regular_price: 800,
                final_price: 800,
                discount_amount: 0,
                is_bundle_only: false,
                bundle_name: None,
                bundle_price: None,
                bundle_image: None,
                render_images: Vec::new(),
                section_name: "Kicks".to_string(),
                in_date: None,
                out_date: None,
                accent_color: None,
            },
            ShopItem {
                item: contrail,
                regular_price: 400,
                final_price: 400,
                discount_amount: 0,
                is_bundle_only: false,
                bundle_name: None,
                bundle_price: None,
                bundle_image: None,
                render_images: Vec::new(),
                section_name: "Featured".to_string(),
                in_date: None,
                out_date: None,
                accent_color: None,
            },
        ];

        let dto_matches =
            compute_shop_matches_dto(&shop, &[outfit, outfit_set], &HashSet::new(), &palettes);
        assert_eq!(dto_matches.len(), 2, "Both shoe and contrail shop items must be matched");
    }
}

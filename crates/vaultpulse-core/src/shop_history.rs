use crate::models::{ShopHistoryDay, ShopHistoryHighlight, ShopResponse};
use crate::storage;
use chrono::Utc;
use std::collections::HashMap;
use std::path::Path;

const MAX_SHOP_HISTORY_DAYS: usize = 90;
const MAX_DAILY_HIGHLIGHTS: usize = 18;

pub fn normalize_shop_day(raw_date: &str) -> String {
    let trimmed = raw_date.trim();
    if let Some(prefix) = trimmed.get(..10) {
        let bytes = prefix.as_bytes();
        let valid_iso_date = bytes.len() == 10
            && bytes[0..4].iter().all(|b| b.is_ascii_digit())
            && bytes[4] == b'-'
            && bytes[5..7].iter().all(|b| b.is_ascii_digit())
            && bytes[7] == b'-'
            && bytes[8..10].iter().all(|b| b.is_ascii_digit());
        if valid_iso_date {
            return prefix.to_string();
        }
    }
    Utc::now().format("%Y-%m-%d").to_string()
}

pub fn build_snapshot_from_shop(shop: &ShopResponse) -> ShopHistoryDay {
    let date = normalize_shop_day(&shop.date);
    let total_items = shop.items.len();
    let vaulted_150_count = shop
        .items
        .iter()
        .filter(|s| s.item.rarity_stats.return_gap_days >= 150)
        .count();

    let min_price = shop
        .items
        .iter()
        .map(|s| s.final_price)
        .filter(|&p| p > 0)
        .min()
        .unwrap_or(0);

    let max_gap_days = shop
        .items
        .iter()
        .map(|s| s.item.rarity_stats.return_gap_days)
        .max()
        .unwrap_or(0);

    let mut sec_counts: HashMap<String, usize> = HashMap::new();
    for entry in &shop.items {
        if !entry.section_name.is_empty() {
            *sec_counts.entry(entry.section_name.clone()).or_insert(0) += 1;
        }
    }
    let mut top_sections: Vec<(String, usize)> = sec_counts.into_iter().collect();
    top_sections.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    top_sections.truncate(6);

    let mut sorted_items = shop.items.clone();
    sorted_items.sort_by(|a, b| {
        b.item
            .rarity_stats
            .return_gap_days
            .cmp(&a.item.rarity_stats.return_gap_days)
            .then_with(|| b.final_price.cmp(&a.final_price))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    let highlights: Vec<ShopHistoryHighlight> = sorted_items
        .into_iter()
        .take(MAX_DAILY_HIGHLIGHTS)
        .map(|s| ShopHistoryHighlight {
            id: s.item.id,
            name: s.item.name,
            item_type: s.item.item_type,
            rarity: s.item.rarity,
            rarity_display: s.item.rarity_display,
            final_price: s.final_price,
            return_gap_days: s.item.rarity_stats.return_gap_days,
            section_name: s.section_name,
            icon: s.item.small_icon.or(s.item.icon),
        })
        .collect();

    ShopHistoryDay {
        date,
        recorded_at: shop.fetched_at.max(Utc::now().timestamp()),
        total_items,
        vaulted_150_count,
        min_price,
        max_gap_days,
        top_sections,
        highlights,
    }
}

pub fn upsert_snapshot_into_list(
    mut days: Vec<ShopHistoryDay>,
    snapshot: ShopHistoryDay,
    max_days: usize,
) -> Vec<ShopHistoryDay> {
    days.retain(|d| d.date != snapshot.date);
    days.push(snapshot);
    days.sort_by(|a, b| b.date.cmp(&a.date));
    if days.len() > max_days {
        days.truncate(max_days);
    }
    days
}

fn history_file_path() -> Result<std::path::PathBuf, String> {
    Ok(storage::shared_data_dir()?.join("shop_history.json"))
}

pub fn record_shop_snapshot(shop: &ShopResponse) -> Result<(), String> {
    if shop.items.is_empty() {
        return Ok(());
    }
    let path = history_file_path()?;
    let existing = storage::read_json::<Vec<ShopHistoryDay>>(&path)
        .ok()
        .flatten()
        .unwrap_or_default();
    let snap = build_snapshot_from_shop(shop);
    let updated = upsert_snapshot_into_list(existing, snap, MAX_SHOP_HISTORY_DAYS);
    storage::write_json_atomic(&path, &updated)
}

pub fn load_shop_history() -> Result<Vec<ShopHistoryDay>, String> {
    let path = history_file_path()?;
    let existing = storage::read_json::<Vec<ShopHistoryDay>>(&path)
        .ok()
        .flatten()
        .unwrap_or_default();

    if !existing.is_empty() {
        return Ok(existing);
    }

    if let Ok(cdir) = storage::cache_dir() {
        for candidate in ["shop_ru.json", "shop_en.json"] {
            let p: &Path = &cdir.join(candidate);
            if let Ok(Some(cached_shop)) = storage::read_json::<ShopResponse>(p) {
                if !cached_shop.items.is_empty() {
                    let seeded = vec![build_snapshot_from_shop(&cached_shop)];
                    let _ = storage::write_json_atomic(&path, &seeded);
                    return Ok(seeded);
                }
            }
        }
    }

    Ok(Vec::new())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CosmeticItem, RarityStats, ShopItem};

    fn sample_shop(date: &str, item_id: &str, gap_days: i64) -> ShopResponse {
        ShopResponse {
            date: date.to_string(),
            vbuck_icon: None,
            language: "ru".to_string(),
            fetched_at: 1_700_000_000,
            total_entries: 1,
            items: vec![ShopItem {
                item: CosmeticItem {
                    id: item_id.to_string(),
                    name: format!("Skin {item_id}"),
                    description: String::new(),
                    item_type: "outfit".to_string(),
                    type_display: "Экипировка".to_string(),
                    rarity: "legendary".to_string(),
                    rarity_display: "Легендарный".to_string(),
                    set_name: None,
                    chapter: Some("1".to_string()),
                    season: Some("5".to_string()),
                    introduced_text: None,
                    small_icon: Some("https://example.com/icon.png".to_string()),
                    icon: None,
                    featured: None,
                    showcase_video: None,
                    variants: Vec::new(),
                    added: None,
                    rarity_stats: RarityStats {
                        return_gap_days: gap_days,
                        days_since_last_seen: 0,
                        appearances: 3,
                        first_seen: None,
                        last_seen: None,
                        previous_seen: None,
                        recent_history: Vec::new(),
                        vault_tier: "vaulted".to_string(),
                    },
                },
                regular_price: 2000,
                final_price: 1500,
                discount_amount: 500,
                is_bundle_only: false,
                bundle_name: None,
                bundle_price: None,
                bundle_image: None,
                render_images: Vec::new(),
                section_name: "Featured".to_string(),
                in_date: None,
                out_date: None,
                accent_color: None,
            }],
        }
    }

    #[test]
    fn records_and_deduplicates_shop_snapshots_by_date() {
        let s1 = build_snapshot_from_shop(&sample_shop("2026-11-26T00:00:00Z", "cid_1", 210));
        let s2 = build_snapshot_from_shop(&sample_shop("2026-11-27T00:00:00Z", "cid_2", 45));
        let s2_updated =
            build_snapshot_from_shop(&sample_shop("2026-11-27T12:00:00Z", "cid_3", 410));

        let list = upsert_snapshot_into_list(Vec::new(), s1, 90);
        let list = upsert_snapshot_into_list(list, s2, 90);
        let list = upsert_snapshot_into_list(list, s2_updated, 90);

        assert_eq!(list.len(), 2);
        assert_eq!(list[0].date, "2026-11-27");
        assert_eq!(list[0].max_gap_days, 410);
        assert_eq!(list[0].vaulted_150_count, 1);
        assert_eq!(list[0].highlights[0].id, "cid_3");
        assert_eq!(list[1].date, "2026-11-26");
    }

    #[test]
    fn normalize_shop_day_handles_non_ascii_without_panic() {
        let fallback = normalize_shop_day("2026-фываолдж");
        assert_eq!(fallback.len(), 10);
        assert_eq!(normalize_shop_day("2026-12-03T00:00:00Z"), "2026-12-03");
    }
}

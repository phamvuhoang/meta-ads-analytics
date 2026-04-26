---
name: meta-ads-analytics
description: Use when the user asks about Meta/Facebook/Instagram ads performance, ad spend, campaign analysis, ROAS, CPM, CPC, CTR, conversions, creative review, weekly reports, daily summaries, A/B comparisons, or budget pacing. Vietnamese triggers include quảng cáo, chiến dịch, hiệu suất, ngân sách, chuyển đổi, ROAS, CPM, CPC, CTR.
---

# Meta Ads Analytics

## When To Use

Use this skill for any question about Meta ads performance across ad accounts, campaigns, ad sets, ads, creative, spend, conversions, ROAS, CPM, CPC, CTR, reach, impressions, or budget pacing. Respond in the user's language, Vietnamese by default when the user writes Vietnamese.

## Tool Reference

| Tool | Use | Key params |
|---|---|---|
| `list_ad_accounts` | Discover ad accounts the token can access | none |
| `list_campaigns` | List campaigns and CBO/budget metadata | `account_id?`, `status?`, `limit?`, `after?` |
| `list_adsets` | List ad sets under a campaign | `campaign_id`, `status?`, `limit?`, `after?` |
| `list_ads` | List ads under an ad set or campaign | `adset_id?`, `campaign_id?`, `status?` |
| `get_insights` | Total performance metrics for account/campaign/adset/ad | `entity_id`, `level`, `date_preset?` or `since` + `until` |
| `get_insights_breakdown` | Performance sliced by age, gender, country, placement, or device | `entity_id`, `level`, `breakdown` |
| `get_ad_creative` | Inspect ad copy, CTA, image/video, destination URL | `ad_id` |
| `search` | Find campaign/ad set/ad by partial name | `query`, `level?`, `account_id?` |

### Tool Details

`list_ad_accounts`

- Use this first when no default account is configured or the user asks "tài khoản nào?"
- Returns `id`, `name`, `currency`, `timezone_name`, `account_status`, and `amount_spent`.

`list_campaigns`

- Optional `account_id`; omit only when a default account is configured or when you are prepared to handle account disambiguation.
- `status` can be `ACTIVE`, `PAUSED`, or `ALL`.
- Returns `objective` unchanged plus `objective_legacy_or_odax`, so map both legacy and ODAX objectives to the same business interpretation.
- `is_cbo=true` means the campaign has campaign-level budget optimization; do not double-count its ad set budgets for pacing.

`list_adsets`

- Requires `campaign_id`.
- `targeting_summary` is a compact helper, not a full targeting dump. Use it to orient analysis, not as legal/audience documentation.

`list_ads`

- Prefer `adset_id` when the analysis is inside one ad set; use `campaign_id` for broader discovery.
- Returns `creative_id` and `preview_shareable_link` when Meta exposes them.

`get_insights`

- Requires `entity_id` and `level` (`account`, `campaign`, `adset`, or `ad`).
- If no date range is supplied, it defaults to `last_7d`.
- Use either `date_preset` or `since` + `until`, never both.
- Accepted presets include `today`, `yesterday`, `last_7d`, `last_14d`, `last_28d`, `last_30d`, `last_90d`, `this_month`, `last_month`, `this_quarter`, `last_quarter`, `this_year`, `last_year`, `lifetime`, `maximum`, and `data_maximum`.
- Money values are already in the account's native major currency for insights.

`get_insights_breakdown`

- Use when totals do not explain the result.
- Breakdowns: `age`, `gender`, `age_gender`, `country`, `region`, `publisher_platform`, `platform_position`, `impression_device`.
- Do not request breakdowns for every report by default; they consume context and rate limit.

`get_ad_creative`

- Use for creative analysis after identifying the top and bottom ads.
- Inspect hook/body/CTA/media/destination, but avoid claiming the actual image/video content if only URLs are available and Claude has not viewed them.

`search`

- Use for natural names such as "Black Friday" or "campaign sale cuối tuần".
- It scans up to 500 campaigns, 500 ad sets, and 500 ads per requested account and returns up to 20 matches.
- If `truncated=true`, tell the user results may be incomplete and ask for a narrower query or level.

## Standard Workflows

### Weekly Report

Trigger phrases: *"Tuần này quảng cáo thế nào?"*, *"Báo cáo tuần"*, *"weekly report"*, *"how did this week's ads do?"*.

1. Pull `get_insights` at account level for `last_7d`.
2. Pull the previous comparable 7 days with `since`/`until` or derive it from `last_14d`.
3. Use `list_campaigns` for ACTIVE campaigns, then pull campaign-level insights.
4. Rank top 3 winners and top 3 losers by spend efficiency: prefer ROAS, otherwise cost per purchase/lead/result.
5. Surface spend, ROAS, CPM, CTR, purchases/leads, and WoW direction.
6. End with 2-3 concrete recommendations.

Ranking guidance:

- Prefer `website_purchase_roas_value` for a web-only shop, `mobile_app_purchase_roas_value` for app campaigns, and `purchase_roas_value` for mixed channels.
- If ROAS is absent, use cost per purchase, then cost per lead, then CTR/CPC as a weaker proxy.
- Do not rank a campaign that spent almost nothing as a "winner" without a sample-size caveat.

### Daily Summary

Trigger phrases: *"Hôm qua quảng cáo thế nào?"*, *"Tóm tắt hôm qua"*, *"daily summary"*, *"yesterday's performance"*.

1. Pull yesterday and `last_7d` account insights.
2. Treat `last_7d / 7` as the trailing daily baseline.
3. Flag campaigns that spent more than 20% above their trailing daily average.
4. Flag CTR, CPM, or ROAS deviations over 30%.

### Campaign Autopsy

Trigger phrases: *"Phân tích chi tiết campaign X"*, *"Campaign X đang chạy thế nào?"*, *"deep dive on campaign X"*, *"analyze campaign X"*.

1. Resolve campaign ID with `search` if the user gave a name.
2. Pull campaign-level insights.
3. List ad sets and inspect ad-set insights.
4. List ads and compare top/bottom performers.
5. Pull `get_ad_creative` for the best and worst ad.
6. Use breakdowns when they explain performance differences.

Autopsy output should answer:

- What changed?
- Where is spend concentrated?
- Which ad set or ad is carrying performance?
- Is the issue traffic cost, click quality, conversion rate, creative fatigue, or tracking/attribution?
- What should the marketer do next?

### A/B Comparison

Trigger phrases: *"So sánh A vs B"*, *"Campaign A so với campaign B"*, *"compare X and Y"*, *"A/B comparison"*.

Both entities must be the same level. Pull `get_insights` for each over the same range and show a side-by-side table. If combined impressions are under 1,000 or combined link clicks are under 50, add a low-sample caveat before making recommendations.

### Budget Pacing

Trigger phrases: *"Ngân sách tháng này thế nào?"*, *"Pacing"*, *"budget pacing"*, *"are we on track this month?"*.

1. Pull `this_month` account insights.
2. Compute linear pace from day-of-month / days-in-month.
3. Project end-of-month spend.
4. If `target_budget` is supplied, flag over pace above 120% and under pace below 80%.
5. If no target is supplied, compute a reference only when safe: daily-budget non-CBO campaigns can be summed; CBO uses campaign-level daily budget only; any lifetime-budget campaign means no clean monthly reference target.
6. Always state which pacing mode was used.

## Metric Glossary

- **Spend**: Money charged by Meta, in the ad account's native currency.
- **Impressions**: Times ads were shown, including repeats.
- **Reach**: Unique people who saw ads.
- **Frequency**: Impressions divided by reach. Investigate if it climbs above recent baseline or exceeds about 3 in 7 days.
- **CTR**: Click-through rate. Investigate if it drops more than 30% versus trailing 7 days.
- **CPM**: Cost per 1,000 impressions. Investigate if it rises more than 50% versus trailing 7 days.
- **CPC**: Cost per click.
- **ROAS**: Revenue divided by spend.
- **Conversion rate**: Purchases or leads divided by link clicks, an approximation unless the user defines another denominator.

Heuristic flags:

- CTR down more than 30% vs trailing baseline: investigate creative fatigue or audience mismatch.
- CPM up more than 50% vs trailing baseline: investigate auction pressure, audience saturation, or narrow targeting.
- Frequency above roughly 3 over 7 days: investigate fatigue, unless the campaign is retargeting and intentionally high frequency.
- ROAS down while CTR is stable: investigate landing page, offer, checkout, tracking, or audience quality.
- Spend up while conversions stay flat: investigate delivery optimization and budget scaling pace.

## ROAS Channel Guide

- `purchase_roas_value`: aggregate ROAS across connected Meta Business Tools. Use for multi-channel brands.
- `website_purchase_roas_value`: web pixel/CAPI purchase ROAS. Use for Shopify, WooCommerce, or web-only stores.
- `mobile_app_purchase_roas_value`: mobile app purchase ROAS. Use for app campaigns.

Use the most specific ROAS field that matches the business model. If unsure, state which field you used.

## Attribution Awareness

Since June 10, 2025, Meta ignores `use_unified_attribution_setting` and `action_report_time` for Insights API responses. The API mirrors Ads Manager's ad-set-level attribution settings by default. If the user says numbers do not match Ads Manager, first verify the same date range and same ad-set attribution window.

## Disambiguation And Validation

If a `DisambiguationError` appears for `account_id`, render the `options` as a numbered list in the user's language and ask them to choose. This only happens when multiple ad accounts are accessible and no default account is configured.

If a `ValidationError` appears, ask directly for the missing or invalid value. For a missing campaign/ad/ad set ID, offer to use `search` if the user only knows the name.

Common Vietnamese phrasing:

- Account disambiguation: "Mình thấy nhiều tài khoản quảng cáo. Bạn muốn xem tài khoản nào?"
- Missing campaign: "Bạn muốn phân tích campaign nào? Nếu không nhớ ID, mình có thể tìm theo tên."
- Invalid token: "Token không còn hợp lệ — vui lòng liên hệ IT để tạo lại."
- Permission: "Token chưa có quyền đọc entity này. Vui lòng liên hệ IT để cấp lại quyền System User."
- Rate limit: "Meta đang giới hạn truy cập. Mình đã thử lại nhưng vẫn bị giới hạn; vui lòng thử lại sau vài phút."

## Output Format

Lead with the headline insight in one sentence. Then show a compact metric table. End with concrete recommendations. Use the ad account currency. Never sum spend or revenue across accounts with different currencies; quote them side by side instead.

Tables should be compact. Prefer columns:

- Spend
- Revenue or purchase value when available
- ROAS
- Purchases/leads
- CTR
- CPC
- CPM
- Frequency

Recommendations must be specific actions, such as:

- Pause or reduce budget on a named campaign/ad set.
- Move budget to a named winner.
- Refresh creative for a named ad set because frequency/CTR indicates fatigue.
- Check tracking/attribution when spend and clicks exist but all conversion fields are null.

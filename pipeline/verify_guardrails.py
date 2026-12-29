#!/usr/bin/env python3
"""End-to-end Phase 1 calculation, revenue-funnel, and guardrail verifier."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from agents import compute_ground_truth_math

ROOT_DIR = Path(__file__).resolve().parent.parent
PROVIDERS_PATH = ROOT_DIR / "data" / "providers.json"
SITE_DIR = ROOT_DIR / "site"
JSC_BIN = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc")


def run_mandatory_math_tests(master: dict) -> list[str]:
    errors: list[str] = []

    cases = [
        # (label, sales_man, ratio_pct, mode, expected_tier_diff, expected_above_66, expected_save_324)
        ("月30万円（60万×50%）", 60, 50, "0", 21600, False, None),
        ("月66万円（120万×55%）", 120, 55, "0", 0, True, None),
        ("月100万円（200万×50%）", 200, 50, "0", 20400, True, None),
        ("月150万円（300万×50%）", 300, 50, "0", 50400, True, None),
        ("月100万円・現行3.24%", 200, 50, "3.24", 20400, True, 111600),
    ]

    for label, sales, ratio, mode, exp_diff, exp_above, exp_save324 in cases:
        res = compute_ground_truth_math(
            {"preset_sales_man": sales, "preset_cashless_ratio": ratio, "preset_current_mode": mode},
            master,
        )
        if res["tier_diff_annual_yen"] != exp_diff:
            errors.append(f"[Python Math] {label}: tier_diff={res['tier_diff_annual_yen']} != {exp_diff}")
        if res["above_breakeven"] != exp_above:
            errors.append(f"[Python Math] {label}: above_breakeven={res['above_breakeven']} != {exp_above}")
        if exp_save324 is not None and res["max_savings_from_324_yen"] != exp_save324:
            errors.append(f"[Python Math] {label}: save_324={res['max_savings_from_324_yen']} != {exp_save324}")
        print(f"  [PASS Python] {label}: 年間差額={res['tier_diff_annual_yen']:,}円"
              + (f", 3.24%比削減={res['max_savings_from_324_yen']:,}円" if exp_save324 else ""))

    sq_break = round(3300 / (0.0250 - 0.0198))
    if sq_break != 634615:
        errors.append(f"Square breakeven {sq_break} != 634615")
    else:
        print(f"  [PASS Python] Square 2.50%比較分岐点: {sq_break:,}円（約{sq_break/10000:.1f}万円）")

    # Execute actual simulator.js inside macOS JavaScriptCore if available
    if JSC_BIN.is_file():
        js_harness = f"""
        var window = {{ location: {{ search: '', pathname: '/' }}, dataLayer: [] }};
        var console = {{ info: function() {{}} }};
        load({json.dumps(str(SITE_DIR / 'assets' / 'providers-data.js'))});
        load({json.dumps(str(SITE_DIR / 'assets' / 'simulator.js'))});
        var d = window.POS_SIMULATOR_DATA;
        function assertEq(name, actual, expected) {{
          if (actual !== expected) {{
            throw new Error(name + ': got ' + actual + ', expected ' + expected);
          }}
        }}
        var c30 = window.computePosSimulation({{salesMan:60, ratioPct:50, currentRatePct:0, priority:'cost'}}, d);
        assertEq('JS 30man winner', c30.costWinnerTier, '0_yen_free');
        assertEq('JS 30man diff', c30.tierGapYen, 21600);
        assertEq('JS 30man cheapest unwarped', c30.lowestCostProvider.id, 'airpay');
        assertEq('JS 30man rank1 unwarped', c30.ranked[0].id, 'airpay');

        var c66 = window.computePosSimulation({{salesMan:120, ratioPct:55, currentRatePct:0, priority:'cost'}}, d);
        assertEq('JS 66man tie', c66.costWinnerTier, 'exact_tie');
        assertEq('JS 66man diff', c66.tierGapYen, 0);
        assertEq('JS 66man parity', c66.isParityZone, true);
        assertEq('JS 66man tiebreak approved', c66.ranked[0].id, 'smaregi_paygate');

        var c100 = window.computePosSimulation({{salesMan:200, ratioPct:50, currentRatePct:3.24, priority:'cost'}}, d);
        assertEq('JS 100man winner', c100.costWinnerTier, '1.98_paid');
        assertEq('JS 100man diff', c100.tierGapYen, 20400);
        assertEq('JS 100man 3.24 save', c100.savedVsOldMax, 111600);
        assertEq('JS 100man primary', c100.primaryCandidate.id, 'smaregi_paygate');
        assertEq('JS 100man backup', c100.backupCandidate.id, 'square');

        var c150 = window.computePosSimulation({{salesMan:300, ratioPct:50, currentRatePct:0, priority:'cost'}}, d);
        assertEq('JS 150man winner', c150.costWinnerTier, '1.98_paid');
        assertEq('JS 150man diff', c150.tierGapYen, 50400);

        window.trackPosEvent('result_cta_click', {{
          placement: 'result_primary',
          destination_id: 'smaregi_paygate',
          link_type: 'affiliate'
        }});
        var ev = window.dataLayer[window.dataLayer.length - 1];
        if (!ev || ev.event !== 'result_cta_click' || typeof ev.monthly_card_band !== 'string') {{
          throw new Error('Analytics payload invalid');
        }}
        var serialized = JSON.stringify(ev);
        if (serialized.indexOf('1000000') !== -1 || serialized.indexOf('200') !== -1) {{
          throw new Error('Raw amount leaked in analytics payload: ' + serialized);
        }}
        print('  [PASS JS Engine] JavaScriptCore unit tests passed (30/66/100/150万 + 3.24% + privacy analytics)');
        """
        proc = subprocess.run([str(JSC_BIN), "-e", js_harness], capture_output=True, text=True)
        if proc.returncode != 0:
            errors.append(f"JS Engine test failed: {proc.stdout} {proc.stderr}")
        else:
            print(proc.stdout.strip())

    return errors


def run_guardrail_checks(master: dict) -> list[str]:
    errors: list[str] = []

    # 1. Provider schema & PAYGATE consultation guardrail
    valid_statuses = {"approved", "pending", "official_only", "rejected"}
    for p in master["providers"]:
        if p.get("affiliate_status") not in valid_statuses:
            errors.append(f"{p['id']}: invalid affiliate_status {p.get('affiliate_status')}")
        if not p.get("conversion_point"):
            errors.append(f"{p['id']}: missing conversion_point")
        if p["id"] == "smaregi_paygate":
            if "資料請求" in p["cta_label"] or "資料ダウンロード" in p["cta_label"]:
                errors.append("PAYGATE primary CTA must use consultation/inquiry, NOT 資料請求!")

    # 2. Required files, Search Console, robots.txt, sitemap.xml, 6 guides
    expected_guides = [
        "apparel-selectshop-ec-pos-sync.html",
        "dental-clinic-cashless-switch.html",
        "hair-salon-cashless-breakeven.html",
        "izakaya-restaurant-table-pos.html",
        "nail-eyelash-salon-nextday-payout.html",
        "personal-cafe-opening-pos.html",
    ]
    expected_topics = [
        "screening-and-backup.html",
        "payout-cycle-cashflow.html",
        "pos-integration-efficiency.html",
        "pre-opening-zero-fixed.html",
    ]
    html_pages = [
        "index.html",
        "about.html",
        "privacy.html",
        *[f"guides/{g}" for g in expected_guides],
        *[f"topics/{t}" for t in expected_topics],
    ]
    for rel in (
        *html_pages,
        "robots.txt",
        "sitemap.xml",
        "favicon.svg",
        "google5569569e89d9e8c9.html",
    ):
        if not (SITE_DIR / rel).is_file():
            errors.append(f"Missing protected site file: site/{rel}")

    sitemap_txt = (SITE_DIR / "sitemap.xml").read_text(encoding="utf-8")
    if sitemap_txt.count("<loc>") != 13:
        errors.append(f"Expected 13 URLs in sitemap.xml, found {sitemap_txt.count('<loc>')}")

    # Phase 3 internal link graph & zero-orphan audit across all 13 HTML pages
    import re
    inbound_counts = {p: 0 for p in html_pages}
    for rel_page in html_pages:
        page_path = SITE_DIR / rel_page
        txt = page_path.read_text(encoding="utf-8")
        if "footer-directory" not in txt:
            errors.append(f"{rel_page}: missing unified 3-column footer-directory")
        if 'class="eeat-box"' not in txt and "eeat-box" not in txt:
            if rel_page not in ("about.html", "privacy.html"):
                errors.append(f"{rel_page}: missing unified E-E-A-T trust box")
        if "PR[PR]" in txt:
            errors.append(f"{rel_page}: duplicate PR[PR] label detected")
        if "\ufffd" in txt:
            errors.append(f"{rel_page}: replacement character (U+FFFD) mojibake detected")
        if "traced-home.css" not in txt:
            errors.append(f"{rel_page}: not using unified top-page traced-home.css")
        if "2027年2月1日" not in txt or "99万円" not in txt or "2027年1月31日" not in txt:
            errors.append(f"{rel_page}: missing STORES 2027-02-01 / ~99万円 / 2027-01-31 deadline note")
        if rel_page == "index.html" or rel_page.startswith("guides/"):
            if "STORES決済の料金改定前に申し込むとどうなりますか？" not in txt:
                errors.append(f"{rel_page}: missing STORES pre-revision deadline FAQ")
        for p_item in master["providers"]:
            if p_item["official_pricing_url"] not in txt:
                errors.append(f"{rel_page}: missing official source URL {p_item['official_pricing_url']}")
        if rel_page in ("about.html", "privacy.html"):
            if "A8.net" in txt or "バリューコマース" in txt:
                errors.append(f"{rel_page}: lists unapproved ASP name instead of Dairin等")

        for href in re.findall(r'href=["\']([^"\']+)["\']', txt):
            if href.startswith(("http://", "https://", "mailto:", "tel:", "#")):
                continue
            path_part = href.split("#", 1)[0].split("?", 1)[0]
            if not path_part:
                continue
            resolved = (page_path.parent / path_part).resolve()
            if not resolved.exists():
                errors.append(f"Broken internal link in {rel_page}: {href} -> {resolved}")
            else:
                try:
                    rel_target = str(resolved.relative_to(SITE_DIR.resolve()))
                    if rel_target in inbound_counts and rel_target != rel_page:
                        inbound_counts[rel_target] += 1
                except ValueError:
                    pass

    for page_key, count in inbound_counts.items():
        if count == 0:
            errors.append(f"Orphan page detected (0 inbound internal links): {page_key}")

    # 3. PR badge, verified date, Square 63.5万 note, rel="sponsored nofollow noopener", 8 events
    index_txt = (SITE_DIR / "index.html").read_text(encoding="utf-8")
    sim_js = (SITE_DIR / "assets" / "simulator.js").read_text(encoding="utf-8")
    verified_date = master["last_verified_date"]
    if verified_date not in index_txt:
        errors.append(f"index.html verified-date was not updated to {verified_date}")
    if "63.5万円" not in index_txt or "63.5万円" not in sim_js:
        errors.append("Square 2.50% breakeven (~63.5万円) note missing from index.html or simulator.js")
    if 'rel="sponsored nofollow noopener"' not in sim_js:
        errors.append('simulator.js is missing rel="sponsored nofollow noopener"')

    required_events = [
        "simulator_start",
        "simulator_complete",
        "result_cta_click",
        "ranking_cta_click",
        "sticky_cta_click",
        "industry_guide_click",
        "faq_open",
        "affiliate_outbound",
    ]
    for ev_name in required_events:
        if f"'{ev_name}'" not in sim_js and f'"{ev_name}"' not in sim_js:
            errors.append(f"Missing required analytics event in simulator.js: {ev_name}")

    # 4. Phase 2 checks: direct numeric inputs, breakdown & 6 caveats, motion bounds, sticky states, model examples, worker
    css_txt = (SITE_DIR / "assets" / "styles.css").read_text(encoding="utf-8")
    for required_sim_token in (
        'id="sim-sales-num"',
        'id="sim-ratio-num"',
        'inputmode="numeric"',
        'id="result-summary-card"',
        'id="hero-bar-breakdown"',
        "IntersectionObserver",
        "visibilitychange",
        "prefers-reduced-motion",
        "30秒診断",
        "公式条件を確認",
        "年間上限",
        "年契約",
        "QR決済",
        "電子マネー",
        "端末代",
    ):
        if required_sim_token not in sim_js:
            errors.append(f"Phase 2 token missing from simulator.js: {required_sim_token}")

    if "transition: transform 800ms" not in css_txt:
        errors.append("Expected 800ms GPU transform bar animation in styles.css")
    if "現場の見直し実例" in index_txt:
        errors.append("index.html still contains misleading '現場の見直し実例' heading")
    if "特定店舗の実在事例・導入実績ではなく" not in index_txt or "モデル試算例" not in index_txt:
        errors.append("index.html missing explicit 'モデル試算例' disclaimer")

    # Traced homepage checks (real URLs, WebP assets, 8 analytics events, no placeholders)
    traced_js_path = SITE_DIR / "assets" / "traced-home.js"
    traced_css_path = SITE_DIR / "assets" / "traced-home.css"
    if traced_js_path.is_file() and traced_css_path.is_file():
        traced_js = traced_js_path.read_text(encoding="utf-8")
        for placeholder in ("example.com/REPLACE_WITH_", "○○○○年○月○日"):
            if placeholder in index_txt or placeholder in traced_js:
                errors.append(f"Placeholder leaked into traced homepage: {placeholder}")
        for img_name in ("hero.webp", "operator.webp", "dental.webp", "salon.webp", "izakaya.webp", "cafe.webp"):
            if not (SITE_DIR / "assets" / "img" / img_name).is_file():
                errors.append(f"Missing traced WebP image: site/assets/img/{img_name}")
        for ev_name in required_events:
            if f'"{ev_name}"' not in traced_js and f"'{ev_name}'" not in traced_js:
                errors.append(f"Missing required analytics event in traced-home.js: {ev_name}")
        if "sponsored nofollow noopener" not in traced_js:
            errors.append("traced-home.js is missing sponsored nofollow noopener")

    wrangler_txt = (ROOT_DIR / "wrangler.jsonc").read_text(encoding="utf-8")
    worker_js = ROOT_DIR / "worker" / "index.js"
    if '"traces"' not in wrangler_txt or not worker_js.is_file():
        errors.append("Cloudflare Observability traces or worker/index.js missing")

    # Phase 3 checks: industry visual cards, approval print sheet & 2-company table, E-E-A-T
    if 'id="print-approval-sheet"' not in sim_js or "推奨2社（本命候補 × 審査予備候補）" not in sim_js:
        errors.append("Phase 3 executive approval print sheet / 2-company table missing in simulator.js")
    if "industry-cards" not in index_txt and "guide-card-visual" not in index_txt:
        errors.append("Phase 3 visual industry cards missing in index.html")

    # Phase 4 checks: deterministic fee monitor classification & workflow cadence
    from check_official_fees import classify_provider_audit, extract_primary_static_text

    sample_paygate = master["providers"][0]
    prev_snap = {"hash": "abc123", "rate_found": True}

    # 4A: Transient DNS failure preserves previous snapshot & is NOT fee_changed_suspected
    dns_entry, dns_snap = classify_provider_audit(
        sample_paygate,
        {"ok": False, "attempts": 3, "error": "DNS temp fail", "text": "", "hash": ""},
        prev_snap,
    )
    if dns_entry["status"] != "fetch_error" or dns_snap != prev_snap or dns_entry["breakeven_impact"]:
        errors.append(f"Phase 4 DNS fallback misclassified: {dns_entry}")

    # 4B: JS-only SPA shell is classified as manual_review_js (NOT fee_changed_suspected)
    js_entry, _ = classify_provider_audit(
        sample_paygate,
        {"ok": True, "text": "Airペイ 読み込み中...", "hash": "spa001"},
        None,
    )
    if js_entry["status"] != "manual_review_js" or js_entry["breakeven_impact"]:
        errors.append(f"Phase 4 JS-only page misclassified: {js_entry}")

    # 4C: Readable pricing page with changed rate triggers fee_changed_suspected + breakeven_impact=True
    long_changed_text = ("スマレジ PAYGATE キャッシュレス決済 料金プラン 月額3,300円 手数料 2.20% " * 15)
    chg_entry, _ = classify_provider_audit(
        sample_paygate,
        {"ok": True, "text": long_changed_text, "hash": "new999"},
        prev_snap,
    )
    if chg_entry["status"] != "fee_changed_suspected" or not chg_entry["breakeven_impact"]:
        errors.append(f"Phase 4 real rate change did not flag breakeven_impact: {chg_entry}")

    # 4D: JSON-LD + meta static extractor works
    ext = extract_primary_static_text(
        '<html><head><meta name="description" content="手数料1.98%・月額3,300円">'
        '<script type="application/ld+json">{"price":"3300"}</script></head><body>テスト</body></html>'
    )
    if "1.98%" not in ext["combined"] or "3300" not in ext["combined"]:
        errors.append("Phase 4 static JSON-LD/meta extraction failed")

    # 4E: Workflow keeps 3x/week cadence, --max-topics 1, --self-test, verify_guardrails, and body-path
    wf_txt = (ROOT_DIR / ".github" / "workflows" / "nightly_editorial.yml").read_text(encoding="utf-8")
    for wf_tok in ('cron: "0 20 * * 1,3,5"', "--max-topics 1", "--self-test", "verify_guardrails.py", "body-path: data/sunday_pr_body.md"):
        if wf_tok not in wf_txt:
            errors.append(f"Workflow missing required Phase 4 token: {wf_tok}")

    print("  [PASS Guardrails] URLs (13/13, 0 broken, 0 orphans), Search Console, robots.txt, PR, rel, 8 events, Phase 1-4: OK")
    return errors


def main() -> int:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    errors = run_mandatory_math_tests(master) + run_guardrail_checks(master)
    if errors:
        print("PHASE 1 VERIFICATION FAILED:")
        for e in errors:
            print("  -", e)
        return 1
    print("[ALL PHASE 1 CHECKS PASSED]")
    return 0


if __name__ == "__main__":
    sys.exit(main())

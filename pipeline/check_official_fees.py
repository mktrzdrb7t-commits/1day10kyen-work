from __future__ import annotations

import datetime as dt
import hashlib
import html
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


ROOT_DIR = Path(__file__).resolve().parent.parent
PROVIDERS_PATH = ROOT_DIR / "data" / "providers.json"
SNAPSHOTS_PATH = ROOT_DIR / "data" / "fee_snapshots.json"
REPORT_PATH = ROOT_DIR / "data" / "latest_fee_audit.json"

PRICING_CONTEXT_KEYWORDS = ("手数料", "月額", "料金", "プラン", "円", "%", "％")


def extract_primary_static_text(raw_html: str) -> Dict[str, str]:
    """Extracts static primary-source text from JSON-LD, meta tags, noscript, and visible body."""
    jsonld_blocks = re.findall(
        r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        raw_html,
        flags=re.DOTALL | re.IGNORECASE,
    )
    meta_contents = re.findall(
        r'<meta[^>]+(?:name|property)=["\'](?:description|og:description|og:title)["\'][^>]+content=["\']([^"\']+)["\']',
        raw_html,
        flags=re.IGNORECASE,
    )
    noscript_blocks = re.findall(
        r"<noscript[^>]*>(.*?)</noscript>",
        raw_html,
        flags=re.DOTALL | re.IGNORECASE,
    )

    body_clean = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", raw_html, flags=re.DOTALL | re.IGNORECASE)
    body_clean = re.sub(r"<[^>]+>", " ", body_clean)
    body_clean = html.unescape(body_clean)
    body_clean = re.sub(r"\s+", " ", body_clean).strip()

    meta_text = html.unescape(" ".join(meta_contents))
    jsonld_text = html.unescape(" ".join(jsonld_blocks))
    noscript_text = html.unescape(re.sub(r"<[^>]+>", " ", " ".join(noscript_blocks)))

    combined = re.sub(r"\s+", " ", " ".join([meta_text, jsonld_text, noscript_text, body_clean])).strip()
    return {
        "combined": combined,
        "body": body_clean,
        "meta_and_jsonld": re.sub(r"\s+", " ", " ".join([meta_text, jsonld_text, noscript_text])).strip(),
    }


def fetch_page_with_retry(
    url: str,
    timeout: int = 15,
    retries: int = 3,
    backoff_sec: float = 2.0,
) -> Dict[str, Any]:
    """Fetches official pricing HTML with exponential backoff for transient DNS/network errors."""
    last_error: Optional[str] = None
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; POSFeeVerifier/2.0; +https://github.com/)",
                "Accept-Language": "ja,en;q=0.8",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                status = getattr(resp, "status", 200)
                raw_html = resp.read(450_000).decode("utf-8", errors="ignore")
                extracted = extract_primary_static_text(raw_html)
                digest = hashlib.sha256(extracted["combined"].encode("utf-8")).hexdigest()[:16]
                return {
                    "ok": status == 200,
                    "status": status,
                    "attempts": attempt,
                    "text": extracted["combined"],
                    "body_len": len(extracted["body"]),
                    "hash": digest,
                    "error": None,
                }
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
            last_error = str(exc)
            if attempt < retries and backoff_sec > 0:
                time.sleep(backoff_sec * attempt)

    return {
        "ok": False,
        "status": 0,
        "attempts": retries,
        "text": "",
        "body_len": 0,
        "hash": "",
        "error": last_error or "unknown fetch error",
    }


def classify_provider_audit(
    provider: Dict[str, Any],
    fetched: Dict[str, Any],
    prev_snapshot: Optional[Dict[str, Any]],
) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """Classifies audit outcome cleanly into: ok / fetch_error / manual_review_js / fee_changed_suspected.

    - Transient DNS/network failure preserves previous snapshot and NEVER triggers a false fee change.
    - JS-rendered pages without static rate disclosure are flagged `manual_review_js` (not fee change).
    - Concrete rate discrepancy on a statically readable pricing page flags `fee_changed_suspected`
      and marks `breakeven_impact = True` when the 66万円 breakeven math could shift.
    """
    pid = provider["id"]
    url = provider["official_pricing_url"]
    rate_pct_full = f"{provider['card_fee_rate'] * 100:.2f}"
    rate_pct_short = rate_pct_full.rstrip("0").rstrip(".")
    monthly_fee = int(provider["monthly_fee_yen"])
    monthly_tokens = (f"{monthly_fee:,}", str(monthly_fee)) if monthly_fee > 0 else ("0円", "無料")

    prev_hash = prev_snapshot.get("hash") if isinstance(prev_snapshot, dict) else (prev_snapshot or "")
    prev_rate_found = prev_snapshot.get("rate_found") if isinstance(prev_snapshot, dict) else None

    # Case 1: Transient DNS / network error -> keep previous snapshot intact, flag manual check only
    if not fetched["ok"]:
        entry = {
            "id": pid,
            "name": provider["short_name"],
            "url": url,
            "status": "fetch_error",
            "reachable": False,
            "rate_found": False,
            "monthly_fee_found": False,
            "changed": False,
            "breakeven_impact": False,
            "attempts": fetched.get("attempts", 1),
            "note": f"一時取得失敗（リトライ{fetched.get('attempts', 1)}回・前回スナップショット保持／料金変更とは判定せず要手動確認）: {fetched['error']}",
        }
        return entry, prev_snapshot

    text = fetched["text"]
    rate_found = (f"{rate_pct_full}%" in text) or (f"{rate_pct_short}%" in text) or (f"{rate_pct_full}％" in text) or (f"{rate_pct_short}％" in text)
    monthly_found = any(tok in text for tok in monthly_tokens)
    pricing_signals = sum(1 for kw in PRICING_CONTEXT_KEYWORDS if kw in text)
    is_statically_readable_pricing = len(text) >= 400 and pricing_signals >= 3
    detected_pcts = sorted(set(re.findall(r"\b\d+\.\d{1,2}\s*[%％]", text)))[:8]

    hash_changed = bool(prev_hash and prev_hash != fetched["hash"])
    new_snap = {
        "hash": fetched["hash"],
        "rate_found": rate_found,
        "monthly_fee_found": monthly_found,
        "checked_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }

    # Case 2: Registered rate found cleanly in static HTML/JSON-LD/meta
    if rate_found:
        entry = {
            "id": pid,
            "name": provider["short_name"],
            "url": url,
            "status": "ok",
            "reachable": True,
            "rate_found": True,
            "monthly_fee_found": monthly_found,
            "changed": hash_changed,
            "breakeven_impact": False,
            "hash": fetched["hash"],
            "note": f"登録料率 {rate_pct_full}% を公式HTMLから確認済み" + ("（ページ文言に微更新あり）" if hash_changed else ""),
        }
        return entry, new_snap

    # Case 3: Previously detectable rate disappeared OR readable pricing page now shows different percentages
    if is_statically_readable_pricing and (prev_rate_found is True or len(detected_pcts) > 0):
        breakeven_impact = provider.get("tier_group") in ("low_rate_monthly_paid", "zero_monthly_standard")
        entry = {
            "id": pid,
            "name": provider["short_name"],
            "url": url,
            "status": "fee_changed_suspected",
            "reachable": True,
            "rate_found": False,
            "monthly_fee_found": monthly_found,
            "changed": True,
            "breakeven_impact": breakeven_impact,
            "detected_percentages": detected_pcts,
            "hash": fetched["hash"],
            "note": (
                f"公式料金ページから登録料率 {rate_pct_full}% が未検出（検出された料率候補: {', '.join(detected_pcts) or 'なし'}）。"
                f"自動反映は行わず日曜承認PRで差分確認が必要です。"
            ),
        }
        return entry, new_snap

    # Case 4: JS-rendered SPA or static HTML does not expose fee numbers -> manual review (NOT fee change)
    entry = {
        "id": pid,
        "name": provider["short_name"],
        "url": url,
        "status": "manual_review_js",
        "reachable": True,
        "rate_found": False,
        "monthly_fee_found": monthly_found,
        "changed": False,
        "breakeven_impact": False,
        "hash": fetched["hash"],
        "note": "JS描画または静的HTML非掲載のため自動抽出対象外（料金変更とは誤判定せず要手動確認）",
    }
    return entry, new_snap


def audit_official_pricing_pages() -> Dict[str, Any]:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    prev_snapshots: Dict[str, Any] = {}
    if SNAPSHOTS_PATH.exists():
        prev_snapshots = json.loads(SNAPSHOTS_PATH.read_text(encoding="utf-8"))

    new_snapshots: Dict[str, Any] = dict(prev_snapshots)
    results: List[Dict[str, Any]] = []
    fee_change_alerts: List[str] = []
    manual_checks: List[str] = []
    breakeven_impact_alerts: List[str] = []

    for provider in master["providers"]:
        pid = provider["id"]
        fetched = fetch_page_with_retry(provider["official_pricing_url"])
        entry, updated_snap = classify_provider_audit(provider, fetched, prev_snapshots.get(pid))
        if updated_snap is not None:
            new_snapshots[pid] = updated_snap
        results.append(entry)

        if entry["status"] == "fee_changed_suspected":
            fee_change_alerts.append(f"{entry['name']}: {entry['note']}")
            if entry.get("breakeven_impact"):
                breakeven_impact_alerts.append(
                    f"【66万円分岐点への影響可能性】{entry['name']} の料率・月額が改定されている場合、損益分岐点および全ページ試算の再計算が必要です。"
                )
        elif entry["status"] in ("fetch_error", "manual_review_js"):
            manual_checks.append(f"{entry['name']} ({entry['status']}): {entry['note']}")

    SNAPSHOTS_PATH.write_text(json.dumps(new_snapshots, ensure_ascii=False, indent=2), encoding="utf-8")

    # Known scheduled upcoming official revision reminder & post-2027-02-01 activation check
    today_jst = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    stores_effective_date = dt.date(2027, 2, 1)
    if today_jst >= stores_effective_date:
        fee_change_alerts.append(
            "STORES 決済（スタンダードプラン）：2027年2月1日以降の料金改定が適用開始時期に入っています。"
            "data/providers.json の月額（年契約4,950円）と全ページの「2027年1月31日まで」期限注記を更新してください。"
        )
        breakeven_impact_alerts.append(
            "【STORES改定の適用開始】2027年2月1日以降のSTORES新規・更新は年契約月額4,950円（分岐点約99万円）となるため、"
            "1月31日期限注記の削除と料金マスター更新が必要です。"
        )
        scheduled_reminders = [
            "【要更新】STORES 決済の2027年2月1日料金改定が適用開始済みです。全ページの1月31日期限注記と data/providers.json を改定後基準（年契約4,950円・分岐点約99万円）へ更新してください。"
        ]
    else:
        scheduled_reminders = [
            "STORES 決済（スタンダードプラン）：公式発表により 2027年2月1日以降の新規・更新から年契約 月額3,300円→4,950円（月契約3,960円→6,930円）へ改定予定（2027年1月31日までに年契約を開始・切り替えすれば最初の1年間は月額3,300円のまま）。2027年2月1日以降は1月31日期限注記を更新し、STORES単独分岐点を約99万円へ切り替えること（PAYGATE 1.98%・月額3,300円は据え置きのためサイト基準66万円は維持）。"
        ]

    report = {
        "checked_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "master_verified_date": master.get("last_verified_date", ""),
        "fee_change_alert_count": len(fee_change_alerts),
        "breakeven_impact_count": len(breakeven_impact_alerts),
        "manual_check_count": len(manual_checks),
        "warning_count": len(fee_change_alerts) + len(manual_checks),
        "fee_change_alerts": fee_change_alerts,
        "breakeven_impact_alerts": breakeven_impact_alerts,
        "manual_checks": manual_checks,
        "scheduled_reminders": scheduled_reminders,
        "providers": results,
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    summary = audit_official_pricing_pages()
    print(json.dumps(summary, ensure_ascii=False, indent=2))

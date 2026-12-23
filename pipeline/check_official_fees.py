from __future__ import annotations

import datetime as dt
import hashlib
import html
import json
import re
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List


ROOT_DIR = Path(__file__).resolve().parent.parent
PROVIDERS_PATH = ROOT_DIR / "data" / "providers.json"
SNAPSHOTS_PATH = ROOT_DIR / "data" / "fee_snapshots.json"
REPORT_PATH = ROOT_DIR / "data" / "latest_fee_audit.json"


def strip_html_tags(raw_html: str) -> str:
    cleaned = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.DOTALL | re.IGNORECASE)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def fetch_page_text(url: str, timeout: int = 15) -> Dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; POSFeeVerifier/1.0; +https://github.com/)",
            "Accept-Language": "ja,en;q=0.8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            raw_bytes = resp.read(350_000)
            text = strip_html_tags(raw_bytes.decode("utf-8", errors="ignore"))
            digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]
            return {"ok": status == 200, "status": status, "text": text, "hash": digest, "error": None}
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        return {"ok": False, "status": 0, "text": "", "hash": "", "error": str(exc)}


def audit_official_pricing_pages() -> Dict[str, Any]:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    prev_snapshots: Dict[str, str] = {}
    if SNAPSHOTS_PATH.exists():
        prev_snapshots = json.loads(SNAPSHOTS_PATH.read_text(encoding="utf-8"))

    new_snapshots: Dict[str, str] = dict(prev_snapshots)
    results: List[Dict[str, Any]] = []
    warnings: List[str] = []

    for provider in master["providers"]:
        pid = provider["id"]
        url = provider["official_pricing_url"]
        expected_pct = f"{provider['card_fee_rate'] * 100:.2f}".rstrip("0").rstrip(".")
        fetched = fetch_page_text(url)

        if not fetched["ok"]:
            warnings.append(f"{provider['short_name']}: 公式URL取得失敗 ({fetched['error']})")
            results.append({"id": pid, "url": url, "reachable": False, "rate_found": False, "changed": False})
            continue

        rate_found = expected_pct in fetched["text"]
        changed = pid in prev_snapshots and prev_snapshots[pid] != fetched["hash"]
        new_snapshots[pid] = fetched["hash"]

        if not rate_found:
            warnings.append(
                f"{provider['short_name']}: 公式ページ内に登録料率 '{expected_pct}%' が見つかりません。料金改定の可能性があります。"
            )
        results.append(
            {
                "id": pid,
                "name": provider["short_name"],
                "url": url,
                "reachable": True,
                "rate_found": rate_found,
                "changed": changed,
                "hash": fetched["hash"],
            }
        )

    SNAPSHOTS_PATH.write_text(json.dumps(new_snapshots, ensure_ascii=False, indent=2), encoding="utf-8")
    report = {
        "checked_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "warning_count": len(warnings),
        "warnings": warnings,
        "providers": results,
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    summary = audit_official_pricing_pages()
    print(json.dumps(summary, ensure_ascii=False, indent=2))

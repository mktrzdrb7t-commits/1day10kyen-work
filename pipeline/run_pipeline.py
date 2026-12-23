from __future__ import annotations

import argparse
import copy
import datetime as dt
import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Tuple

from agents import (
    DeterministicFactGate,
    HallucinationAuditorAgent,
    LegalAndSeoGate,
    WriterAgent,
    compute_ground_truth_math,
)
from build_site import build_all
from gemini_client import GeminiClient


ROOT_DIR = Path(__file__).resolve().parent.parent
PROVIDERS_PATH = ROOT_DIR / "data" / "providers.json"
TOPICS_PATH = ROOT_DIR / "data" / "topics_queue.json"
VERIFIED_DIR = ROOT_DIR / "data" / "verified_articles"
QUARANTINE_DIR = ROOT_DIR / "data" / "quarantine_discarded"
WEEKLY_SUMMARY_PATH = ROOT_DIR / "data" / "weekly_approval_summary.md"


def load_existing_verified() -> List[Dict[str, Any]]:
    VERIFIED_DIR.mkdir(parents=True, exist_ok=True)
    return [
        json.loads(p.read_text(encoding="utf-8"))
        for p in sorted(VERIFIED_DIR.glob("*.json"))
    ]


def process_single_topic(
    topic: Dict[str, Any],
    master: Dict[str, Any],
    writer: WriterAgent,
    auditor: HallucinationAuditorAgent,
    legal_gate: LegalAndSeoGate,
    existing_articles: List[Dict[str, Any]],
    max_retries: int = 2,
) -> Tuple[bool, Dict[str, Any], List[str]]:
    """Executes Writer -> Fact-Check Auditor -> Legal/SEO Gate with up to max_retries revisions."""
    feedback: List[str] = []
    last_draft: Dict[str, Any] = {}

    for attempt in range(max_retries + 1):
        draft = writer.draft_article(topic, master, feedback_errors=feedback or None)
        # Ensure required metadata & preset attributes are always preserved from topic definition
        draft["slug"] = topic["slug"]
        draft.setdefault("title", topic["title"])
        draft.setdefault("meta_description", topic["meta_description"])
        draft.setdefault("industry_label", topic["industry_label"])
        draft["preset_sales_man"] = topic["preset_sales_man"]
        draft["preset_cashless_ratio"] = topic["preset_cashless_ratio"]
        draft["preset_current_mode"] = topic["preset_current_mode"]
        draft["preset_priority"] = topic["preset_priority"]
        last_draft = draft

        fact_ok, fact_issues = auditor.audit(draft, topic, master)
        if not fact_ok:
            feedback = [f"[裏取り監査NG (試行{attempt + 1})] {msg}" for msg in fact_issues]
            continue

        legal_ok, legal_issues = legal_gate.verify(draft, master, existing_articles)
        if not legal_ok:
            feedback = [f"[法務・品質ゲートNG (試行{attempt + 1})] {msg}" for msg in legal_issues]
            continue

        return True, draft, []

    return False, last_draft, feedback


def append_weekly_summary(passed_slugs: List[str], discarded_items: List[Tuple[str, List[str]]]) -> None:
    now_str = dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    lines = [
        f"## 自動監査実行レポート（{now_str}）\n",
        f"- **監査満点合格（公開準備完了）**: {len(passed_slugs)}件 "
        + (f"(`{', '.join(passed_slugs)}`)" if passed_slugs else "（該当なし）"),
        f"- **監査不合格・自動破棄（Fail-Closed隔離）**: {len(discarded_items)}件\n",
    ]
    for slug, reasons in discarded_items:
        lines.append(f"  - `{slug}` 破棄理由: {'; '.join(reasons)}")
    lines.append("\n---\n")

    prev = WEEKLY_SUMMARY_PATH.read_text(encoding="utf-8") if WEEKLY_SUMMARY_PATH.exists() else "# 日曜10分承認用・週次AI監査サマリー\n\n"
    WEEKLY_SUMMARY_PATH.write_text(prev + "\n".join(lines), encoding="utf-8")


def run_build_starters() -> int:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    topics_data = json.loads(TOPICS_PATH.read_text(encoding="utf-8"))

    # Starter build uses deterministic grounded generator so initial deploy requires zero API cost
    writer = WriterAgent(client=None)
    auditor = HallucinationAuditorAgent(client=None)
    legal_gate = LegalAndSeoGate(client=None)

    existing = load_existing_verified()
    passed: List[str] = []

    for topic in topics_data["topics"]:
        if topic["status"] != "starter":
            continue
        ok, draft, errors = process_single_topic(topic, master, writer, auditor, legal_gate, existing)
        if not ok:
            print(f"[ERROR] Starter topic {topic['slug']} failed audit: {errors}", file=sys.stderr)
            return 1
        out_path = VERIFIED_DIR / f"{topic['slug']}.json"
        out_path.write_text(json.dumps(draft, ensure_ascii=False, indent=2), encoding="utf-8")
        existing.append(draft)
        passed.append(topic["slug"])

    built = build_all()
    print(f"[OK] Starter pages verified & built ({len(built)} pages): {', '.join(built)}")
    return 0


def run_queue(max_topics: int) -> int:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    topics_data = json.loads(TOPICS_PATH.read_text(encoding="utf-8"))

    client = GeminiClient()
    writer = WriterAgent(client=client if client.is_configured else None)
    auditor = HallucinationAuditorAgent(client=client if client.is_configured else None)
    legal_gate = LegalAndSeoGate(client=client if client.is_configured else None)

    existing = load_existing_verified()
    passed_slugs: List[str] = []
    discarded: List[Tuple[str, List[str]]] = []
    processed = 0

    for topic in topics_data["topics"]:
        if topic["status"] != "queued":
            continue
        if processed >= max_topics:
            break
        processed += 1

        ok, draft, reasons = process_single_topic(topic, master, writer, auditor, legal_gate, existing, max_retries=2)
        if ok:
            (VERIFIED_DIR / f"{topic['slug']}.json").write_text(
                json.dumps(draft, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            topic["status"] = "published"
            existing.append(draft)
            passed_slugs.append(topic["slug"])
            print(f"[PASS] {topic['slug']} passed all 3 agent gates.")
        else:
            QUARANTINE_DIR.mkdir(parents=True, exist_ok=True)
            quarantine_file = QUARANTINE_DIR / f"{topic['slug']}_rejected.json"
            quarantine_file.write_text(
                json.dumps({"draft": draft, "rejection_reasons": reasons}, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            topic["status"] = "quarantined"
            discarded.append((topic["slug"], reasons))
            print(f"[DISCARDED] {topic['slug']} quarantined after retries: {reasons}")

    TOPICS_PATH.write_text(json.dumps(topics_data, ensure_ascii=False, indent=2), encoding="utf-8")
    build_all()
    append_weekly_summary(passed_slugs, discarded)
    return 0


def run_self_test() -> int:
    """Adversarial self-test proving that hallucinated fees, fake URLs, and illegal hype are blocked."""
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    topics_data = json.loads(TOPICS_PATH.read_text(encoding="utf-8"))
    sample_topic = topics_data["topics"][0]
    math_truth = compute_ground_truth_math(sample_topic, master)
    clean_draft = WriterAgent.generate_deterministic_draft(sample_topic, master, math_truth)
    legal_gate = LegalAndSeoGate(client=None)

    # Test 1: Clean draft must PASS both gates
    ok1, err1 = DeterministicFactGate.verify(clean_draft, sample_topic, master)
    ok1_legal, err1_legal = legal_gate.verify(clean_draft, master, [])
    assert ok1 and ok1_legal, f"Clean draft unexpectedly failed: {err1} / {err1_legal}"
    print("  [TEST 1 PASS] 正常な一次情報準拠ドラフト：裏取り監査・法務ゲートともに合格")

    # Test 2: Inject hallucinated fee percentage (1.45%) -> must be BLOCKED
    bad_fee_draft = copy.deepcopy(clean_draft)
    bad_fee_draft["sections"][0]["body"] += " 今なら特別キャンペーンで手数料1.45%になります。"
    ok2, err2 = DeterministicFactGate.verify(bad_fee_draft, sample_topic, master)
    assert not ok2 and any("1.45%" in e for e in err2), "Hallucinated 1.45% rate was not caught!"
    print(f"  [TEST 2 PASS] 捏造された手数料率（1.45%）の検知・ブロック成功 -> {err2[0]}")

    # Test 3: Inject fabricated URL -> must be BLOCKED
    bad_url_draft = copy.deepcopy(clean_draft)
    bad_url_draft["citations"].append({"claim": "架空の補助金データ", "source_url": "https://fake-subsidy.example.jp/2026"})
    ok3, err3 = DeterministicFactGate.verify(bad_url_draft, sample_topic, master)
    assert not ok3, "Fabricated URL was not blocked!"
    print(f"  [TEST 3 PASS] 架空の捏造URLの検知・ブロック成功 -> {err3[0]}")

    # Test 4: Inject 景品表示法 violation ("絶対得する" / "必ず審査に通る") -> must be BLOCKED
    bad_legal_draft = copy.deepcopy(clean_draft)
    bad_legal_draft["sections"][1]["body"] += " このプランなら絶対得するうえ、必ず審査に通るので安心です。"
    ok4, err4 = legal_gate.verify(bad_legal_draft, master, [])
    assert not ok4 and len(err4) >= 2, "Illegal hype phrases were not blocked!"
    print(f"  [TEST 4 PASS] 景品表示法NG表現（誇大断定）の検知・ブロック成功 -> {err4[0]}")

    # Test 5: Inject duplicate article -> must be BLOCKED
    dup_draft = copy.deepcopy(clean_draft)
    dup_draft["slug"] = "another-duplicate-slug"
    ok5, err5 = legal_gate.verify(dup_draft, master, [clean_draft])
    assert not ok5, "Duplicate content was not blocked!"
    print(f"  [TEST 5 PASS] 重複ページ（Googleスパム防止）の検知・ブロック成功 -> {err5[0]}")

    print("[ALL SELF-TESTS PASSED] 3役分離ゲートがすべての異常パターンを正常に遮断しました。")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="POS/Cashless Break-Even 3-Agent Editorial Pipeline")
    parser.add_argument("--build-starters", action="store_true", help="Build initial verified starter pages")
    parser.add_argument("--run-queue", action="store_true", help="Process queued topics through 3-agent audit")
    parser.add_argument("--max-topics", type=int, default=1, help="Max queued topics per nightly run (default: 1)")
    parser.add_argument("--self-test", action="store_true", help="Run adversarial hallucination & legal gate tests")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()
    if args.build_starters:
        return run_build_starters()
    if args.run_queue:
        return run_queue(args.max_topics)

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

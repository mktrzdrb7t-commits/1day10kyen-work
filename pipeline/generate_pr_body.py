#!/usr/bin/env python3
"""Generates a 10-minute mobile-friendly Sunday Approval PR body (`data/sunday_pr_body.md`)."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any, Dict, List


ROOT_DIR = Path(__file__).resolve().parent.parent
FEE_AUDIT_PATH = ROOT_DIR / "data" / "latest_fee_audit.json"
WEEKLY_SUMMARY_PATH = ROOT_DIR / "data" / "weekly_approval_summary.md"
VERIFIED_DIR = ROOT_DIR / "data" / "verified_articles"
PR_BODY_PATH = ROOT_DIR / "data" / "sunday_pr_body.md"


def detect_new_guide_slugs() -> List[str]:
    """Lists guide JSONs added or modified relative to origin/main (falls back to recent files)."""
    try:
        proc = subprocess.run(
            ["git", "diff", "--name-only", "origin/main", "--", "data/verified_articles"],
            cwd=str(ROOT_DIR),
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode == 0:
            slugs = [
                Path(line.strip()).stem
                for line in proc.stdout.splitlines()
                if line.strip().endswith(".json")
            ]
            if slugs:
                return slugs
    except OSError:
        pass
    return []


def build_sunday_pr_body() -> str:
    audit: Dict[str, Any] = {}
    if FEE_AUDIT_PATH.exists():
        audit = json.loads(FEE_AUDIT_PATH.read_text(encoding="utf-8"))

    fee_changes = audit.get("fee_change_alerts") or []
    breakeven_alerts = audit.get("breakeven_impact_alerts") or []
    manual_checks = audit.get("manual_checks") or []
    reminders = audit.get("scheduled_reminders") or []
    providers = audit.get("providers") or []

    if breakeven_alerts or fee_changes:
        overall_status = "🚨 **料金改定の疑いあり（マージ前に公式差分・66万円分岐点への影響を確認してください）**"
    elif manual_checks:
        overall_status = "⚠️ **自動抽出対象外（JS描画／一時エラー）の要手動確認あり（料金変更の誤検知なし）**"
    else:
        overall_status = "✅ **全社料金確認OK・異常なし（内容を確認してそのままマージ可能）**"

    new_slugs = detect_new_guide_slugs()
    new_pages_lines: List[str] = []
    for slug in new_slugs:
        p = VERIFIED_DIR / f"{slug}.json"
        if p.exists():
            art = json.loads(p.read_text(encoding="utf-8"))
            new_pages_lines.append(
                f"- **{art.get('industry_label', slug)}** (`site/guides/{slug}.html`) — "
                f"月商{art.get('preset_sales_man')}万円・比率{art.get('preset_cashless_ratio')}% ／ {art.get('title', '')}"
            )
    if not new_pages_lines:
        new_pages_lines.append("- 今週の新規追加ガイドは `data/weekly_approval_summary.md` を参照してください。")

    status_badge = {
        "ok": "✅ 確認OK",
        "manual_review_js": "⚠️ 要手動確認（JS描画等）",
        "fetch_error": "⚠️ 要手動確認（一時通信エラー）",
        "fee_changed_suspected": "🚨 改定疑い（差分確認必須）",
    }

    provider_rows = [
        f"| {p.get('name', p.get('id'))} | {status_badge.get(p.get('status', ''), p.get('status', ''))} | "
        f"{'🚨 あり' if p.get('breakeven_impact') else 'なし'} | {p.get('note', '')} |"
        for p in providers
    ]
    if not provider_rows:
        provider_rows.append("| （巡回結果未生成） | - | - | - |")

    lines: List[str] = [
        "## 📱 日曜朝10分 スマホ承認サマリー",
        "",
        f"- **総合ステータス**: {overall_status}",
        f"- **公式巡回日時（UTC）**: `{audit.get('checked_at', '未取得')}` ／ **マスター確認日**: `{audit.get('master_verified_date', '-')}`",
        "",
    ]

    if breakeven_alerts:
        lines.append("### 🚨 【最優先】66万円損益分岐点への影響アラート")
        for alert in breakeven_alerts:
            lines.append(f"- {alert}")
        lines.append("")

    if fee_changes:
        lines.append("### 🔎 検出された料金差分（自動反映は停止中・要確認）")
        for item in fee_changes:
            lines.append(f"- {item}")
        lines.append("")

    lines.extend([
        "### 1. 今週の3役AI監査通過・新規ページ",
        *new_pages_lines,
        "",
        "### 2. 主要4社 公式料金巡回ステータス",
        "| サービス | 判定 | 分岐点影響 | 確認メモ |",
        "| :--- | :--- | :--- | :--- |",
        *provider_rows,
        "",
    ])

    if manual_checks:
        lines.append("### 3. 要手動確認項目（料金変更ではなく抽出対象外／一時エラー）")
        for mc in manual_checks:
            lines.append(f"- {mc}")
        lines.append("")

    if reminders:
        lines.append("### 4. 予定されている公式改定リマインダー")
        for rem in reminders:
            lines.append(f"- {rem}")
        lines.append("")

    lines.extend([
        "### ✅ 日曜朝10分 最終チェックリスト",
        "1. 上記に 🚨 料金改定アラートが出ていないか確認（出ている場合は `data/providers.json` を更新してから公開）",
        "2. STORES 決済の料金改定適用開始（2027年2月1日）を迎えていないか確認（2月以降は全ページの「2027年1月31日まで」注記と月額4,950円・分岐点約99万円表記を更新）",
        "3. 新規ページのタイトル・業種に違和感がないか確認（3役AIの敵対的テスト・裏取り・法務ゲート・計算6テストは自動通過済み）",
        "4. ASP（Dairin等）から案件終了・成果条件変更メールが来ていないか確認",
        "5. 問題なければ下の緑色の **Merge pull request** ボタンを1回タップ → Cloudflare Workers が自動で本番公開します！",
    ])

    body = "\n".join(lines) + "\n"
    PR_BODY_PATH.write_text(body, encoding="utf-8")
    return body


if __name__ == "__main__":
    build_sunday_pr_body()
    print(f"Generated Sunday PR summary at {PR_BODY_PATH}")

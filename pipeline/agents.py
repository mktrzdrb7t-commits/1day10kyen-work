from __future__ import annotations

import difflib
import json
import re
from typing import Any, Dict, List, Optional, Tuple

from gemini_client import GeminiClient


def compute_ground_truth_math(topic: Dict[str, Any], master: Dict[str, Any]) -> Dict[str, Any]:
    """Calculates all financial figures in Python first so LLMs never do mental arithmetic."""
    sales_man = int(topic["preset_sales_man"])
    ratio_pct = int(topic["preset_cashless_ratio"])
    monthly_card_yen = int(round(sales_man * 10000 * (ratio_pct / 100.0)))
    annual_card_yen = monthly_card_yen * 12
    breakeven_yen = int(master["breakeven_monthly_card_yen"])
    above_breakeven = monthly_card_yen >= breakeven_yen

    provider_costs: Dict[str, Dict[str, Any]] = {}
    for p in master["providers"]:
        annual_cost = int(round(annual_card_yen * p["card_fee_rate"] + p["monthly_fee_yen"] * 12))
        provider_costs[p["id"]] = {
            "name": p["name"],
            "short_name": p["short_name"],
            "monthly_fee_yen": p["monthly_fee_yen"],
            "card_fee_rate_pct": f"{p['card_fee_rate'] * 100:.2f}%",
            "annual_cost_yen": annual_cost,
            "official_pricing_url": p["official_pricing_url"],
        }

    legacy_324_annual = int(round(annual_card_yen * 0.0324))
    best_annual = min(item["annual_cost_yen"] for item in provider_costs.values())
    free_tier_annual = int(round(annual_card_yen * 0.0248))
    paid_tier_annual = int(round(annual_card_yen * 0.0198 + 3300 * 12))

    return {
        "sales_man": sales_man,
        "ratio_pct": ratio_pct,
        "monthly_card_man": int(round(monthly_card_yen / 10000)),
        "monthly_card_yen": monthly_card_yen,
        "annual_card_yen": annual_card_yen,
        "breakeven_yen": breakeven_yen,
        "above_breakeven": above_breakeven,
        "tier_diff_annual_yen": abs(free_tier_annual - paid_tier_annual),
        "legacy_324_annual_yen": legacy_324_annual,
        "max_savings_from_324_yen": max(0, legacy_324_annual - best_annual),
        "provider_costs": provider_costs,
    }


class WriterAgent:
    """Agent 1: Drafts structured industry guide JSON strictly grounded on master data + Python math."""

    SYSTEM_PROMPT = (
        "あなたは店舗DX・決済コスト分析の専門ライターです。\n"
        "厳守ルール:\n"
        "1. 手数料率・月額固定費・年間負担額の数値は、必ず入力された GROUND_TRUTH_JSON の値のみを使用してください。\n"
        "2. 小数点を含む手数料率（%）は 1.98%、2.48%、2.50%（または2.5%）、3.24%、3.25%、3.74%、差分の 0.50%（または0.5%）以外を絶対に記載しないでください。\n"
        "3. citations の source_url には、必ず対象トピックの primary_sources に含まれるURLを一字一句そのまま記載してください。\n"
        "4. 『絶対得する』『必ず審査に通る』『業界最安保証』等の断定・誇大表現は景品表示法遵守のため一切使用禁止です。\n"
        "5. 指定されたJSONスキーマのみで出力してください。"
    )

    def __init__(self, client: Optional[GeminiClient] = None) -> None:
        self.client = client

    def draft_article(
        self,
        topic: Dict[str, Any],
        master: Dict[str, Any],
        feedback_errors: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        math_truth = compute_ground_truth_math(topic, master)
        if self.client and self.client.is_configured:
            prompt = self._build_llm_prompt(topic, master, math_truth, feedback_errors)
            return self.client.generate_json(self.SYSTEM_PROMPT, prompt, temperature=0.25)
        return self.generate_deterministic_draft(topic, master, math_truth)

    def _build_llm_prompt(
        self,
        topic: Dict[str, Any],
        master: Dict[str, Any],
        math_truth: Dict[str, Any],
        feedback_errors: Optional[List[str]],
    ) -> str:
        feedback_block = ""
        if feedback_errors:
            joined = "\n".join(f"- {err}" for err in feedback_errors)
            feedback_block = f"\n【前回ドラフトの監査不合格理由（必ずすべて修正すること）】\n{joined}\n"

        schema_hint = {
            "slug": topic["slug"],
            "title": topic["title"],
            "meta_description": topic["meta_description"],
            "industry_label": topic["industry_label"],
            "summary_points": ["要点1", "要点2", "要点3"],
            "sections": [
                {"heading": "見出し1", "body": "本文（GROUND_TRUTH_JSONの数値のみ使用）"},
                {"heading": "見出し2", "body": "本文"},
            ],
            "faqs": [
                {"question": "質問1", "answer": "回答1"},
                {"question": "質問2", "answer": "回答2"},
            ],
            "citations": [
                {"claim": "引用した数値主張", "source_url": "公式URL"}
            ],
        }
        excluded_keys = {
            "affiliate_url",
            "affiliate_status",
            "conversion_point",
            "cta_label",
            "cta_microcopy",
            "sub_actions",
        }
        providers_for_llm = [
            {k: v for k, v in p.items() if k not in excluded_keys}
            for p in master["providers"]
        ]
        return (
            f"{feedback_block}\n"
            f"【対象トピック】\n{json.dumps(topic, ensure_ascii=False, indent=2)}\n\n"
            f"【単一料金マスター】\n{json.dumps(providers_for_llm, ensure_ascii=False, indent=2)}\n\n"
            f"【GROUND_TRUTH_JSON（計算済み確定数値）】\n{json.dumps(math_truth, ensure_ascii=False, indent=2)}\n\n"
            f"【出力JSON形式】\n{json.dumps(schema_hint, ensure_ascii=False, indent=2)}"
        )

    @staticmethod
    def generate_deterministic_draft(
        topic: Dict[str, Any],
        master: Dict[str, Any],
        math_truth: Dict[str, Any],
    ) -> Dict[str, Any]:
        """100% grounded deterministic draft generator used for starter pages and offline verification."""
        ind = topic["industry_label"]
        sales = math_truth["sales_man"]
        ratio = math_truth["ratio_pct"]
        m_card = math_truth["monthly_card_man"]
        tier_diff = f"{math_truth['tier_diff_annual_yen']:,}円"
        save_324 = f"{math_truth['max_savings_from_324_yen']:,}円"
        pc = math_truth["provider_costs"]
        priority = topic.get("preset_priority", "cost")
        is_opening = str(topic.get("preset_current_mode", "0")) == "0"

        if math_truth["above_breakeven"]:
            verdict_summary = (
                f"月商{sales}万円・キャッシュレス比率{ratio}%（月間決済額 約{m_card}万円）の{ind}では、"
                f"損益分岐ラインの月66万円を超えているため、月額3,300円の1.98%プラン（スマレジ・PAYGATEやSTORES 決済スタンダードプラン）を選ぶ方が、"
                f"月額0円プラン（2.48%）より年間約{tier_diff}実質負担を抑えられる試算になります。"
            )
        else:
            verdict_summary = (
                f"月商{sales}万円・キャッシュレス比率{ratio}%（月間決済額 約{m_card}万円）の{ind}では、"
                f"月間カード決済額が損益分岐ラインの66万円未満となるため、月額固定費0円のAirペイ（2.48%ディスカウント適用時）やSquare（2.50%中小条件適用時）から始める方が、"
                f"月額3,300円プランより年間約{tier_diff}固定費負担を抑えられる試算になります。"
            )

        if is_opening:
            operational_heading = f"{ind}の新規開業時に押さえるべき端末選びと審査スケジュール"
            operational_body = (
                f"新規開業時は店舗内装やメニュー準備と並行して決済審査を進める必要があり、オープン日に端末が間に合わない事態は避けなければなりません。"
                f"まずオンライン登録だけで最短当日からスマホタッチ決済・カード決済に対応できるSquare（初期・月額0円）を開業前に確保し、"
                f"並行してQR・交通系電子マネーまで幅広くカバーできるAirペイの端末無償キャンペーンを申し込む二段構えが小規模開業の定石です。"
                f"開業後に売上が伸びて月間カード決済額が66万円を超えた段階で、1.98%プランへの移行を再試算してください。"
            )
        elif priority == "cashflow":
            operational_heading = f"高額決済が多い{ind}における入金サイクルと資金繰り対策"
            operational_body = (
                f"自由診療や回数券・コース契約など1回あたりの決済単価が数万円に及ぶ{ind}では、手数料率の低さだけでなく売上の入金スピードが運転資金の安定に直結します。"
                f"旧来の3.24%契約から1.98%プラン（スマレジ・PAYGATEやSTORES 決済スタンダード）へ切り替えると年間最大約{save_324}の手数料削減が見込めますが、"
                f"月初の仕入れや人件費支払いに備えて最短翌営業日入金（振込手数料0円）のSquareをサブ端末として併用し、高額決済時のキャッシュフローを平準化する運用も有効です。"
            )
        else:
            operational_heading = f"リピート客単価が高い{ind}でのPOSレジ連携と会計オペレーション効率化"
            operational_body = (
                f"カット＋カラーやトリートメント等で客単価が8,000円〜15,000円になりやすい{ind}では、売上の大半がクレジットカードやタッチ決済に集中します。"
                f"レジ締め作業や顧客ごとの施術履歴管理まで効率化したい場合は高機能POSと連動するスマレジ・PAYGATE（1.98%〜）、"
                f"サロン専売品のオンライン販売や予約管理と連携させたい場合はSTORES 決済（スタンダード1.98%・端末無償）を中心に比較し、"
                f"万一の通信障害や審査期間対策として月額0円のSquareまたはAirペイを予備確保しておくと現場が止まりません。"
            )

        return {
            "slug": topic["slug"],
            "title": topic["title"],
            "meta_description": topic["meta_description"],
            "industry_label": ind,
            "preset_sales_man": sales,
            "preset_cashless_ratio": ratio,
            "preset_current_mode": topic["preset_current_mode"],
            "preset_priority": topic["preset_priority"],
            "summary_points": [
                f"{ind}（月商{sales}万円・キャッシュレス比率{ratio}%想定）の月間カード決済額は約{m_card}万円です。",
                verdict_summary,
                (
                    "新規開業フェーズでは初期費用・月額0円プランで固定費リスクをゼロにし、月66万円到達時に見直す手順が堅実です。"
                    if is_opening
                    else f"旧来の3.24%契約を利用中の店舗が見直した場合、条件適用で年間最大約{save_324}のコスト改善余地があります（適用条件は各公式サイト要確認）。"
                ),
            ],
            "sections": [
                {
                    "heading": f"{ind}における損益分岐ライン（月66万円）の判定結果",
                    "body": verdict_summary,
                },
                {
                    "heading": f"月商{sales}万円モデルでの主要4社・年間実質コスト試算内訳",
                    "body": (
                        f"年間キャッシュレス決済額 {math_truth['annual_card_yen']:,}円（月約{m_card}万円）を基準とした年間負担目安（手数料＋月額固定費）は、"
                        f"スマレジ・PAYGATEが約{pc['smaregi_paygate']['annual_cost_yen']:,}円、"
                        f"STORES 決済（スタンダード）が約{pc['stores_standard']['annual_cost_yen']:,}円、"
                        f"Airペイが約{pc['airpay']['annual_cost_yen']:,}円、"
                        f"Squareが約{pc['square']['annual_cost_yen']:,}円です。"
                        f"ページ上部のシミュレーターで貴店の実際の月商やキャッシュレス比率にスライダーを合わせると、リアルタイムで順位と差額が再計算されます。"
                    ),
                },
                {
                    "heading": operational_heading,
                    "body": operational_body,
                },
            ],
            "faqs": [
                {
                    "question": f"{ind}でも中小事業者向けプラン（1.98%や2.48%〜2.50%）の対象になりますか？",
                    "answer": "中小企業庁の中小企業定義や年間キャッシュレス決済高（例：Squareは年間3,000万円未満など）、新規導入条件等を満たす店舗が対象となります。上場企業やフランチャイズ一部形態など対象外条件があるため、必ず各公式サイトの適用要件をご確認ください。",
                },
                {
                    "question": "決済端末代や振込手数料も含めて比較するにはどうすればよいですか？",
                    "answer": "AirペイやSquareは振込手数料0円、STORES 決済はスタンダードプラン（月額3,300円）で端末無償・入金10万円以上で振込手数料0円、スマレジ・PAYGATEはキャンペーン適用でマルチ端末0円条件があります。最新のキャンペーン実施状況は各社の公式資料にてご確認ください。",
                },
            ],
            "citations": [
                {"claim": "スマレジ・PAYGATE 中小事業者プラン 1.98%〜 / 月額3,300円", "source_url": "https://smaregi.jp/payment/"},
                {"claim": "STORES 決済 スタンダードプラン 月額3,300円 / Visa・Master 1.98%", "source_url": "https://stores.jp/payments"},
                {"claim": "Airペイ ディスカウントプログラム 2.48%（通常3.24%）/ 月額0円", "source_url": "https://airregi.jp/payment/"},
                {"claim": "Square 中小事業者向け決済手数料 2.50%（通常3.25%）/ 月額0円", "source_url": "https://squareup.com/jp/ja/payments"},
            ],
        }


class DeterministicFactGate:
    """Gate 2A: Programmatic zero-tolerance check on fee percentages and official URLs."""

    @staticmethod
    def verify(draft: Dict[str, Any], topic: Dict[str, Any], master: Dict[str, Any]) -> Tuple[bool, List[str]]:
        errors: List[str] = []

        allowed_urls = {p["official_pricing_url"] for p in master["providers"]}
        allowed_urls.update(topic.get("primary_sources", []))

        citations = draft.get("citations") or []
        if not citations:
            errors.append("根拠URL（citations）が1件も添付されていません。")
        for c in citations:
            url = c.get("source_url", "")
            if url not in allowed_urls:
                errors.append(f"未承認または存在しない参照URLが含まれています: {url}")

        # Allowlisted percentages: official rates + difference (0.5/0.50) + percentages explicitly defined in topic input
        allowed_pcts = {
            "0%",
            "1.98%",
            "2.48%",
            "2.50%",
            "2.5%",
            "3.24%",
            "3.25%",
            "3.74%",
            "0.50%",
            "0.5%",
            f"{int(topic['preset_cashless_ratio'])}%",
            f"{topic['preset_current_mode']}%",
        }
        allowed_pcts.update(re.findall(r"\d+(?:\.\d+)?%", json.dumps(topic, ensure_ascii=False)))
        for p in master["providers"]:
            allowed_pcts.add(f"{p['card_fee_rate'] * 100:.2f}%")
            allowed_pcts.add(f"{p['standard_card_fee_rate'] * 100:.2f}%")

        full_text = json.dumps(draft, ensure_ascii=False)
        found_pcts = set(re.findall(r"\d+(?:\.\d+)?%", full_text))
        for pct in sorted(found_pcts):
            if pct in allowed_pcts:
                continue
            # Round integer percentages >= 10% (e.g. "60%", "70%", "10%") represent customer cashless ratio or tax,
            # whereas payment fee rates are decimal percentages (e.g. "1.45%") or single-digit rates ("1%", "2%").
            if re.fullmatch(r"[1-9]\d%", pct):
                continue
            errors.append(
                f"料金マスターに存在しない未承認のパーセンテージ表記 '{pct}' が検出されました（ハルシネーション防止ゲート作動）。"
            )

        return (len(errors) == 0, errors)


class HallucinationAuditorAgent:
    """Agent 2B: Adversarial LLM fact-checker operating in an isolated context at temperature=0.0."""

    SYSTEM_PROMPT = (
        "あなたは冷徹なファクトチェック監査官AIです。執筆AIとは完全に独立しています。\n"
        "渡された DRAFT_JSON のすべての数値・手数料率・月額費用・入金条件を、"
        "MASTER_PROVIDERS および GROUND_TRUTH_JSON と1つずつ照合してください。\n"
        "1箇所でも根拠のない数値・誤計算・誇張・事実誤認があれば passed を false にし、"
        "具体的な修正指示を issues 配列に列挙してください。\n"
        "出力形式: {\"passed\": true/false, \"issues\": [\"指摘1\"]}"
    )

    def __init__(self, client: Optional[GeminiClient] = None) -> None:
        self.client = client

    def audit(
        self,
        draft: Dict[str, Any],
        topic: Dict[str, Any],
        master: Dict[str, Any],
    ) -> Tuple[bool, List[str]]:
        det_ok, det_errors = DeterministicFactGate.verify(draft, topic, master)
        if not det_ok:
            return False, det_errors

        if self.client and self.client.is_configured:
            math_truth = compute_ground_truth_math(topic, master)
            providers_for_llm = [
                {k: v for k, v in p.items() if k not in ("affiliate_url", "sub_actions")}
                for p in master["providers"]
            ]
            prompt = (
                f"【MASTER_PROVIDERS】\n{json.dumps(providers_for_llm, ensure_ascii=False, indent=2)}\n\n"
                f"【GROUND_TRUTH_JSON】\n{json.dumps(math_truth, ensure_ascii=False, indent=2)}\n\n"
                f"【DRAFT_JSON】\n{json.dumps(draft, ensure_ascii=False, indent=2)}"
            )
            res = self.client.generate_json(self.SYSTEM_PROMPT, prompt, temperature=0.0)
            passed = bool(res.get("passed", False))
            issues = [str(x) for x in (res.get("issues") or [])]
            return passed, issues

        return True, []


class LegalAndSeoGate:
    """Agent 3: Compliance gate enforcing 景品表示法 (anti-hype / stealth marketing) and anti-duplication."""

    HYPE_PATTERNS = [
        r"絶対(?:に)?(?:得|安|通る|おすすめ)",
        r"必ず(?:審査に通る|儲かる|得する|安くなる)",
        r"100%(?:審査|通る|安い|得)",
        r"業界最安保証",
        r"日本一安い",
        r"無条件で(?:無料|0円|1\.98%)",
        r"誰でも確実に",
    ]

    SYSTEM_PROMPT = (
        "あなたは日本の景品表示法（ステマ規制・優良誤認・有利誤認防止）およびGoogle検索品質ガイドラインの法務監査AIです。\n"
        "DRAFT_JSON に断定的誇大広告、他社への不当な誹謗中傷、適用条件の隠蔽がないか厳格に審査してください。\n"
        "少しでも違反リスクがあれば passed を false にし、issues に理由を記載してください。\n"
        "出力形式: {\"passed\": true/false, \"issues\": [\"指摘1\"]}"
    )

    def __init__(self, client: Optional[GeminiClient] = None) -> None:
        self.client = client

    def verify(
        self,
        draft: Dict[str, Any],
        master: Dict[str, Any],
        existing_articles: List[Dict[str, Any]],
    ) -> Tuple[bool, List[str]]:
        errors: List[str] = []
        full_text = json.dumps(draft, ensure_ascii=False)

        for phrase in master.get("compliance_rules", {}).get("prohibited_phrases", []):
            if phrase in full_text:
                errors.append(f"景品表示法リスク（禁止表現辞書一致）: '{phrase}' が含まれています。")

        for pat in self.HYPE_PATTERNS:
            match = re.search(pat, full_text)
            if match:
                errors.append(f"景品表示法リスク（断定・誇大表現パターン検出）: '{match.group(0)}'")

        # Check required structural fields
        if len(draft.get("sections") or []) < 2:
            errors.append("記事セクション数が不足しています（最低2セクション必要）。")
        if len(draft.get("faqs") or []) < 2:
            errors.append("構造化FAQが不足しています（最低2問必要）。")

        # Anti-cannibalization / duplicate content check against already published articles
        candidate_body = " ".join(s.get("body", "") for s in draft.get("sections", []))
        for existing in existing_articles:
            if existing.get("slug") == draft.get("slug"):
                continue
            existing_body = " ".join(s.get("body", "") for s in existing.get("sections", []))
            if existing_body:
                ratio = difflib.SequenceMatcher(None, candidate_body, existing_body).ratio()
                if ratio > 0.86:
                    errors.append(
                        f"既存ページ '{existing.get('slug')}' と本文類似度が高すぎます ({ratio:.0%})。Google重複スパム防止のため却下。"
                    )

        if errors:
            return False, errors

        if self.client and self.client.is_configured:
            res = self.client.generate_json(self.SYSTEM_PROMPT, full_text, temperature=0.0)
            return bool(res.get("passed", False)), [str(x) for x in (res.get("issues") or [])]

        return True, []

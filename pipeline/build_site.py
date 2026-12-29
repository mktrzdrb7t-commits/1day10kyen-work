from __future__ import annotations

import hashlib
import html
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple


ROOT_DIR = Path(__file__).resolve().parent.parent
PROVIDERS_PATH = ROOT_DIR / "data" / "providers.json"
VERIFIED_DIR = ROOT_DIR / "data" / "verified_articles"
CURATED_TOPICS_PATH = ROOT_DIR / "data" / "curated_topic_pages.json"
SITE_DIR = ROOT_DIR / "site"
GUIDES_DIR = SITE_DIR / "guides"
TOPICS_DIR = SITE_DIR / "topics"
BASE_URL = "https://tenpo-pos-simulator.horie-ya-sukagawa.workers.dev"


def esc(text: Any) -> str:
    return html.escape(str(text), quote=True)


def classify_industry_category(article: Dict[str, Any]) -> Tuple[str, str]:
    hay = f"{article.get('slug', '')} {article.get('industry_label', '')} {article.get('title', '')}"
    if any(k in hay for k in ("美容", "ヘア", "サロン", "ネイル", "まつ", "エステ", "理容")):
        return "salon", "美容・サロン"
    if any(k in hay for k in ("カフェ", "喫茶", "ベーカリー")):
        return "cafe", "カフェ・飲食"
    if any(k in hay for k in ("飲食", "居酒屋", "レストラン", "バー", "ラーメン", "焼肉")):
        return "izakaya", "飲食・居酒屋"
    if any(k in hay for k in ("歯科", "クリニック", "医院", "整体", "整骨", "薬局", "動物病院", "医療")):
        return "dental", "医療・クリニック"
    return "other", "小売・店舗"


def select_hero_illustration(article: Dict[str, Any], rel_prefix: str = "..") -> Tuple[str, str]:
    cat_key, _ = classify_industry_category(article)
    mapping = {
        "dental": (
            f"{rel_prefix}/assets/img/dental.webp",
            "歯科医院・クリニックの受付でカード決済を行っているイメージイラスト",
        ),
        "salon": (
            f"{rel_prefix}/assets/img/salon.webp",
            "美容室・サロンのレジでお客様がカード決済をしているイメージイラスト",
        ),
        "izakaya": (
            f"{rel_prefix}/assets/img/izakaya.webp",
            "居酒屋・飲食店のレジ前でお客様がカード決済をしているイメージイラスト",
        ),
        "cafe": (
            f"{rel_prefix}/assets/img/cafe.webp",
            "カフェのカウンターでお客様がカード決済をしているイメージイラスト",
        ),
    }
    return mapping.get(
        cat_key,
        (
            f"{rel_prefix}/assets/img/hero.webp",
            "店舗オーナーがタブレットPOSレジの前でお客様のカード決済を受けているイメージイラスト",
        ),
    )


def compute_asset_version() -> str:
    h = hashlib.sha256()
    for name in ("styles.css", "providers-data.js", "simulator.js", "traced-home.css", "traced-home.js"):
        p = SITE_DIR / "assets" / name
        if p.exists():
            h.update(p.read_bytes())
    return h.hexdigest()[:8]


def sync_providers_js(master: Dict[str, Any]) -> None:
    target = SITE_DIR / "assets" / "providers-data.js"
    js_payload = (
        "/* Auto-generated from data/providers.json by pipeline/build_site.py */\n"
        "window.POS_SIMULATOR_DATA = "
        + json.dumps(master, ensure_ascii=False, indent=2)
        + ";\n"
    )
    target.write_text(js_payload, encoding="utf-8")


def build_analytics_head_snippet(master: Dict[str, Any]) -> str:
    analytics = master.get("analytics") or {}
    snippets: List[str] = []
    ga4_id = str(analytics.get("ga4_measurement_id") or "").strip()
    if re.fullmatch(r"G-[A-Z0-9]{6,16}", ga4_id):
        snippets.append(
            f'  <script async src="https://www.googletagmanager.com/gtag/js?id={esc(ga4_id)}"></script>\n'
            f"  <script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}"
            f"gtag('js',new Date());gtag('config','{esc(ga4_id)}',{{send_page_view:true}});</script>"
        )
    cf_token = str(analytics.get("cloudflare_beacon_token") or "").strip()
    if re.fullmatch(r"[a-f0-9]{32}", cf_token):
        snippets.append(
            f'  <script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
            f'data-cf-beacon=\'{{"token": "{esc(cf_token)}"}}\'></script>'
        )
    return ("\n" + "\n".join(snippets)) if snippets else ""


def render_traced_header(master: Dict[str, Any], rel_prefix: str = "..", cta_href: str = "#simulator") -> str:
    verified_date = esc(master["last_verified_date"])
    return f"""<header>
  <div class="wrap hbar">
    <a class="logo" href="{rel_prefix}/index.html">店舗DX損益ラボ<span>キャッシュレス決済・POSレジ 損益分岐シミュレーター</span></a>
    <span class="pr-badge">PR・広告を含みます</span>
    <div class="spacer"></div>
    <span class="hdate">料金確認日：<span class="tabular" id="verified-date">{verified_date}</span></span>
    <a class="btn btn-primary hbtn" href="{cta_href}">30秒診断</a>
  </div>
</header>"""


def render_traced_simulator_card(
    preset_amount: int,
    preset_industry: str = "",
    preset_rate: str = "",
    rel_prefix: str = "..",
) -> str:
    rate_val = preset_rate if preset_rate and preset_rate != "0" else ""
    return f"""    <div class="sim-card" id="simulator"
      data-preset-amount="{int(preset_amount)}"
      data-preset-industry="{esc(preset_industry)}"
      data-preset-rate="{esc(rate_val)}"
      data-asset-prefix="{esc(rel_prefix)}">
      <h2>月のカード決済額はいくらですか？</h2>
      <p class="small">主要カード（Visa／Mastercard等）の月間決済額を入れてください。</p>
      <div class="amount-row">
        <input id="amount" type="number" inputmode="numeric" min="0" max="10000000" step="10000" value="{int(preset_amount)}" aria-label="月のカード決済額（円）">
        <span class="unit">円／月</span>
      </div>
      <div class="amount-man" id="amount-man"></div>
      <input id="slider" type="range" min="100000" max="3000000" step="10000" value="{min(3000000, max(100000, int(preset_amount)))}" aria-label="月のカード決済額スライダー">
      <div class="range-labels"><span>10万円</span><span>300万円</span></div>
      <div class="chips" id="chips" role="group" aria-label="金額チップ"></div>
      <div class="optional">
        <p>結果をより正確にする（任意）</p>
        <div class="opt-grid">
          <label class="f">業種
            <select id="industry">
              <option value="">選択しない</option>
              <option value="dental">歯科</option>
              <option value="salon">美容室</option>
              <option value="izakaya">居酒屋</option>
              <option value="cafe">カフェ</option>
              <option value="other">その他</option>
            </select>
          </label>
          <label class="f">現在の手数料率（%）
            <input id="current-rate" type="number" inputmode="decimal" min="0" max="10" step="0.01" placeholder="例：3.24" value="{esc(rate_val)}">
          </label>
        </div>
      </div>
      <button class="btn btn-primary" id="diagnose" type="button">無料で年間差額を診断する →</button>
      <p class="micro">30秒／登録不要／電話番号・メールアドレス不要</p>
    </div>"""


def render_shared_sim_sections(master: Dict[str, Any]) -> str:
    verified_date = esc(master["last_verified_date"])
    return f"""<!-- 結論3カード -->
<section style="padding-top:8px">
  <div class="wrap">
    <h2 class="center">結論は、この3つだけです</h2>
    <p class="lead center" style="margin-bottom:28px">診断しなくても、まずここだけ押さえてください。</p>
    <div class="cards3">
      <div class="card">
        <span class="tag">月66万円未満</span>
        <div class="big">月額0円が有利</div>
        <p>Airペイ／Squareなど。売上が少ない月でも固定費がかからず、まず始めるリスクが小さい選択です。</p>
      </div>
      <div class="card">
        <span class="tag">月66万円前後（59万〜73万円）</span>
        <div class="big">ほぼ互角</div>
        <p>料金差は小さいので、POS連携・審査速度・入金サイクルで選んでください。本命と予備、両方の確認がおすすめです。</p>
      </div>
      <div class="card good">
        <span class="tag">月66万円超</span>
        <div class="big">1.98%が有利</div>
        <p>スマレジ・PAYGATE／STORES決済など。決済額が増えるほど、年間差額はそのまま広がります。</p>
      </div>
    </div>
  </div>
</section>

<!-- 診断結果 -->
<section style="padding-top:0" id="result-section">
  <div class="wrap">
    <div class="result" aria-live="polite">
      <span class="verdict" id="verdict"></span>
      <div class="annual" id="annual"></div>
      <p class="annual-sub" id="annual-sub"></p>
      <div class="bars" id="bars"></div>
      <div class="breakdown"><table id="breakdown" aria-label="月間コスト内訳"></table></div>
      <p class="note" id="result-note"></p>
      <div class="result-alert">
        ※ <strong>料金改定の公式情報（{verified_date}確認）</strong>：STORES 決済スタンダードプランは2027年2月1日以降の新規・更新より、年契約 月額3,300円→<strong>4,950円</strong>（月契約 3,960円→6,930円）へ改定予定です。改定後はSTORESとの分岐点が<strong>約99万円</strong>に動きます。2027年1月31日までに年契約を開始・切り替えすれば、最初の1年間は月額3,300円のまま利用できます（公式サイトで最新条件をご確認ください）。
      </div>
      <div class="candidates" id="candidates"></div>
      <p class="note">本命＋予備の2社提示は、審査落ちや開業遅れに備えるための実務上の理由です。どちらか一方に絞らず、並行して条件確認するのがおすすめです。</p>
    </div>
  </div>
</section>

<!-- 比較表 -->
<section style="padding-top:0">
  <div class="wrap">
    <h2>候補サービスの比較</h2>
    <p class="lead">ランキングではなく、あなたの決済額で有利な側を薄緑で示しています。端末費用・入金サイクル・適用上限などの詳細条件は、各公式サイトでご確認ください。</p>
    <div class="table-scroll">
      <table class="compare" id="compare" aria-label="決済サービス比較表"></table>
    </div>
    <p class="small" style="margin-top:10px">スマホでは表を横にスクロールして見られます。<span data-fee-date>料金確認日：{verified_date}</span>。料率は主要カード対象の前提値です。QR決済・電子マネーは料率が異なる場合があります。</p>
  </div>
</section>

<!-- なぜ66万円か -->
<section style="padding-top:0">
  <div class="wrap narrow">
    <h2 class="center">なぜ66万円が分岐点なのか</h2>
    <p class="lead center">計算式を公開します。隠すものはありません。</p>
    <div class="formula">
      <p class="eq">月額の差 3,300円 ÷ 料率差 0.50%<br>＝ <b>660,000円</b></p>
      <p>月額0円・2.48%と月額3,300円・1.98%の料率差は0.50%。月間決済額が66万円を超えると、0.50%分の節約が月額3,300円を上回ります。月間差額 ＝ 0.50% × 決済額 − 3,300円、年間差額はその12倍です。</p>
      <p class="small">注意：Square（2.50%）と比較する場合の分岐点は約63.5万円（3,300円 ÷ 0.52%）、STORES 決済の2027年2月1日改定後（年契約4,950円）との分岐点は約99万円と、比較対象で分岐点が変わります。中小事業者向けプランには年間決済高などの上限条件がある場合があります。</p>
    </div>
  </div>
</section>"""


def render_operator_section(master: Dict[str, Any], rel_prefix: str = "..") -> str:
    provider_links = "\n".join(
        f'          <li>{esc(p["short_name"])}：<a href="{esc(p["official_pricing_url"])}" target="_blank" rel="noopener noreferrer">公式料金・条件ページ</a></li>'
        for p in master["providers"]
    )
    return f"""<!-- 運営者について -->
<section style="padding-top:0">
  <div class="wrap">
    <div class="operator-block eeat-box">
      <figure>
        <img src="{rel_prefix}/assets/img/operator.webp" width="1440" height="900" loading="lazy"
          alt="店舗経営者が閉店後の店内でタブレットと電卓を使って売上数字を確認しているイラスト">
      </figure>
      <div>
        <h2>運営者について</h2>
        <p>実店舗経営の視点で、キャッシュレス決済・POSレジの料金条件と試算根拠を公開しています。数字は強く、条件は近くに、弱点は隠さない——それがこのサイトの基準です。</p>
        <p class="small">本ページの推薦は月間カード決済額・月額固定費・主要カード料率・POS連携・導入速度をもとに判定しており、報酬額の順に並べたランキングではありません。画像はすべてAI生成のイメージイラストで、実在の店舗・ブランドではありません。</p>
        <ul class="eeat-links">
{provider_links}
        </ul>
      </div>
    </div>
  </div>
</section>"""


def render_traced_footer(
    master: Dict[str, Any],
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    rel_prefix: str = "..",
) -> str:
    verified_date = esc(master["last_verified_date"])
    guide_lis = "\n".join(
        f'          <li><a href="{rel_prefix}/guides/{esc(a["slug"])}.html">{esc(a["industry_label"])}（月商{int(a.get("preset_sales_man", 150))}万円）</a></li>'
        for a in articles
    )
    topic_lis = "\n".join(
        f'          <li><a href="{rel_prefix}/topics/{esc(t["slug"])}.html">【{esc(t["concern_tag"])}】{esc(t["short_title"])}</a></li>'
        for t in curated_topics
    )
    return f"""<!-- TRACED_FOOTER_START -->
<footer>
  <div class="wrap">
    <h3>店舗DX損益ラボについて</h3>
    <p>運営者情報：実店舗経営の視点で、キャッシュレス決済・POSレジの料金条件と試算根拠を公開しています。</p>
    <p>PR表記：本ページはPR・広告を含みます。リンク先で申込等が行われた場合、運営者が報酬を受け取ることがあります。</p>
    <p>推薦の基準：本ページの推薦は、月間カード決済額、月額固定費、主要カード料率、POS連携、導入速度をもとに判定しています。報酬額の順に並べたランキングではありません。</p>
    <p>免責事項：試算は主要カード対象の前提値（月額0円・2.48%／月額3,300円・1.98%）による概算です。実際の料率・適用条件・上限・端末費用は各公式サイト（スマレジ・PAYGATE、STORES 決済、Airペイ、Square）でご確認ください。<span data-fee-date>料金確認日：{verified_date}</span>。</p>
    <div class="footer-directory" aria-label="主要カテゴリ別ページ一覧">
      <div>
        <h3>業種別の損益分岐シミュレーター</h3>
        <ul class="footer-col-list">
{guide_lis}
        </ul>
      </div>
      <div>
        <h3>導入前の悩み・比較軸ガイド</h3>
        <ul class="footer-col-list">
{topic_lis}
        </ul>
      </div>
      <div>
        <h3>総合診断・運営基準・法務情報</h3>
        <ul class="footer-col-list">
          <li><a href="{rel_prefix}/index.html#simulator">30秒 損益分岐シミュレーター（トップ）</a></li>
          <li><a href="{rel_prefix}/index.html#case-notes">モデル試算例・66万円の根拠</a></li>
          <li><a href="{rel_prefix}/about.html">運営方針・計算基準・更新体制</a></li>
          <li><a href="{rel_prefix}/privacy.html">プライバシーポリシー・免責事項</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>店舗DX損益ラボ（料金確認日：<span class="tabular">{verified_date}</span>）</span>
      <span>※画像はAI生成のイメージイラストです。実在の店舗・ブランドではありません。</span>
    </div>
  </div>
</footer>
<!-- TRACED_FOOTER_END -->"""


def render_guide_html(
    article: Dict[str, Any],
    master: Dict[str, Any],
    all_articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str = "1",
) -> str:
    verified_date = esc(master["last_verified_date"])
    sales_man = int(article.get("preset_sales_man", 150))
    ratio_pct = int(article.get("preset_cashless_ratio", 60))
    preset_amount = round(sales_man * ratio_pct / 100) * 10000
    preset_mode = str(article.get("preset_current_mode", "0"))
    cat_key, _ = classify_industry_category(article)
    hero_img_src, hero_img_alt = select_hero_illustration(article, "..")

    guide_faqs = list(article.get("faqs", []))
    stores_faq = {
        "question": "STORES決済の料金改定前に申し込むとどうなりますか？",
        "answer": "2027年1月31日までに年契約を開始・切り替えすれば、最初の1年間は月額3,300円のままです。2027年2月1日以降の新規・更新では年契約月額4,950円となり、月額0円プランとの損益分岐点は月66万円から約99万円に動きます。最新条件は公式サイトでご確認ください。",
    }
    if not any("STORES" in str(f.get("question", "")) and "改定" in str(f.get("question", "")) for f in guide_faqs):
        guide_faqs.append(stores_faq)

    faq_entities = [
        {
            "@type": "Question",
            "name": f["question"],
            "acceptedAnswer": {"@type": "Answer", "text": f["answer"]},
        }
        for f in guide_faqs
    ]
    faq_json_ld = json.dumps(
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": faq_entities},
        ensure_ascii=False,
        indent=2,
    )

    summary_lis = "\n".join(f"          <li>{esc(pt)}</li>" for pt in article.get("summary_points", []))
    sections_html = "\n".join(
        f"      <h2>{esc(sec['heading'])}</h2>\n      <p>{esc(sec['body'])}</p>"
        for sec in article.get("sections", [])
    )
    faqs_html = "\n".join(
        f"      <details><summary>{esc(f['question'])}</summary><div class=\"a\">{esc(f['answer'])}</div></details>"
        for f in guide_faqs
    )
    related_topics_html = "\n".join(
        f'      <a class="related-card" href="../topics/{esc(t["slug"])}.html">'
        f'<span class="tag">{esc(t["concern_tag"])}</span>'
        f'<strong>{esc(t["short_title"])}</strong>'
        f'<span class="go">比較基準と試算を見る →</span></a>'
        for t in curated_topics
    )

    canonical = f"{BASE_URL}/guides/{esc(article['slug'])}.html"

    return f"""<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#0F2A44">
  <link rel="icon" type="image/svg+xml" href="../favicon.svg">
  <title>{esc(article['title'])}｜店舗DX損益ラボ</title>
  <meta name="description" content="{esc(article['meta_description'])}">
  <link rel="canonical" href="{canonical}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../assets/traced-home.css?v={asset_ver}">{build_analytics_head_snippet(master)}
  <script type="application/ld+json">
{faq_json_ld}
  </script>
</head>
<body>

{render_traced_header(master, "..", "#simulator")}

<!-- ファーストビュー＋業種別プリセットシミュレーター -->
<div class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <nav class="breadcrumb" aria-label="パンくずリスト">
        <a href="../index.html">トップ</a>
        <span>/</span>
        <span>業種別シミュレーター</span>
        <span>/</span>
        <span>{esc(article['industry_label'])}</span>
      </nav>
      <span class="sub-hero-tag">{esc(article['industry_label'])}｜初期試算：月間カード約{preset_amount // 10000}万円</span>
      <h1>{esc(article['title'])}</h1>
      <p class="lead">{esc(article.get('lead_conclusion') or article.get('meta_description', ''))}</p>
      <ul class="badges">
        <li>PR／広告を含みます</li>
        <li>個人情報の入力不要</li>
        <li data-fee-date>料金確認日：{verified_date}</li>
        <li>試算ロジック公開中</li>
      </ul>
      <p class="operator">実店舗経営の視点で、料金条件と試算根拠を公開しています。月額0円のプランでも決済手数料・端末代はかかります。1.98%は主要カード対象で、適用条件・上限があります（各公式サイトでご確認ください）。</p>
    </div>

{render_traced_simulator_card(preset_amount, cat_key, preset_mode, "..")}

    <figure class="hero-figure">
      <img src="{hero_img_src}" width="796" height="597" fetchpriority="high" alt="{esc(hero_img_alt)}">
      <figcaption>※画像はAI生成のイメージイラストです。実在の店舗・ブランドではありません。</figcaption>
    </figure>
  </div>
</div>

{render_shared_sim_sections(master)}

<!-- 業種別の見方・詳細解説 -->
<section style="padding-top:0">
  <div class="wrap narrow">
    <article class="article-card">
      <div class="summary-box">
        <h3>{esc(article['industry_label'])}で押さえるべき3ポイント</h3>
        <ul>
{summary_lis}
        </ul>
      </div>
{sections_html}
    </article>
  </div>
</section>

<!-- 関連する悩み別ガイド -->
<section style="padding-top:0" id="concern-guides">
  <div class="wrap">
    <h2>導入前の悩み・比較軸から確認する</h2>
    <p class="lead">審査・入金サイクル・POS連携・開業前0円スタートの基準もあわせて確認できます。</p>
    <div class="related-grid">
{related_topics_html}
    </div>
  </div>
</section>

<!-- FAQ -->
<section style="padding-top:0">
  <div class="wrap narrow">
    <h2 class="center">よくある質問</h2>
    <div style="margin-top:24px" id="faq">
{faqs_html}
    </div>
  </div>
</section>

{render_operator_section(master, "..")}

<!-- 最終CTA -->
<section style="padding-top:0" id="final-section">
  <div class="wrap">
    <div class="final" id="final-cta"></div>
  </div>
</section>

{render_traced_footer(master, all_articles, curated_topics, "..")}

<div class="sticky" id="sticky">
  <div class="sticky-in">
    <a class="btn btn-primary" id="sticky-btn" href="#simulator">月66万円が分岐点｜30秒診断</a>
    <button class="sticky-close" id="sticky-close" type="button" aria-label="追従バーを閉じる">✕</button>
  </div>
</div>

<script src="../assets/providers-data.js?v={asset_ver}"></script>
<script src="../assets/traced-home.js?v={asset_ver}"></script>
</body>
</html>
"""


def render_curated_topic_html(
    topic: Dict[str, Any],
    master: Dict[str, Any],
    all_articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str = "1",
) -> str:
    verified_date = esc(master["last_verified_date"])
    sales_man = int(topic.get("preset_sales_man", 180))
    ratio_pct = int(topic.get("preset_cashless_ratio", 60))
    preset_amount = round(sales_man * ratio_pct / 100) * 10000
    preset_mode = str(topic.get("preset_current_mode", "0"))

    faq_entities = [
        {
            "@type": "Question",
            "name": f["question"],
            "acceptedAnswer": {"@type": "Answer", "text": f["answer"]},
        }
        for f in topic.get("faqs", [])
    ]
    faq_json_ld = json.dumps(
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": faq_entities},
        ensure_ascii=False,
        indent=2,
    )

    points_lis = "\n".join(f"          <li>{esc(pt)}</li>" for pt in topic.get("comparison_points", []))
    sections_html = "\n".join(
        f"      <h2>{esc(sec['heading'])}</h2>\n      <p>{esc(sec['body'])}</p>"
        for sec in topic.get("sections", [])
    )
    faqs_html = "\n".join(
        f"      <details><summary>{esc(f['question'])}</summary><div class=\"a\">{esc(f['answer'])}</div></details>"
        for f in topic.get("faqs", [])
    )
    other_topics_html = "\n".join(
        f'      <a class="related-card" href="./{esc(t["slug"])}.html">'
        f'<span class="tag">{esc(t["concern_tag"])}</span>'
        f'<strong>{esc(t["short_title"])}</strong>'
        f'<span class="go">この比較軸を見る →</span></a>'
        for t in curated_topics
        if t["slug"] != topic["slug"]
    )
    canonical = f"{BASE_URL}/topics/{esc(topic['slug'])}.html"

    return f"""<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#0F2A44">
  <link rel="icon" type="image/svg+xml" href="../favicon.svg">
  <title>{esc(topic['title'])}｜店舗DX損益ラボ</title>
  <meta name="description" content="{esc(topic['meta_description'])}">
  <link rel="canonical" href="{canonical}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../assets/traced-home.css?v={asset_ver}">{build_analytics_head_snippet(master)}
  <script type="application/ld+json">
{faq_json_ld}
  </script>
</head>
<body>

{render_traced_header(master, "..", "#simulator")}

<!-- ファーストビュー＋シミュレーター -->
<div class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <nav class="breadcrumb" aria-label="パンくずリスト">
        <a href="../index.html">トップ</a>
        <span>/</span>
        <span>悩み・比較軸ガイド</span>
        <span>/</span>
        <span>{esc(topic['concern_tag'])}</span>
      </nav>
      <span class="sub-hero-tag">{esc(topic['concern_tag'])}｜対象：{esc(topic['target_industries'])}</span>
      <h1>{esc(topic['title'])}</h1>
      <p class="lead">{esc(topic['lead_conclusion'])}</p>
      <ul class="badges">
        <li>PR／広告を含みます</li>
        <li>個人情報の入力不要</li>
        <li data-fee-date>料金確認日：{verified_date}</li>
        <li>試算ロジック公開中</li>
      </ul>
      <p class="operator">実店舗経営の視点で、料金条件と試算根拠を公開しています。月額0円のプランでも決済手数料・端末代はかかります。1.98%は主要カード対象で、適用条件・上限があります（各公式サイトでご確認ください）。</p>
    </div>

{render_traced_simulator_card(preset_amount, "", preset_mode, "..")}

    <figure class="hero-figure">
      <img src="../assets/img/hero.webp" width="1440" height="900" fetchpriority="high"
        alt="小規模店舗の店主がタブレットPOSレジの前でお客様のカード決済を受けているイラスト">
      <figcaption>※画像はAI生成のイメージイラストです。実在の店舗・ブランドではありません。</figcaption>
    </figure>
  </div>
</div>

{render_shared_sim_sections(master)}

<!-- 悩み別の比較ポイント・詳細解説 -->
<section style="padding-top:0">
  <div class="wrap narrow">
    <article class="article-card">
      <div class="summary-box">
        <h3>【{esc(topic['concern_tag'])}】失敗しない比較の3ポイント</h3>
        <ul>
{points_lis}
        </ul>
      </div>
{sections_html}
    </article>
  </div>
</section>

<!-- 他の悩み・比較軸ガイド -->
<section style="padding-top:0">
  <div class="wrap">
    <h2>他の悩み・比較軸ガイドを見る</h2>
    <div class="related-grid">
{other_topics_html}
    </div>
  </div>
</section>

<!-- FAQ -->
<section style="padding-top:0">
  <div class="wrap narrow">
    <h2 class="center">{esc(topic['concern_tag'])}に関するよくある質問</h2>
    <div style="margin-top:24px" id="faq">
{faqs_html}
    </div>
  </div>
</section>

{render_operator_section(master, "..")}

<!-- 最終CTA -->
<section style="padding-top:0" id="final-section">
  <div class="wrap">
    <div class="final" id="final-cta"></div>
  </div>
</section>

{render_traced_footer(master, all_articles, curated_topics, "..")}

<div class="sticky" id="sticky">
  <div class="sticky-in">
    <a class="btn btn-primary" id="sticky-btn" href="#simulator">月66万円が分岐点｜30秒診断</a>
    <button class="sticky-close" id="sticky-close" type="button" aria-label="追従バーを閉じる">✕</button>
  </div>
</div>

<script src="../assets/providers-data.js?v={asset_ver}"></script>
<script src="../assets/traced-home.js?v={asset_ver}"></script>
</body>
</html>
"""


def render_policy_page_html(
    page_key: str,
    title: str,
    description: str,
    h1: str,
    lead: str,
    body_html: str,
    faqs: List[Tuple[str, str]],
    master: Dict[str, Any],
    all_articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str = "1",
) -> str:
    verified_date = esc(master["last_verified_date"])
    canonical = f"{BASE_URL}/{page_key}.html"
    faqs_html = "\n".join(
        f'      <details><summary>{esc(q)}</summary><div class="a">{esc(a)}</div></details>'
        for q, a in faqs
    )
    return f"""<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#0F2A44">
  <link rel="icon" type="image/svg+xml" href="./favicon.svg">
  <title>{esc(title)}｜店舗DX損益ラボ</title>
  <meta name="description" content="{esc(description)}">
  <link rel="canonical" href="{canonical}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="./assets/traced-home.css?v={asset_ver}">{build_analytics_head_snippet(master)}
</head>
<body>

{render_traced_header(master, ".", "./index.html#simulator")}

<div class="hero" style="padding:36px 0 40px">
  <div class="wrap narrow">
    <nav class="breadcrumb" aria-label="パンくずリスト">
      <a href="./index.html">トップ</a>
      <span>/</span>
      <span>{esc(h1)}</span>
    </nav>
    <h1>{esc(h1)}</h1>
    <p class="lead">{esc(lead)}</p>
    <ul class="badges">
      <li>PR／広告を含みます</li>
      <li data-fee-date>料金確認日：{verified_date}</li>
      <li>試算ロジック公開中</li>
    </ul>
  </div>
</div>

<section style="padding-top:24px">
  <div class="wrap narrow">
    <article class="article-card">
{body_html}
      <div class="stores-notice-bar">
        ※ <strong>料金改定の公式情報（{verified_date}確認）</strong>：STORES 決済スタンダードプランは2027年2月1日以降の新規・更新より、年契約 月額3,300円→<strong>4,950円</strong>（月契約 3,960円→6,930円）へ改定予定です。改定後はSTORESとの分岐点が<strong>約99万円</strong>に動きます。2027年1月31日までに年契約を開始・切り替えすれば、最初の1年間は月額3,300円のまま利用できます（公式サイトで最新条件をご確認ください）。
      </div>
    </article>
  </div>
</section>

<section style="padding-top:0">
  <div class="wrap narrow">
    <h2 class="center">よくある質問</h2>
    <div style="margin-top:20px" id="faq">
{faqs_html}
    </div>
  </div>
</section>

{render_operator_section(master, ".")}

<section style="padding-top:0">
  <div class="wrap">
    <div class="final">
      <h2>まずは30秒診断で、あなたの店の年間差額を確認してください</h2>
      <p>月のカード決済額を入れるだけで、本命と予備の候補まで分かります。登録は不要です。</p>
      <a class="btn btn-primary" href="./index.html#simulator">30秒 損益分岐シミュレーターへ →</a>
    </div>
  </div>
</section>

{render_traced_footer(master, all_articles, curated_topics, ".")}

<script src="./assets/providers-data.js?v={asset_ver}"></script>
<script src="./assets/traced-home.js?v={asset_ver}"></script>
</body>
</html>
"""


def sync_static_policy_pages(
    master: Dict[str, Any],
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str,
) -> None:
    about_body = """      <h2>1. サイト運営の目的と編集視点</h2>
      <p>店舗DX損益ラボは、飲食店・美容室・クリニック・小売店などの中小店舗オーナーおよび新規開業予定者に向けて、キャッシュレス決済手数料とPOSレジ月額費用の実質負担を客観的な数値で比較検討できるよう支援する実務情報メディアです。実店舗運営におけるレジ締め・決済導入・コスト見直しの実務視点をもとに、各社公式の一次情報と統一計算式に基づいて編集しています。</p>
      <h2>2. シミュレーターの計算基準</h2>
      <p><code>年間実質負担額 ＝（月間総売上 × キャッシュレス比率 × 12ヶ月 × 主要カード料率）＋（月額固定費 × 12ヶ月）</code></p>
      <p>損益分岐ラインは、月額0円プラン（2.48%）と月額3,300円プラン（1.98%）の料率差0.50%から、3,300円 ÷ 0.005 ＝ <strong>月間660,000円</strong>です。Square（2.50%）との比較では<strong>約63.5万円</strong>、STORES 決済の2027年2月1日改定後（年契約4,950円）との比較では<strong>約99万円</strong>となります。料率はVisa・Mastercard等の主要カードにおける中小事業者向け優遇プラン適用時を基準とし、電子マネー・QR比率や上限・審査条件により実際の負担額は異なります。</p>
      <h2>3. 料金データの管理・更新方針</h2>
      <p>各サービスの月額固定費・決済手数料・入金サイクル・端末条件は、各決済事業者の公式料金ページ（一次情報）を基準に単一のマスターデータ（<code>data/providers.json</code>）で一元管理しています。料金確認日は全ページに表示しています。</p>
      <h2>4. 広告表記および比較の中立性について</h2>
      <p>当サイトは、アフィリエイトプログラム（Dairin等）による紹介報酬をもとに無料運営しています。景品表示法（ステルスマーケティング規制）を遵守し、全ページ上部および提携リンクに「PR」表記を明示しています。試算金額は入力条件に基づく計算結果どおりに表示しており、広告提携の有無や報酬額によって計算式や最安判定を操作することはありません。</p>
      <h2>5. 運営者情報・お問い合わせ</h2>
      <table class="policy-table">
        <tr><th>サイト名称</th><td>店舗DX損益ラボ（キャッシュレス決済・POSレジ 損益分岐シミュレーター）</td></tr>
        <tr><th>運営主体</th><td>店舗DX損益ラボ 編集部</td></tr>
        <tr><th>公開URL</th><td>https://tenpo-pos-simulator.horie-ya-sukagawa.workers.dev/</td></tr>
        <tr><th>内容修正のご連絡</th><td>掲載料金の改定・誤記のご指摘は、各公式サイトの最新表記をご確認のうえ、運営リポジトリのIssueまたは管理窓口よりご連絡ください。</td></tr>
      </table>"""

    privacy_body = """      <h2>1. シミュレーター入力情報の取り扱い</h2>
      <p>入力数値はブラウザ内のみで計算し、生の売上金額や個人情報をサーバーへ保存しません。利用改善のための匿名のイベント計測では、金額を大まかな帯域（例：66万円前後・100万円超など）に丸めて扱います。</p>
      <h2>2. アフィリエイトプログラムおよびCookieの利用</h2>
      <p>当サイトはアフィリエイトプログラム（Dairin等）と提携しており、成果計測のためにCookie等を利用する場合があります。個人を特定する情報は含まれません。ブラウザ設定でCookieを拒否できます。</p>
      <h2>3. 外部リンクおよびアクセス解析</h2>
      <p>Google Search ConsoleやCloudflareのアクセス解析を利用する場合があります。外部サイトへ遷移した後は、遷移先のプライバシーポリシーが適用されます。</p>
      <h2>4. 免責事項</h2>
      <p>試算は概算であり、料率・審査・費用・削減額を保証するものではありません。料金・キャンペーン条件等は予告なく変更・終了する場合があります。当サイトの利用により生じた損害について責任を負いません。</p>
      <h2>5. 著作権・引用</h2>
      <p>文章・ツール・図表・デザインの著作権は運営者に帰属し、無断転載を禁止します。商標は各権利者に帰属します。</p>
      <h2>6. 本ポリシーの改定</h2>
      <p>法令改正・運営変更に応じて予告なく改定する場合があり、掲載時点から効力を生じます。</p>"""

    (SITE_DIR / "about.html").write_text(
        render_policy_page_html(
            "about",
            "運営方針・試算基準",
            "店舗DX損益ラボの運営方針、シミュレーター計算基準、広告表記と比較の中立性について。",
            "運営方針・試算基準",
            "数字は強く、条件は近くに、弱点は隠さない——それがこのサイトの基準です。",
            about_body,
            [("試算は無料ですか？", "無料です。個人情報の入力も不要で、金額を入れるだけで年間差額を確認できます。")],
            master,
            articles,
            curated_topics,
            asset_ver,
        ),
        encoding="utf-8",
    )
    (SITE_DIR / "privacy.html").write_text(
        render_policy_page_html(
            "privacy",
            "プライバシーポリシー・免責事項",
            "店舗DX損益ラボのプライバシーポリシーと免責事項。",
            "プライバシーポリシー・免責事項",
            "入力数値はブラウザ内で計算し、生の売上額や個人情報を保存しません。",
            privacy_body,
            [("入力した金額は保存されますか？", "生の金額や個人情報は保存されません。計算はブラウザ内で完結します。")],
            master,
            articles,
            curated_topics,
            asset_ver,
        ),
        encoding="utf-8",
    )


def update_index_page(
    master: Dict[str, Any],
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str = "1",
) -> None:
    index_path = SITE_DIR / "index.html"
    content = index_path.read_text(encoding="utf-8")

    content = re.sub(
        r'(<(?:span|strong) class="tabular" id="verified-date">).*?(</(?:span|strong)>)',
        rf"\g<1>{esc(master['last_verified_date'])}\g<2>",
        content,
    )
    content = re.sub(
        r'(data-fee-date>料金確認日：)\d{4}-\d{2}-\d{2}(</)',
        rf"\g<1>{esc(master['last_verified_date'])}\g<2>",
        content,
    )
    content = re.sub(r"(\./assets/styles\.css)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/traced-home\.css)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/providers-data\.js)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/simulator\.js)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/traced-home\.js)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)

    if "<!-- TRACED_FOOTER_START -->" in content and "<!-- TRACED_FOOTER_END -->" in content:
        content = re.sub(
            r"<!-- TRACED_FOOTER_START -->.*?<!-- TRACED_FOOTER_END -->",
            render_traced_footer(master, articles, curated_topics, "."),
            content,
            flags=re.DOTALL,
        )
    index_path.write_text(content, encoding="utf-8")


def write_sitemap(
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    base_url: str = BASE_URL,
) -> None:
    urls = [
        f"{base_url}/",
        f"{base_url}/about.html",
        f"{base_url}/privacy.html",
        *[f"{base_url}/topics/{t['slug']}.html" for t in curated_topics],
        *[f"{base_url}/guides/{a['slug']}.html" for a in articles],
    ]
    xml_items = "\n".join(f"  <url><loc>{esc(u)}</loc></url>" for u in urls)
    sitemap = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{xml_items}\n"
        "</urlset>\n"
    )
    (SITE_DIR / "sitemap.xml").write_text(sitemap, encoding="utf-8")


def build_all() -> Tuple[List[str], List[str]]:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    curated_topics: List[Dict[str, Any]] = []
    if CURATED_TOPICS_PATH.exists():
        curated_topics = json.loads(CURATED_TOPICS_PATH.read_text(encoding="utf-8"))

    sync_providers_js(master)
    asset_ver = compute_asset_version()

    VERIFIED_DIR.mkdir(parents=True, exist_ok=True)
    GUIDES_DIR.mkdir(parents=True, exist_ok=True)
    TOPICS_DIR.mkdir(parents=True, exist_ok=True)

    articles: List[Dict[str, Any]] = []
    for json_file in sorted(VERIFIED_DIR.glob("*.json")):
        article = json.loads(json_file.read_text(encoding="utf-8"))
        articles.append(article)

    for article in articles:
        out_html = GUIDES_DIR / f"{article['slug']}.html"
        out_html.write_text(
            render_guide_html(article, master, articles, curated_topics, asset_ver),
            encoding="utf-8",
        )

    for topic in curated_topics:
        out_topic = TOPICS_DIR / f"{topic['slug']}.html"
        out_topic.write_text(
            render_curated_topic_html(topic, master, articles, curated_topics, asset_ver),
            encoding="utf-8",
        )

    update_index_page(master, articles, curated_topics, asset_ver)
    sync_static_policy_pages(master, articles, curated_topics, asset_ver)
    write_sitemap(articles, curated_topics)
    return [a["slug"] for a in articles], [t["slug"] for t in curated_topics]


if __name__ == "__main__":
    built_guides, built_topics = build_all()
    print(f"Built {len(built_guides)} verified guide pages: {', '.join(built_guides)}")
    print(f"Built {len(built_topics)} curated concern pages: {', '.join(built_topics)}")

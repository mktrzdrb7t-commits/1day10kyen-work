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


# Unified 24px-grid, 1.75px-stroke, currentColor-following editorial category icons
CATEGORY_ICONS: Dict[str, str] = {
    "salon": (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/>'
        '<line x1="20" y1="4" x2="8.12" y2="15.88"/>'
        '<line x1="14.47" y1="14.48" x2="20" y2="20"/>'
        '<line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>'
    ),
    "food": (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/>'
        '<line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/>'
        '<line x1="14" y1="2" x2="14" y2="4"/></svg>'
    ),
    "clinic": (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<rect x="3" y="4" width="18" height="16" rx="2"/>'
        '<line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>'
    ),
    "retail": (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/>'
        '<line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>'
    ),
    "service": (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<rect x="3" y="3" width="18" height="18" rx="2"/>'
        '<line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/>'
        '<line x1="8" y1="16" x2="12" y2="16"/></svg>'
    ),
}


def esc(text: Any) -> str:
    return html.escape(str(text), quote=True)


def classify_industry_category(article: Dict[str, Any]) -> Tuple[str, str]:
    hay = f"{article.get('slug', '')} {article.get('industry_label', '')} {article.get('title', '')}"
    if any(k in hay for k in ("美容", "ヘア", "サロン", "ネイル", "まつ", "エステ", "理容")):
        return "salon", "美容・サロン"
    if any(k in hay for k in ("飲食", "居酒屋", "カフェ", "レストラン", "バー", "ベーカリー", "ラーメン", "焼肉")):
        return "food", "飲食・カフェ"
    if any(k in hay for k in ("歯科", "クリニック", "医院", "整体", "整骨", "薬局", "動物病院", "医療")):
        return "clinic", "医療・クリニック"
    if any(k in hay for k in ("アパレル", "雑貨", "小売", "セレクト", "ショップ", "物販", "花屋", "書店")):
        return "retail", "小売・物販"
    return "service", "店舗・サービス"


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


def render_eeat_box(master: Dict[str, Any], rel_prefix: str = ".") -> str:
    verified_date = esc(master["last_verified_date"])
    provider_links = "\n".join(
        f'          <li>{esc(p["short_name"])} 公式料金・条件ページ：<a href="{esc(p["official_pricing_url"])}" target="_blank" rel="noopener noreferrer">{esc(p["official_pricing_url"])}</a></li>'
        for p in master["providers"]
    )
    return (
        f'<!-- EEAT_BOX_START -->\n'
        f'    <aside class="eeat-box" aria-label="編集・試算基準および一次情報出典">\n'
        f'      <div class="eeat-grid">\n'
        f'        <div>\n'
        f'          <h3 class="eeat-title">運営・試算基準（公式料金確認日：<span class="tabular">{verified_date}</span>）</h3>\n'
        f'          <p style="margin:var(--space-0) var(--space-0) var(--space-2);">\n'
        f'            <strong>店舗DX損益ラボ 編集部</strong>：実店舗運営におけるレジ会計・キャッシュレス導入の実務視点に基づき、各決済事業者の公開一次情報と統一計算式（<code>年間実質負担＝年間カード決済額×主要カード料率＋月額固定費×12ヶ月</code>）で検証しています。\n'
        f'          </p>\n'
        f'          <p style="margin:var(--space-0);">\n'
        f'            損益分岐点：月額0円（2.48%）比＝<strong>月間66万円</strong>（Square 2.50%比＝<strong>月約63.5万円</strong>）。広告提携の有無で試算最安判定を歪めることはありません。詳細は <a href="{rel_prefix}/about.html" style="color:var(--brand);font-weight:700;">運営方針・試算基準</a> をご覧ください。\n'
        f'          </p>\n'
        f'        </div>\n'
        f'        <div>\n'
        f'          <h3 class="eeat-title">参照している一次情報（各社公式ページ）</h3>\n'
        f'          <ul class="eeat-sources">\n{provider_links}\n'
        f'          </ul>\n'
        f'        </div>\n'
        f'      </div>\n'
        f'    </aside>\n'
        f'    <!-- EEAT_BOX_END -->'
    )


def render_footer_html(
    master: Dict[str, Any],
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    rel_prefix: str = ".",
    current_page: str = "",
) -> str:
    disclaimer = esc(master["compliance_rules"]["disclaimer"])
    guide_links = "\n".join(
        f'            <li><a href="{rel_prefix}/guides/{esc(a["slug"])}.html">{esc(a["industry_label"])}（月商{int(a.get("preset_sales_man", 150))}万円試算）</a></li>'
        for a in articles[:8]
    )
    topic_links = "\n".join(
        f'            <li><a href="{rel_prefix}/topics/{esc(t["slug"])}.html">【{esc(t["concern_tag"])}】{esc(t["short_title"])}</a></li>'
        for t in curated_topics
    )
    about_cls = "footer-link is-current" if current_page == "about" else "footer-link"
    priv_cls = "footer-link is-current" if current_page == "privacy" else "footer-link"
    top_cls = "footer-link is-current" if current_page == "index" else "footer-link"

    return (
        f'<!-- FOOTER_DIR_START -->\n'
        f'    <footer class="site-footer">\n'
        f'      <p style="margin:var(--space-0);">※免責事項：{disclaimer}</p>\n'
        f'      <div class="footer-directory" aria-label="主要カテゴリ別ページ一覧">\n'
        f'        <div>\n'
        f'          <h3 class="footer-col-title">業種別の損益分岐シミュレーター</h3>\n'
        f'          <ul class="footer-col-list">\n{guide_links}\n'
        f'          </ul>\n'
        f'        </div>\n'
        f'        <div>\n'
        f'          <h3 class="footer-col-title">導入前の悩み・比較軸ガイド</h3>\n'
        f'          <ul class="footer-col-list">\n{topic_links}\n'
        f'          </ul>\n'
        f'        </div>\n'
        f'        <div>\n'
        f'          <h3 class="footer-col-title">総合診断・運営基準・法務情報</h3>\n'
        f'          <ul class="footer-col-list">\n'
        f'            <li><a href="{rel_prefix}/index.html#calculator-section">30秒 損益分岐シミュレーター（総合トップ）</a></li>\n'
        f'            <li><a href="{rel_prefix}/index.html#case-notes">売上規模別のモデル試算例・66万円の根拠</a></li>\n'
        f'            <li><a href="{rel_prefix}/about.html">運営方針・計算基準・更新体制</a></li>\n'
        f'            <li><a href="{rel_prefix}/privacy.html">プライバシーポリシー・免責事項</a></li>\n'
        f'          </ul>\n'
        f'        </div>\n'
        f'      </div>\n'
        f'      <div class="footer-inner">\n'
        f'        <nav class="footer-links" aria-label="フッター基本リンク">\n'
        f'          <a class="{top_cls}" href="{rel_prefix}/index.html">総合トップ</a>\n'
        f'          <a class="{about_cls}" href="{rel_prefix}/about.html">運営方針・試算基準</a>\n'
        f'          <a class="{priv_cls}" href="{rel_prefix}/privacy.html">プライバシーポリシー・免責事項</a>\n'
        f'        </nav>\n'
        f'        <span>店舗DX損益ラボ（料金確認日：<span class="tabular">{esc(master["last_verified_date"])}</span>）</span>\n'
        f'      </div>\n'
        f'    </footer>\n'
        f'    <!-- FOOTER_DIR_END -->'
    )


def render_guide_card(a: Dict[str, Any], rel_prefix: str = ".") -> str:
    cat_key, cat_label = classify_industry_category(a)
    icon_svg = CATEGORY_ICONS.get(cat_key, CATEGORY_ICONS["service"])
    sales = int(a.get("preset_sales_man", 150))
    ratio = int(a.get("preset_cashless_ratio", 60))
    monthly_card = round(sales * ratio / 100)
    return (
        f'          <a class="guide-link-card" data-industry-cat="{cat_key}" href="{rel_prefix}/guides/{esc(a["slug"])}.html">'
        f'<div class="guide-card-visual">'
        f'<span class="guide-card-illust">{icon_svg}</span>'
        f'<span class="guide-card-tag">{esc(cat_label)}</span>'
        f'</div>'
        f'<div class="guide-card-body">'
        f'<span class="guide-link-meta">{esc(a["industry_label"])}</span>'
        f'<span class="guide-card-cond tabular">初期条件：月商{sales}万円・比率{ratio}%（月約{monthly_card}万円）</span>'
        f'<span class="guide-link-title">{esc(a["title"])}</span>'
        f'</div>'
        f'<div class="guide-card-footer">'
        f'<span class="guide-link-cta">この業種で30秒試算する →</span>'
        f'</div>'
        f'</a>'
    )


def render_concern_card(t: Dict[str, Any], rel_prefix: str = ".") -> str:
    return (
        f'          <a class="concern-card" href="{rel_prefix}/topics/{esc(t["slug"])}.html">'
        f'<div>'
        f'<span class="rank-tag rank-2" style="margin-bottom:var(--space-2);">{esc(t["concern_tag"])}</span>'
        f'<h3 class="sub-heading" style="margin-bottom:var(--space-1);">{esc(t["short_title"])}</h3>'
        f'<p style="margin:var(--space-0);font-size:var(--text-caption-size);line-height:var(--text-body-sm-lh);color:var(--ink-soft);">対象目安：{esc(t["target_industries"])}</p>'
        f'</div>'
        f'<span style="font-size:var(--text-caption-size);font-weight:700;color:var(--brand);">比較基準と試算を見る →</span>'
        f'</a>'
    )


def render_funnel_bridge(rel_prefix: str = "..") -> str:
    return (
        f'    <section class="sim-funnel-bridge" aria-label="総合トップ診断へのご案内">\n'
        f'      <div>\n'
        f'        <strong style="display:block;font-family:var(--font-serif);font-size:var(--text-title-sm-size);line-height:var(--text-title-sm-lh);">自店の正確な月商・キャッシュレス比率で損益分岐を判定しませんか？</strong>\n'
        f'        <span style="font-size:var(--text-caption-size);color:var(--ink-soft);">総合トップでは全業種プリセットと4社横断スペック比較・社内稟議用PDF印刷が使えます。</span>\n'
        f'      </div>\n'
        f'      <div style="display:flex;flex-wrap:wrap;gap:var(--space-2);">\n'
        f'        <a href="#calculator-section" class="btn-secondary">このページの試算機へ ↑</a>\n'
        f'        <a href="{rel_prefix}/index.html#calculator-section" class="btn-secondary" style="border-color:var(--brand);color:var(--brand);font-weight:700;">総合トップで30秒診断する →</a>\n'
        f'      </div>\n'
        f'    </section>'
    )


def render_guide_html(
    article: Dict[str, Any],
    master: Dict[str, Any],
    all_articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str = "1",
) -> str:
    faq_entities = [
        {
            "@type": "Question",
            "name": f["question"],
            "acceptedAnswer": {"@type": "Answer", "text": f["answer"]},
        }
        for f in article.get("faqs", [])
    ]
    faq_json_ld = json.dumps(
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": faq_entities,
        },
        ensure_ascii=False,
        indent=2,
    )

    summary_lis = "\n".join(f"<li>{esc(pt)}</li>" for pt in article.get("summary_points", []))
    sections_html = "\n".join(
        f"<section><h2>{esc(sec['heading'])}</h2><p>{esc(sec['body'])}</p></section>"
        for sec in article.get("sections", [])
    )
    faqs_html = "\n".join(
        f"<details class='faq-item'>"
        f"<summary>Q. {esc(f['question'])}</summary>"
        f"<p>{esc(f['answer'])}</p>"
        f"</details>"
        for f in article.get("faqs", [])
    )
    citations_html = "\n".join(
        f"<li>{esc(c['claim'])} — <a href='{esc(c['source_url'])}' target='_blank' rel='noopener noreferrer'>{esc(c['source_url'])}</a></li>"
        for c in article.get("citations", [])
    )
    related_concerns_html = "\n".join(render_concern_card(t, "..") for t in curated_topics)

    pr_notice = esc(master["compliance_rules"]["mandatory_pr_disclosure"])
    verified_date = esc(master["last_verified_date"])

    return f"""<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{esc(article['title'])}｜店舗DX損益ラボ</title>
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <meta name="theme-color" content="#1c3d5a" />
  <meta name="description" content="{esc(article['meta_description'])}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@700;800&family=Shippori+Mincho:wght@700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../assets/styles.css?v={asset_ver}" />{build_analytics_head_snippet(master)}
  <script type="application/ld+json">
{faq_json_ld}
  </script>
</head>
<body>
  <nav class="top-nav" aria-label="サイトナビゲーション">
    <div class="layout-frame top-nav-inner">
      <a href="../index.html" class="brand-mark">
        <span class="brand-name">店舗DX損益ラボ</span>
        <span class="brand-sub">中小店舗のための決済・POSコスト実務試算</span>
      </a>
      <div class="nav-links">
        <a href="../index.html#calculator-section">総合シミュレーター</a>
        <a href="#calculator-section">この業種で試算</a>
        <a href="#concern-guides">悩み別比較軸</a>
        <a href="../about.html">運営方針</a>
      </div>
      <span class="nav-pr-pill"><span class="pr-badge">PR</span>広告を含みます</span>
    </div>
  </nav>

  <header class="editorial-hero">
    <div class="layout-frame">
      <div class="hero-dateline">
        <nav class="breadcrumb" aria-label="パンくずリスト">
          <a href="../index.html">総合トップ</a>
          <span class="breadcrumb-sep">/</span>
          <a href="../index.html#industry-guides">業種別ガイド</a>
          <span class="breadcrumb-sep">/</span>
          <span>{esc(article['industry_label'])}</span>
        </nav>
        <span>公式料金確認日：<strong class="tabular">{verified_date}</strong></span>
      </div>
      <h1 class="hero-title">{esc(article['title'])}</h1>
      <p class="hero-lead">{esc(article['meta_description'])}</p>
    </div>
  </header>

  <main class="layout-frame main-content">
    <div class="pr-bar" role="note" aria-label="広告表記">
      <div><span class="pr-badge pr-badge-inline">PR</span>{pr_notice}</div>
      <div>初期設定：月商{int(article.get('preset_sales_man', 180))}万円・比率{int(article.get('preset_cashless_ratio', 60))}%</div>
    </div>

    <section class="card" aria-label="このページの試算要点">
      <h2 class="sub-heading">{esc(article['industry_label'])}モデル試算の要点</h2>
      <ul style="margin:var(--space-0);padding-left:var(--space-6);display:grid;gap:var(--space-2);color:var(--ink-soft);">
        {summary_lis}
      </ul>
    </section>

    <div
      id="simulator-root"
      data-preset-sales="{int(article.get('preset_sales_man', 180))}"
      data-preset-ratio="{int(article.get('preset_cashless_ratio', 60))}"
      data-preset-mode="{esc(article.get('preset_current_mode', '3.24'))}"
      data-preset-priority="{esc(article.get('preset_priority', 'cost'))}"
    ></div>

    <article class="article-body card page-section">
      {sections_html}

      <div class="source-box">
        <strong>本ページの試算で参照した各社公式料金ページ（一次情報）：</strong>
        <ul style="margin:var(--space-2) var(--space-0) var(--space-0);padding-left:var(--space-6);">
          {citations_html}
        </ul>
      </div>
    </article>

    <section class="page-section" aria-label="よくあるご質問">
      <div class="chapter-head">
        <span class="chapter-num">FAQ</span>
        <h2 class="chapter-title">{esc(article['industry_label'])}の導入でよくあるご質問</h2>
      </div>
      {faqs_html}
    </section>

    <section id="concern-guides" class="page-section" aria-label="導入前の悩み・比較軸ガイド">
      <div class="chapter-head">
        <span class="chapter-num">GUIDE</span>
        <h2 class="chapter-title">審査・入金サイクル・POS連携など悩み別の比較ガイド</h2>
      </div>
      <div class="concern-grid">
{related_concerns_html}
      </div>
    </section>

{render_funnel_bridge("..")}

    {render_eeat_box(master, "..")}

    {render_footer_html(master, all_articles, curated_topics, "..", "")}
  </main>

  <script src="../assets/providers-data.js?v={asset_ver}"></script>
  <script src="../assets/simulator.js?v={asset_ver}"></script>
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
    faq_entities = [
        {
            "@type": "Question",
            "name": f["question"],
            "acceptedAnswer": {"@type": "Answer", "text": f["answer"]},
        }
        for f in topic.get("faqs", [])
    ]
    faq_json_ld = json.dumps(
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": faq_entities,
        },
        ensure_ascii=False,
        indent=2,
    )

    points_lis = "\n".join(f"<li>{esc(pt)}</li>" for pt in topic.get("comparison_points", []))
    sections_html = "\n".join(
        f"<section><h2>{esc(sec['heading'])}</h2><p>{esc(sec['body'])}</p></section>"
        for sec in topic.get("sections", [])
    )
    faqs_html = "\n".join(
        f"<details class='faq-item'>"
        f"<summary>Q. {esc(f['question'])}</summary>"
        f"<p>{esc(f['answer'])}</p>"
        f"</details>"
        for f in topic.get("faqs", [])
    )
    other_topics_html = "\n".join(
        render_concern_card(t, "..") for t in curated_topics if t["slug"] != topic["slug"]
    )
    industry_cards_html = "\n".join(render_guide_card(a, "..") for a in all_articles[:3])

    pr_notice = esc(master["compliance_rules"]["mandatory_pr_disclosure"])
    verified_date = esc(master["last_verified_date"])

    return f"""<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{esc(topic['title'])}｜店舗DX損益ラボ</title>
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <meta name="theme-color" content="#1c3d5a" />
  <meta name="description" content="{esc(topic['meta_description'])}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@700;800&family=Shippori+Mincho:wght@700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../assets/styles.css?v={asset_ver}" />{build_analytics_head_snippet(master)}
  <script type="application/ld+json">
{faq_json_ld}
  </script>
</head>
<body>
  <nav class="top-nav" aria-label="サイトナビゲーション">
    <div class="layout-frame top-nav-inner">
      <a href="../index.html" class="brand-mark">
        <span class="brand-name">店舗DX損益ラボ</span>
        <span class="brand-sub">中小店舗のための決済・POSコスト実務試算</span>
      </a>
      <div class="nav-links">
        <a href="../index.html#calculator-section">総合シミュレーター</a>
        <a href="#calculator-section">条件別試算</a>
        <a href="../index.html#industry-guides">業種別ガイド</a>
        <a href="../about.html">運営方針</a>
      </div>
      <span class="nav-pr-pill"><span class="pr-badge">PR</span>広告を含みます</span>
    </div>
  </nav>

  <header class="editorial-hero">
    <div class="layout-frame">
      <div class="hero-dateline">
        <nav class="breadcrumb" aria-label="パンくずリスト">
          <a href="../index.html">総合トップ</a>
          <span class="breadcrumb-sep">/</span>
          <a href="../index.html#concern-guides">悩み・比較軸ガイド</a>
          <span class="breadcrumb-sep">/</span>
          <span>{esc(topic['concern_tag'])}</span>
        </nav>
        <span>公式料金確認日：<strong class="tabular">{verified_date}</strong></span>
      </div>
      <h1 class="hero-title">{esc(topic['title'])}</h1>
      <p class="hero-lead">{esc(topic['lead_conclusion'])}</p>
    </div>
  </header>

  <main class="layout-frame main-content">
    <div class="pr-bar" role="note" aria-label="広告表記">
      <div><span class="pr-badge pr-badge-inline">PR</span>{pr_notice}</div>
      <div>対象目安：{esc(topic['target_industries'])}</div>
    </div>

    <section class="card" aria-label="この比較軸の結論とチェックポイント">
      <h2 class="sub-heading">【{esc(topic['concern_tag'])}】失敗しない比較の3ポイント</h2>
      <ul style="margin:var(--space-0);padding-left:var(--space-6);display:grid;gap:var(--space-2);color:var(--ink-soft);">
        {points_lis}
      </ul>
    </section>

    <div
      id="simulator-root"
      data-preset-sales="{int(topic.get('preset_sales_man', 180))}"
      data-preset-ratio="{int(topic.get('preset_cashless_ratio', 60))}"
      data-preset-mode="{esc(topic.get('preset_current_mode', '3.24'))}"
      data-preset-priority="{esc(topic.get('preset_priority', 'cost'))}"
    ></div>

    <article class="article-body card page-section">
      {sections_html}
    </article>

    <section class="page-section" aria-label="よくあるご質問">
      <div class="chapter-head">
        <span class="chapter-num">FAQ</span>
        <h2 class="chapter-title">{esc(topic['concern_tag'])}に関するよくあるご質問</h2>
      </div>
      {faqs_html}
    </section>

    <section class="page-section" aria-label="他の悩み別比較ガイドと業種別試算">
      <div class="chapter-head">
        <span class="chapter-num">NEXT</span>
        <h2 class="chapter-title">他の悩み軸・業種別の専用シミュレーターを見る</h2>
      </div>
      <div class="concern-grid" style="margin-bottom:var(--space-6);">
{other_topics_html}
      </div>
      <div class="guide-grid is-3col">
{industry_cards_html}
      </div>
    </section>

{render_funnel_bridge("..")}

    {render_eeat_box(master, "..")}

    {render_footer_html(master, all_articles, curated_topics, "..", "")}
  </main>

  <script src="../assets/providers-data.js?v={asset_ver}"></script>
  <script src="../assets/simulator.js?v={asset_ver}"></script>
</body>
</html>
"""


def update_index_page(
    master: Dict[str, Any],
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str = "1",
) -> None:
    index_path = SITE_DIR / "index.html"
    content = index_path.read_text(encoding="utf-8")

    # Build category filter chips based on available industry categories
    present_cats: List[Tuple[str, str]] = []
    seen = set()
    for a in articles:
        ck, cl = classify_industry_category(a)
        if ck not in seen:
            seen.add(ck)
            present_cats.append((ck, cl))

    filter_btns = [
        '<button type="button" class="preset-chip" data-industry-filter="all" aria-pressed="true">すべて表示</button>'
    ]
    for ck, cl in present_cats:
        filter_btns.append(
            f'<button type="button" class="preset-chip" data-industry-filter="{ck}" aria-pressed="false">{esc(cl)}</button>'
        )
    filter_bar_html = (
        f'        <div class="industry-filter-bar" role="group" aria-label="業種カテゴリ絞り込み">\n'
        f'          ' + "\n          ".join(filter_btns) + "\n"
        f'        </div>\n'
    )

    primary_articles = articles[:9]
    extra_articles = articles[9:]
    primary_html = "\n".join(render_guide_card(a, ".") for a in primary_articles)

    more_block = ""
    if extra_articles:
        extra_html = "\n".join(render_guide_card(a, ".") for a in extra_articles)
        more_block = (
            f'\n        <details class="card" style="margin-top:var(--space-4);padding:var(--space-4);">\n'
            f'          <summary style="cursor:pointer;font-weight:700;font-size:var(--text-label-size);min-height:var(--target-min);display:flex;align-items:center;">'
            f"さらに他の業種別シミュレーターを見る（残り{len(extra_articles)}業種・全{len(articles)}業種）"
            f"</summary>\n"
            f'          <div class="guide-grid is-3col" style="margin-top:var(--space-4);">\n{extra_html}\n          </div>\n'
            f"        </details>"
        )

    guides_replacement = (
        f"<!-- GUIDES_LIST_START -->\n"
        f"{filter_bar_html}"
        f'        <div id="guides-list" class="guide-grid is-3col">\n{primary_html}\n        </div>{more_block}\n'
        f"        <!-- GUIDES_LIST_END -->"
    )
    if "<!-- GUIDES_LIST_START -->" in content and "<!-- GUIDES_LIST_END -->" in content:
        content = re.sub(
            r"<!-- GUIDES_LIST_START -->.*?<!-- GUIDES_LIST_END -->",
            guides_replacement,
            content,
            flags=re.DOTALL,
        )

    concerns_html = "\n".join(render_concern_card(t, ".") for t in curated_topics)
    concerns_replacement = (
        f"<!-- CONCERN_LIST_START -->\n"
        f'      <div class="concern-grid">\n{concerns_html}\n      </div>\n'
        f"      <!-- CONCERN_LIST_END -->"
    )
    if "<!-- CONCERN_LIST_START -->" in content and "<!-- CONCERN_LIST_END -->" in content:
        content = re.sub(
            r"<!-- CONCERN_LIST_START -->.*?<!-- CONCERN_LIST_END -->",
            concerns_replacement,
            content,
            flags=re.DOTALL,
        )

    if "<!-- EEAT_BOX_START -->" in content and "<!-- EEAT_BOX_END -->" in content:
        content = re.sub(
            r"<!-- EEAT_BOX_START -->.*?<!-- EEAT_BOX_END -->",
            render_eeat_box(master, "."),
            content,
            flags=re.DOTALL,
        )

    if "<!-- FOOTER_DIR_START -->" in content and "<!-- FOOTER_DIR_END -->" in content:
        content = re.sub(
            r"<!-- FOOTER_DIR_START -->.*?<!-- FOOTER_DIR_END -->",
            render_footer_html(master, articles, curated_topics, ".", "index"),
            content,
            flags=re.DOTALL,
        )

    content = re.sub(
        r'(<(?:span|strong) class="tabular" id="verified-date">).*?(</(?:span|strong)>)',
        rf"\g<1>{esc(master['last_verified_date'])}\g<2>",
        content,
    )
    content = re.sub(r"(\./assets/styles\.css)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/traced-home\.css)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/providers-data\.js)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/simulator\.js)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    content = re.sub(r"(\./assets/traced-home\.js)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", content)
    # Keep traced footer directory updated automatically when new verified articles are added
    if "<!-- TRACED_FOOTER_START -->" in content and "<!-- TRACED_FOOTER_END -->" in content:
        guide_lis = "\n".join(
            f'          <li><a href="./guides/{esc(a["slug"])}.html">{esc(a["industry_label"])}（月商{int(a.get("preset_sales_man", 150))}万円）</a></li>'
            for a in articles
        )
        topic_lis = "\n".join(
            f'          <li><a href="./topics/{esc(t["slug"])}.html">【{esc(t["concern_tag"])}】{esc(t["short_title"])}</a></li>'
            for t in curated_topics
        )
        traced_footer = (
            "<!-- TRACED_FOOTER_START -->\n"
            "<footer>\n"
            '  <div class="wrap">\n'
            "    <h3>店舗DX損益ラボについて</h3>\n"
            "    <p>運営者情報：実店舗経営の視点で、キャッシュレス決済・POSレジの料金条件と試算根拠を公開しています。</p>\n"
            "    <p>PR表記：本ページはPR・広告を含みます。リンク先で申込等が行われた場合、運営者が報酬を受け取ることがあります。</p>\n"
            "    <p>推薦の基準：本ページの推薦は、月間カード決済額、月額固定費、主要カード料率、POS連携、導入速度をもとに判定しています。報酬額の順に並べたランキングではありません。</p>\n"
            f'    <p>免責事項：試算は主要カード対象の前提値（月額0円・2.48%／月額3,300円・1.98%）による概算です。実際の料率・適用条件・上限・端末費用は各公式サイト（スマレジ・PAYGATE、STORES 決済、Airペイ、Square）でご確認ください。<span data-fee-date>料金確認日：{esc(master["last_verified_date"])}</span>。</p>\n'
            '    <div class="footer-directory" aria-label="主要カテゴリ別ページ一覧">\n'
            "      <div>\n"
            "        <h3>業種別の損益分岐シミュレーター</h3>\n"
            f'        <ul class="footer-col-list">\n{guide_lis}\n        </ul>\n'
            "      </div>\n"
            "      <div>\n"
            "        <h3>導入前の悩み・比較軸ガイド</h3>\n"
            f'        <ul class="footer-col-list">\n{topic_lis}\n        </ul>\n'
            "      </div>\n"
            "      <div>\n"
            "        <h3>総合診断・運営基準・法務情報</h3>\n"
            '        <ul class="footer-col-list">\n'
            '          <li><a href="./index.html#simulator">30秒 損益分岐シミュレーター（トップ）</a></li>\n'
            '          <li><a href="./index.html#case-notes">モデル試算例・66万円の根拠</a></li>\n'
            '          <li><a href="./about.html">運営方針・計算基準・更新体制</a></li>\n'
            '          <li><a href="./privacy.html">プライバシーポリシー・免責事項</a></li>\n'
            "        </ul>\n"
            "      </div>\n"
            "    </div>\n"
            '    <div class="footer-bottom">\n'
            f'      <span>店舗DX損益ラボ（料金確認日：<span class="tabular">{esc(master["last_verified_date"])}</span>）</span>\n'
            "      <span>※画像はAI生成のイメージイラストです。実在の店舗・ブランドではありません。</span>\n"
            "    </div>\n"
            "  </div>\n"
            "</footer>\n"
            "<!-- TRACED_FOOTER_END -->"
        )
        content = re.sub(
            r"<!-- TRACED_FOOTER_START -->.*?<!-- TRACED_FOOTER_END -->",
            traced_footer,
            content,
            flags=re.DOTALL,
        )
    index_path.write_text(content, encoding="utf-8")


def write_sitemap(
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    base_url: str = "https://tenpo-pos-simulator.horie-ya-sukagawa.workers.dev",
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


def sync_static_policy_pages(
    master: Dict[str, Any],
    articles: List[Dict[str, Any]],
    curated_topics: List[Dict[str, Any]],
    asset_ver: str,
) -> None:
    for fname, key in (("about.html", "about"), ("privacy.html", "privacy")):
        p = SITE_DIR / fname
        if p.exists():
            txt = p.read_text(encoding="utf-8")
            txt = re.sub(r"(\./assets/styles\.css)(?:\?v=[a-f0-9]+)?", rf"\1?v={asset_ver}", txt)
            if "<!-- FOOTER_DIR_START -->" in txt and "<!-- FOOTER_DIR_END -->" in txt:
                txt = re.sub(
                    r"<!-- FOOTER_DIR_START -->.*?<!-- FOOTER_DIR_END -->",
                    render_footer_html(master, articles, curated_topics, ".", key),
                    txt,
                    flags=re.DOTALL,
                )
            p.write_text(txt, encoding="utf-8")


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

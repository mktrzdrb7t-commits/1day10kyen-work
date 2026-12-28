from __future__ import annotations

import hashlib
import html
import json
import re
from pathlib import Path
from typing import Any, Dict, List


ROOT_DIR = Path(__file__).resolve().parent.parent
PROVIDERS_PATH = ROOT_DIR / "data" / "providers.json"
VERIFIED_DIR = ROOT_DIR / "data" / "verified_articles"
SITE_DIR = ROOT_DIR / "site"
GUIDES_DIR = SITE_DIR / "guides"


def esc(text: Any) -> str:
    return html.escape(str(text), quote=True)


def compute_asset_version() -> str:
    h = hashlib.sha256()
    for name in ("styles.css", "providers-data.js", "simulator.js"):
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


def render_guide_html(article: Dict[str, Any], master: Dict[str, Any], asset_ver: str = "1") -> str:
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

    pr_notice = esc(master["compliance_rules"]["mandatory_pr_disclosure"])
    disclaimer = esc(master["compliance_rules"]["disclaimer"])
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
        <a href="../index.html">総合トップ</a>
        <a href="#calculator-section">専用試算</a>
        <a href="#ranking-section">比較結果</a>
      </div>
      <span class="nav-pr-pill"><span class="pr-badge">PR</span>広告を含みます</span>
    </div>
  </nav>

  <header class="editorial-hero">
    <div class="layout-frame">
      <div class="hero-dateline">
        <nav class="breadcrumb" aria-label="パンくずリスト">
          <a href="../index.html">トップ</a>
          <span class="breadcrumb-sep">/</span>
          <span>{esc(article['industry_label'])}の試算ガイド</span>
        </nav>
        <span>公式料金確認日：<strong class="tabular">{verified_date}</strong></span>
      </div>
      <h1 class="hero-title">{esc(article['title'])}</h1>
      <p class="hero-lead">{esc(article['meta_description'])}</p>
    </div>
  </header>

  <main class="layout-frame main-content">
    <!-- Mandatory PR Disclosure enforced at HTML template level -->
    <div class="pr-bar" role="note" aria-label="広告表記">
      <div><span class="pr-badge pr-badge-inline">PR</span>{pr_notice}</div>
      <div>初期設定：月商{int(article.get('preset_sales_man', 180))}万円・比率{int(article.get('preset_cashless_ratio', 60))}%</div>
    </div>

    <section class="card" aria-label="このページの試算要点">
      <h2 class="sub-heading">{esc(article['industry_label'])}モデルケースの要点</h2>
      <ul style="margin:var(--space-0);padding-left:var(--space-6);display:grid;gap:var(--space-2);color:var(--ink-soft);">
        {summary_lis}
      </ul>
    </section>

    <!-- Industry-Preset Interactive Calculator -->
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
        <strong>参照した各社公式料金ページ（一次情報）：</strong>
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

    <div style="margin-top:var(--space-6);">
      <a href="../index.html" class="btn-secondary">
        ← 総合トップページへ戻る
      </a>
    </div>

    <footer class="site-footer">
      <p>※免責事項：{disclaimer}</p>
      <div class="footer-inner">
        <nav class="footer-links" aria-label="フッターリンク">
          <a class="footer-link" href="../index.html">トップページ</a>
          <a class="footer-link" href="../about.html">運営方針・試算基準</a>
          <a class="footer-link" href="../privacy.html">プライバシーポリシー・免責事項</a>
        </nav>
        <span>店舗DX損益ラボ</span>
      </div>
    </footer>
  </main>

  <script src="../assets/providers-data.js?v={asset_ver}"></script>
  <script src="../assets/simulator.js?v={asset_ver}"></script>
</body>
</html>
"""


def _render_guide_card(a: Dict[str, Any]) -> str:
    return (
        f"          <a class='guide-link-card' href='./guides/{esc(a['slug'])}.html'>"
        f"<span class='guide-link-meta'>"
        f"{esc(a['industry_label'])}（月商{int(a.get('preset_sales_man', 150))}万円・比率{int(a.get('preset_cashless_ratio', 60))}%）"
        f"</span>"
        f"<span class='guide-link-title'>{esc(a['title'])}</span>"
        f"<span class='guide-link-cta'>この業種の条件で試算する →</span>"
        f"</a>"
    )


def update_index_guides_list(articles: List[Dict[str, Any]], verified_date: str, asset_ver: str = "1") -> None:
    index_path = SITE_DIR / "index.html"
    content = index_path.read_text(encoding="utf-8")

    primary_articles = articles[:8]
    extra_articles = articles[8:]
    primary_html = "\n".join(_render_guide_card(a) for a in primary_articles)

    more_block = ""
    if extra_articles:
        extra_html = "\n".join(_render_guide_card(a) for a in extra_articles)
        more_block = (
            f"\n        <details class=\"card\" style=\"margin-top:var(--space-3);padding:var(--space-4);\">\n"
            f"          <summary style=\"cursor:pointer;font-weight:700;font-size:var(--text-label-size);min-height:var(--target-min);display:flex;align-items:center;\">"
            f"さらに他の業種別シミュレーターを見る（残り{len(extra_articles)}業種・全{len(articles)}業種）"
            f"</summary>\n"
            f"          <div class=\"guide-grid\" style=\"margin-top:var(--space-3);\">\n{extra_html}\n          </div>\n"
            f"        </details>"
        )

    replacement = (
        f"<!-- GUIDES_LIST_START -->\n"
        f"        <div id=\"guides-list\" class=\"guide-grid\">\n{primary_html}\n        </div>{more_block}\n"
        f"        <!-- GUIDES_LIST_END -->"
    )
    if "<!-- GUIDES_LIST_START -->" in content and "<!-- GUIDES_LIST_END -->" in content:
        content = re.sub(
            r"<!-- GUIDES_LIST_START -->.*?<!-- GUIDES_LIST_END -->",
            replacement,
            content,
            flags=re.DOTALL,
        )
    else:
        content = re.sub(
            r'<section[^>]*aria-label="業種別・売上規模別の専用シミュレーター一覧">.*?</section>',
            (
                '<section style="margin-top:28px;" aria-label="業種別・売上規模別の専用シミュレーター一覧">\n'
                '        <h2 style="font-size:1.15rem;">業種・売上規模別の専用損益分岐ガイド（AI監査済み）</h2>\n'
                f"        {replacement}\n"
                "      </section>"
            ),
            content,
            flags=re.DOTALL,
        )
    content = re.sub(
        r'(<(?:span|strong) class="tabular" id="verified-date">).*?(</(?:span|strong)>)',
        rf"\g<1>{esc(verified_date)}\g<2>",
        content,
    )
    content = re.sub(r'(\./assets/styles\.css)(?:\?v=[a-f0-9]+)?', rf"\1?v={asset_ver}", content)
    content = re.sub(r'(\./assets/providers-data\.js)(?:\?v=[a-f0-9]+)?', rf"\1?v={asset_ver}", content)
    content = re.sub(r'(\./assets/simulator\.js)(?:\?v=[a-f0-9]+)?', rf"\1?v={asset_ver}", content)
    index_path.write_text(content, encoding="utf-8")


def write_sitemap(
    articles: List[Dict[str, Any]],
    base_url: str = "https://tenpo-pos-simulator.horie-ya-sukagawa.workers.dev",
) -> None:
    urls = [
        f"{base_url}/",
        f"{base_url}/about.html",
        f"{base_url}/privacy.html",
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


def sync_static_policy_pages(asset_ver: str) -> None:
    for fname in ("about.html", "privacy.html"):
        p = SITE_DIR / fname
        if p.exists():
            txt = p.read_text(encoding="utf-8")
            txt = re.sub(r'(\./assets/styles\.css)(?:\?v=[a-f0-9]+)?', rf"\1?v={asset_ver}", txt)
            p.write_text(txt, encoding="utf-8")


def build_all() -> List[str]:
    master = json.loads(PROVIDERS_PATH.read_text(encoding="utf-8"))
    sync_providers_js(master)
    asset_ver = compute_asset_version()

    VERIFIED_DIR.mkdir(parents=True, exist_ok=True)
    GUIDES_DIR.mkdir(parents=True, exist_ok=True)

    articles: List[Dict[str, Any]] = []
    for json_file in sorted(VERIFIED_DIR.glob("*.json")):
        article = json.loads(json_file.read_text(encoding="utf-8"))
        articles.append(article)
        out_html = GUIDES_DIR / f"{article['slug']}.html"
        out_html.write_text(render_guide_html(article, master, asset_ver), encoding="utf-8")

    update_index_guides_list(articles, master["last_verified_date"], asset_ver)
    sync_static_policy_pages(asset_ver)
    write_sitemap(articles)
    return [a["slug"] for a in articles]


if __name__ == "__main__":
    built = build_all()
    print(f"Built {len(built)} verified guide pages: {', '.join(built)}")

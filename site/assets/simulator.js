(function () {
  'use strict';

  const yenFmt = new Intl.NumberFormat('ja-JP');
  function formatYen(n) {
    return yenFmt.format(Math.round(n)) + '円';
  }
  function formatMan(yen) {
    const man = yen / 10000;
    return (Math.round(man * 10) / 10).toLocaleString('ja-JP') + '万円';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const ICON_COPY = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICON_PRINT = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';

  const PRESETS = {
    salon: { label: '美容室', sales: 180, ratio: 65, mode: '3.24', priority: 'cost' },
    cafe: { label: '個人カフェ', sales: 90, ratio: 50, mode: '0', priority: 'cost' },
    dining: { label: '居酒屋・飲食', sales: 300, ratio: 65, mode: '3.24', priority: 'pos' },
    clinic: { label: '歯科・整体', sales: 280, ratio: 55, mode: '3.24', priority: 'cashflow' },
    apparel: { label: 'アパレル・小売', sales: 220, ratio: 75, mode: '3.24', priority: 'pos' }
  };

  const BRAND_META = {
    smaregi_paygate: {
      pills: ['主要カード 1.98%〜', 'レシート印刷一体型', 'スマレジPOS連携'],
      microcopy: '公式サイトで端末キャンペーン条件と導入見積もりを無料確認できます'
    },
    stores_standard: {
      pills: ['主要カード 1.98%', 'スタンダード端末無償', 'EC在庫連携'],
      microcopy: '公式サイトでスタンダード／フリープランの適用条件を確認できます'
    },
    airpay: {
      pills: ['月額固定費 0円', '振込手数料 0円', '対応ブランド国内最大級'],
      microcopy: 'ディスカウントプログラム（2.48%）の対象条件を公式サイトで確認できます'
    },
    square: {
      pills: ['月額固定費 0円', '最短翌営業日入金', 'スマホタッチ決済対応'],
      microcopy: 'オンライン3分登録・初期費用0円でアカウント作成できます'
    }
  };

  function buildBreakEvenSvg(monthlyCardYen, breakevenYen) {
    const W = 520;
    const H = 200;
    const padL = 48;
    const padR = 20;
    const padT = 22;
    const padB = 32;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxVol = 2000000;
    const maxCost = 54000;
    const clampedVol = Math.min(maxVol, Math.max(80000, monthlyCardYen));

    const xOf = (vol) => padL + (vol / maxVol) * plotW;
    const yOf = (cost) => padT + plotH - (Math.min(maxCost, cost) / maxCost) * plotH;

    const x0 = xOf(0);
    const xMax = xOf(maxVol);
    const xBreak = xOf(breakevenYen);
    const yBreak = yOf(breakevenYen * 0.0248);

    const freeY0 = yOf(0);
    const freeYMax = yOf(maxVol * 0.0248);
    const paidY0 = yOf(3300);
    const paidYMax = yOf(3300 + maxVol * 0.0198);

    const userX = xOf(clampedVol);
    const userBestCost = Math.min(clampedVol * 0.0248, 3300 + clampedVol * 0.0198);
    const userY = yOf(userBestCost);
    const labelX = userX > W - 126 ? userX - 94 : userX + 8;

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="月間カード決済66万円の損益分岐グラフ">
        <rect x="${padL}" y="${padT}" width="${xBreak - padL}" height="${plotH}" fill="var(--brand-soft)" opacity="0.65" />
        <rect x="${xBreak}" y="${padT}" width="${xMax - xBreak}" height="${plotH}" fill="var(--positive-bg)" opacity="0.75" />

        <line x1="${padL}" y1="${yOf(20000)}" x2="${xMax}" y2="${yOf(20000)}" stroke="var(--border)" stroke-dasharray="2 3" />
        <line x1="${padL}" y1="${yOf(40000)}" x2="${xMax}" y2="${yOf(40000)}" stroke="var(--border)" stroke-dasharray="2 3" />

        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--border-strong)" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${xMax}" y2="${padT + plotH}" stroke="var(--border-strong)" />

        <line x1="${xBreak}" y1="${padT}" x2="${xBreak}" y2="${padT + plotH}" stroke="var(--caution)" stroke-width="1.4" stroke-dasharray="4 3" />
        <text x="${xBreak}" y="${padT - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--caution)">損益分岐点 66万円</text>

        <line x1="${x0}" y1="${freeY0}" x2="${xMax}" y2="${freeYMax}" stroke="var(--brand)" stroke-width="2.2" />
        <line x1="${x0}" y1="${paidY0}" x2="${xMax}" y2="${paidYMax}" stroke="var(--positive)" stroke-width="2.4" />

        <circle cx="${xBreak}" cy="${yBreak}" r="4" fill="var(--surface)" stroke="var(--caution)" stroke-width="2" />

        <line x1="${userX}" y1="${userY}" x2="${userX}" y2="${padT + plotH}" stroke="var(--accent)" stroke-width="1.3" stroke-dasharray="2 2" />
        <circle cx="${userX}" cy="${userY}" r="5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.8" />

        <rect x="${labelX - 4}" y="${Math.max(padT + 4, userY - 24)}" width="90" height="20" rx="3" fill="var(--ink)" />
        <text x="${labelX + 41}" y="${Math.max(padT + 18, userY - 10)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--surface)">
          お店: ${Math.round(monthlyCardYen / 10000)}万円
        </text>

        <text x="${(padL + xBreak) / 2}" y="${padT + plotH - 8}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--brand)">0円プラン有利</text>
        <text x="${(xBreak + xMax) / 2}" y="${padT + plotH - 8}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--positive)">1.98%プラン有利</text>

        <text x="${padL - 6}" y="${yOf(40000) + 3}" text-anchor="end" font-size="10" fill="var(--ink-faint)">4万円</text>
        <text x="${padL - 6}" y="${yOf(20000) + 3}" text-anchor="end" font-size="10" fill="var(--ink-faint)">2万円</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="10" fill="var(--ink-faint)">0円</text>

        <text x="${padL}" y="${H - 8}" text-anchor="start" font-size="10" fill="var(--ink-faint)">月0円</text>
        <text x="${xOf(1000000)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--ink-faint)">月100万円</text>
        <text x="${xMax}" y="${H - 8}" text-anchor="end" font-size="10" fill="var(--ink-faint)">月200万円+</text>
      </svg>
    `;
  }

  function renderProviderCard(p, idx, oldAnnual, currentRatePct) {
    const meta = BRAND_META[p.id] || { pills: [], microcopy: '' };
    const badgeClass = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : '';
    const badgeLabel = idx === 0 ? '第1候補（最適）' : idx === 1 ? '第2候補（同時比較推奨）' : `第${idx + 1}候補`;
    const targetHref = p.affiliate_url.includes('REPLACE_WITH_') ? p.official_pricing_url : p.affiliate_url;
    const savedVsOld = oldAnnual > p.annualFeeYen ? oldAnnual - p.annualFeeYen : 0;

    const subActions = Array.isArray(p.sub_actions)
      ? p.sub_actions.filter((sa) => sa && sa.url && !sa.url.includes('REPLACE_WITH_'))
      : [];
    const subActionsHtml = subActions.length > 0 ? `
      <div class="sub-cta-grid">
        ${subActions.map((sa) => `
          <a class="sub-cta-link" href="${escapeHtml(sa.url)}" target="_blank" rel="sponsored noopener noreferrer">
            <span>${escapeHtml(sa.label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
          </a>
        `).join('')}
      </div>
    ` : '';

    return `
      <article class="provider-card ${idx === 0 ? 'is-rank-1' : ''}">
        <div class="provider-header">
          <div>
            <div class="rank-row">
              <span class="rank-tag ${badgeClass}">${badgeLabel}</span>
              ${savedVsOld > 0 ? `<span class="savings-pill tabular">${currentRatePct}%契約比：年間 −${formatYen(savedVsOld)}</span>` : ''}
            </div>
            <h3 class="provider-name">${escapeHtml(p.name)}</h3>
          </div>
          <div class="cost-box tabular">
            <div style="font-size:11px;color:var(--ink-faint);font-weight:600;">年間実質負担（手数料＋月額）</div>
            <div class="cost-figure">${formatYen(p.annualFeeYen)}<span style="font-size:12px;font-weight:600;"> / 年</span></div>
            <div style="font-size:11.5px;color:var(--ink-faint);">3年累計目安：${formatYen(p.threeYearYen)}</div>
          </div>
        </div>

        ${meta.pills.length > 0 ? `
          <div class="feature-pills">
            ${meta.pills.map((pill) => `<span class="feature-pill">${escapeHtml(pill)}</span>`).join('')}
          </div>
        ` : ''}

        <div class="spec-grid">
          <div><span class="spec-cell-label">月額固定費</span><strong class="tabular">${formatYen(p.monthly_fee_yen)}</strong></div>
          <div><span class="spec-cell-label">主要カード料率</span><strong>${escapeHtml(p.rate_display)}</strong></div>
          <div><span class="spec-cell-label">入金サイクル</span><strong>${escapeHtml(p.payout_cycle)}</strong></div>
        </div>

        <p style="margin:0 0 var(--space-050);font-size:13.5px;font-weight:700;color:var(--ink);">${escapeHtml(p.highlight_tag)}</p>
        <p style="margin:0 0 var(--space-200);font-size:12px;color:var(--ink-soft);">
          端末・適用条件：${escapeHtml(p.terminal_note)} ／ ${escapeHtml(p.eligibility_note)}
        </p>

        <a class="cta-button ${idx === 0 ? 'is-hot' : ''}" href="${escapeHtml(targetHref)}" target="_blank" rel="sponsored noopener noreferrer">
          <span>${escapeHtml(p.cta_label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
        </a>
        ${meta.microcopy ? `<p class="cta-microcopy">${escapeHtml(meta.microcopy)}</p>` : ''}
        ${subActionsHtml}
      </article>
    `;
  }

  function initSimulator() {
    const root = document.getElementById('simulator-root');
    const data = window.POS_SIMULATOR_DATA;
    if (!root || !data || !Array.isArray(data.providers)) return;

    const initSales = Number(root.dataset.presetSales || 180);
    const initRatio = Number(root.dataset.presetRatio || 65);
    const initMode = root.dataset.presetMode || '3.24';
    const initPriority = root.dataset.presetPriority || 'cost';
    const breakevenYen = Number(data.breakeven_monthly_card_yen || 660000);

    root.innerHTML = `
      <div class="workbench-grid" id="calculator-section">
        <!-- Supporting Left Control Pane (Sticky on Expanded 840px+) -->
        <aside class="pane-controls" aria-label="試算条件の入力">
          <div class="control-pane-card">
            <div class="control-pane-head">
              <h2>試算条件を入力</h2>
              <div style="font-size:12px;color:var(--ink-faint);">個人情報不要・スライダー連動</div>
            </div>

            <div>
              <div class="field-label" style="margin-bottom:var(--space-100);"><span>業種プリセット</span></div>
              <div class="preset-compact-grid" role="group" aria-label="業種別プリセット選択">
                ${Object.entries(PRESETS).map(([key, p]) => `
                  <button type="button" class="preset-chip" data-preset="${key}" aria-pressed="false">
                    ${escapeHtml(p.label)}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-sales">
                <span>月間総売上（税込目安）</span>
                <output id="out-sales" for="sim-sales" class="tabular">${initSales}万円</output>
              </label>
              <div class="range-hit-wrap">
                <input id="sim-sales" type="range" min="40" max="800" step="10" value="${initSales}" />
              </div>
              <div class="slider-ticks tabular"><span>40万</span><span>200万</span><span>400万</span><span>800万</span></div>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-ratio">
                <span>キャッシュレス比率</span>
                <output id="out-ratio" for="sim-ratio" class="tabular">${initRatio}%</output>
              </label>
              <div class="range-hit-wrap">
                <input id="sim-ratio" type="range" min="15" max="95" step="5" value="${initRatio}" />
              </div>
              <div class="slider-ticks tabular"><span>15%</span><span>40%</span><span>65%</span><span>95%</span></div>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-mode"><span>現在のご状況</span></label>
              <select id="sim-mode" class="field-select">
                <option value="3.24" ${initMode === '3.24' ? 'selected' : ''}>既存契約の見直し（3.24%前後）</option>
                <option value="3.74" ${initMode === '3.74' ? 'selected' : ''}>既存契約の見直し（3.74%前後）</option>
                <option value="0" ${initMode === '0' ? 'selected' : ''}>新規開業・初めて導入する</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-priority"><span>重視したい軸</span></label>
              <select id="sim-priority" class="field-select">
                <option value="cost" ${initPriority === 'cost' ? 'selected' : ''}>年間コストを最安にしたい</option>
                <option value="cashflow" ${initPriority === 'cashflow' ? 'selected' : ''}>入金スピード重視（翌日入金）</option>
                <option value="pos" ${initPriority === 'pos' ? 'selected' : ''}>POS連携・レシート一体型</option>
              </select>
            </div>

            <div class="action-toolbar" style="margin-top:0;padding-top:var(--space-150);border-top:1px solid var(--border);">
              <button type="button" id="btn-copy-memo" class="btn-secondary" style="flex:1;">
                ${ICON_COPY} 検討メモ
              </button>
              <button type="button" id="btn-print-pdf" class="btn-secondary" style="flex:1;">
                ${ICON_PRINT} PDF印刷
              </button>
            </div>
            <div id="copy-feedback" style="font-size:12px;color:var(--positive);font-weight:700;min-height:18px;"></div>
          </div>
        </aside>

        <!-- Primary Right Results Dashboard (KPI Strip -> Progressive Disclosure Tabs) -->
        <div class="pane-results" id="ranking-section">
          <!-- 1. Top 3-KPI Summary Strip -->
          <section class="kpi-strip" aria-live="polite" aria-label="試算結果サマリー">
            <div class="kpi-card is-primary">
              <div id="kpi-1-label" class="kpi-card-label">年間コスト改善目安</div>
              <div id="kpi-1-val" class="kpi-card-num tabular"></div>
              <div id="kpi-1-sub" class="kpi-card-sub"></div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card-label">損益分岐の判定（分岐：月66万）</div>
              <div id="kpi-2-val" class="kpi-card-num" style="font-size:1.05rem;"></div>
              <div id="kpi-2-sub" class="kpi-card-sub tabular"></div>
            </div>
            <div class="kpi-card">
              <div id="kpi-3-label" class="kpi-card-label">3年間累計インパクト</div>
              <div id="kpi-3-val" class="kpi-card-num tabular"></div>
              <div id="kpi-3-sub" class="kpi-card-sub">手元に残る純利益の目安</div>
            </div>
          </section>

          <!-- 2. Progressive Disclosure Segmented Tabs -->
          <div class="result-tabs" role="tablist" aria-label="比較結果の表示切替">
            <button type="button" class="result-tab-btn" role="tab" id="tab-ranking" aria-controls="panel-ranking" aria-selected="true">
              おすすめ順ランキング
            </button>
            <button type="button" class="result-tab-btn" role="tab" id="tab-charts" aria-controls="panel-charts" aria-selected="false">
              66万円分岐グラフ・棒比較
            </button>
            <button type="button" class="result-tab-btn" role="tab" id="tab-matrix" aria-controls="panel-matrix" aria-selected="false">
              4社スペック一覧表
            </button>
          </div>

          <!-- Tab Panel 1: Top Ranked Cards (#1 & #2 Featured, #3 & #4 Progressive Disclosure) -->
          <div id="panel-ranking" class="tab-panel" role="tabpanel" aria-labelledby="tab-ranking">
            <div id="sim-top2-list" class="provider-list"></div>
            <details class="more-providers-toggle" id="more-providers-details">
              <summary>
                <span>第3候補・第4候補の詳細も比較する（残り2社）</span>
                <span aria-hidden="true">+</span>
              </summary>
              <div id="sim-rest-list" class="provider-list"></div>
            </details>
            <div id="sim-cross-sell-list"></div>
          </div>

          <!-- Tab Panel 2: Visual Break-Even SVG Chart + Annual Cost Bars -->
          <div id="panel-charts" class="tab-panel" role="tabpanel" aria-labelledby="tab-charts" hidden>
            <div class="card">
              <div class="chart-header">
                <span>月間コストの交差グラフ（分岐点：月66万円）</span>
                <div class="chart-legend">
                  <span><i class="legend-line" style="background:var(--brand);"></i>月額0円 (2.48%)</span>
                  <span><i class="legend-line" style="background:var(--positive);"></i>月額3,300円 (1.98%)</span>
                </div>
              </div>
              <div id="sim-svg-chart" class="svg-chart-wrap"></div>
              <p id="sim-chart-caption" style="margin:var(--space-150) 0 0;font-size:13px;color:var(--ink-soft);"></p>

              <div class="chart-block" style="margin-top:var(--space-300);">
                <div class="chart-header">
                  <span>年間実質負担額の視覚比較（手数料＋月額固定費）</span>
                  <span style="font-size:11.5px;color:var(--ink-faint);font-weight:500;">棒が短いほどお得</span>
                </div>
                <div id="sim-bar-compare" class="bar-compare-list tabular"></div>
              </div>
            </div>
          </div>

          <!-- Tab Panel 3: Live Calculated 4-Company Matrix -->
          <div id="panel-matrix" class="tab-panel" role="tabpanel" aria-labelledby="tab-matrix" hidden>
            <div class="card">
              <div class="chart-header">
                <span>この試算条件での主要4社・横並び比較表</span>
                <span style="font-size:11.5px;color:var(--ink-faint);font-weight:500;">スライダーに連動して年間負担を再計算</span>
              </div>
              <div class="table-scroll">
                <table class="comp-table tabular">
                  <thead>
                    <tr>
                      <th>順位・サービス</th>
                      <th>月額固定費</th>
                      <th>主要カード料率</th>
                      <th>年間実質負担</th>
                      <th>公式・資料</th>
                    </tr>
                  </thead>
                  <tbody id="sim-live-table-body"></tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    let stickyBar = document.getElementById('mobile-sticky-verdict');
    if (!stickyBar) {
      stickyBar = document.createElement('div');
      stickyBar.id = 'mobile-sticky-verdict';
      stickyBar.className = 'mobile-sticky-bar';
      stickyBar.innerHTML = `
        <div style="min-width:0;">
          <div style="font-size:10.5px;opacity:0.75;">現在の試算結果</div>
          <div id="sticky-bar-text" class="tabular" style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
        </div>
        <a href="#ranking-section" class="mobile-sticky-cta">結果を見る</a>
      `;
      document.body.appendChild(stickyBar);
    }

    const salesEl = document.getElementById('sim-sales');
    const ratioEl = document.getElementById('sim-ratio');
    const modeEl = document.getElementById('sim-mode');
    const priorityEl = document.getElementById('sim-priority');
    const outSales = document.getElementById('out-sales');
    const outRatio = document.getElementById('out-ratio');

    const kpi1Label = document.getElementById('kpi-1-label');
    const kpi1Val = document.getElementById('kpi-1-val');
    const kpi1Sub = document.getElementById('kpi-1-sub');
    const kpi2Val = document.getElementById('kpi-2-val');
    const kpi2Sub = document.getElementById('kpi-2-sub');
    const kpi3Label = document.getElementById('kpi-3-label');
    const kpi3Val = document.getElementById('kpi-3-val');

    const top2List = document.getElementById('sim-top2-list');
    const restList = document.getElementById('sim-rest-list');
    const svgChartEl = document.getElementById('sim-svg-chart');
    const chartCaptionEl = document.getElementById('sim-chart-caption');
    const barCompareEl = document.getElementById('sim-bar-compare');
    const liveTableBody = document.getElementById('sim-live-table-body');
    const stickyText = document.getElementById('sticky-bar-text');
    const presetButtons = root.querySelectorAll('.preset-chip');
    const tabButtons = root.querySelectorAll('.result-tab-btn');
    const tabPanels = root.querySelectorAll('.tab-panel');
    const copyBtn = document.getElementById('btn-copy-memo');
    const printBtn = document.getElementById('btn-print-pdf');
    const copyFeedback = document.getElementById('copy-feedback');

    let latestMemoText = '';

    // Tab switching
    tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('aria-controls');
        tabButtons.forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
        tabPanels.forEach((p) => { p.hidden = p.id !== targetId; });
      });
    });

    function updateCalculation() {
      const salesMan = Number(salesEl.value);
      const ratioPct = Number(ratioEl.value);
      const currentRatePct = Number(modeEl.value);
      const priority = priorityEl.value;

      const monthlyCardMan = Math.round(salesMan * (ratioPct / 100));
      const monthlyCardYen = salesMan * 10000 * (ratioPct / 100);
      const annualCardYen = monthlyCardYen * 12;

      outSales.textContent = `${salesMan}万円`;
      outRatio.textContent = `${ratioPct}%（月${monthlyCardMan}万）`;

      const ranked = data.providers.map((p) => {
        const annualFeeYen = Math.round(annualCardYen * p.card_fee_rate + p.monthly_fee_yen * 12);
        const threeYearYen = annualFeeYen * 3;
        let sortScore = annualFeeYen;
        if (priority === 'cashflow' && p.cashflow_strength) sortScore -= 45000;
        if (priority === 'pos' && p.pos_strength && p.monthly_fee_yen > 0) sortScore -= 20000;
        return { ...p, annualFeeYen, threeYearYen, sortScore };
      }).sort((a, b) => a.sortScore - b.sortScore);

      const lowestCost = [...ranked].sort((a, b) => a.annualFeeYen - b.annualFeeYen)[0];
      const freeTierAnnual = Math.round(annualCardYen * 0.0248);
      const paidTierAnnual = Math.round(annualCardYen * 0.0198 + 3300 * 12);
      const tierGapYen = Math.abs(freeTierAnnual - paidTierAnnual);
      const oldAnnual = currentRatePct > 0 ? Math.round(annualCardYen * (currentRatePct / 100)) : 0;

      if (monthlyCardYen >= breakevenYen) {
        kpi2Val.textContent = '1.98%プランが有利';
        kpi2Sub.textContent = `月間決済 約${monthlyCardMan}万円（66万超過）`;
        if (currentRatePct > 0) {
          const saved = Math.max(0, oldAnnual - lowestCost.annualFeeYen);
          kpi1Label.textContent = `旧${currentRatePct}%からの年間改善`;
          kpi1Val.textContent = `+${formatYen(saved)}`;
          kpi1Sub.textContent = `月額0円プラン比でも年約${formatYen(tierGapYen)}お得`;
          kpi3Label.textContent = '3年間累計の改善目安';
          kpi3Val.textContent = `+約 ${formatMan(saved * 3)}`;
          chartCaptionEl.textContent = `月間決済額（約${monthlyCardMan}万円）は損益分岐点の66万円を超えているため、月額3,300円の1.98%プランへ見直すことで年間約${formatYen(saved)}手残りが増える試算です。`;
          stickyText.textContent = `年間 +${formatYen(saved)} 改善（1位: ${ranked[0].short_name}）`;
        } else {
          kpi1Label.textContent = '月額0円プランとの年間差額';
          kpi1Val.textContent = `+${formatYen(tierGapYen)}`;
          kpi1Sub.textContent = '1.98%プランの方が実質負担が安い';
          kpi3Label.textContent = '3年間累計の差額目安';
          kpi3Val.textContent = `+約 ${formatMan(tierGapYen * 3)}`;
          chartCaptionEl.textContent = `月間決済額（約${monthlyCardMan}万円）が66万円を上回るため、固定費3,300円を支払っても1.98%プランの方が年間約${formatYen(tierGapYen)}お得になります。`;
          stickyText.textContent = `1.98%プランが年+${formatYen(tierGapYen)}お得`;
        }
      } else {
        kpi2Val.textContent = '月額0円プランが有利';
        kpi2Sub.textContent = `月間決済 約${monthlyCardMan}万円（66万未満）`;
        kpi1Label.textContent = '固定費0円による年間節約';
        kpi1Val.textContent = `+${formatYen(tierGapYen)}`;
        kpi1Sub.textContent = '月額3,300円プランより低リスク';
        kpi3Label.textContent = '3年間累計の節約目安';
        kpi3Val.textContent = `約 ${formatMan(tierGapYen * 3)}`;
        chartCaptionEl.textContent = `月間決済額（約${monthlyCardMan}万円）は分岐点66万円未満のため、まずは固定費0円のAirペイ・Squareから始めるのが最も合理的です。`;
        stickyText.textContent = `月額0円プラン有利（1位: ${ranked[0].short_name}）`;
      }

      // Render Panel 1: Featured Top 2 + Progressive Disclosure Rest
      top2List.innerHTML = ranked.slice(0, 2).map((p, idx) => renderProviderCard(p, idx, oldAnnual, currentRatePct)).join('');
      restList.innerHTML = ranked.slice(2).map((p, idx) => renderProviderCard(p, idx + 2, oldAnnual, currentRatePct)).join('');

      // Cross-sell card
      const crossSellRoot = document.getElementById('sim-cross-sell-list');
      const crossSells = Array.isArray(data.cross_sell_offers)
        ? data.cross_sell_offers.filter((cs) => cs && cs.affiliate_url && !cs.affiliate_url.includes('REPLACE_WITH_'))
        : [];
      if (crossSellRoot) {
        crossSellRoot.innerHTML = crossSells.map((cs) => `
          <aside class="cross-sell-box" aria-label="あわせて検討される店舗業務ツール">
            <div style="margin-bottom:var(--space-075);">
              <span class="rank-tag rank-2">${escapeHtml(cs.badge || '店舗業務の同時見直し')}</span>
            </div>
            <h3 style="font-family:var(--font-serif);margin:var(--space-050) 0 var(--space-075);font-size:1.02rem;">${escapeHtml(cs.title)}</h3>
            <p style="margin:0 0 var(--space-150);font-size:13px;color:var(--ink-soft);">${escapeHtml(cs.description)}</p>
            <a class="sub-cta-link" style="width:100%;" href="${escapeHtml(cs.affiliate_url)}" target="_blank" rel="sponsored noopener noreferrer">
              <span>${escapeHtml(cs.cta_label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
            </a>
          </aside>
        `).join('');
      }

      // Render Panel 2: SVG Chart + Horizontal Cost Bars
      svgChartEl.innerHTML = buildBreakEvenSvg(monthlyCardYen, breakevenYen);
      const barItems = [];
      if (currentRatePct > 0) {
        barItems.push({ label: `現在の契約そのまま（${currentRatePct}%想定）`, cost: oldAnnual, kind: 'is-legacy' });
      }
      [...ranked].sort((a, b) => a.annualFeeYen - b.annualFeeYen).forEach((p, i) => {
        barItems.push({
          label: `${p.short_name}（${p.monthly_fee_yen === 0 ? '月額0円' : '月額3,300円'}・${(p.card_fee_rate * 100).toFixed(2)}%）`,
          cost: p.annualFeeYen,
          kind: i === 0 || p.annualFeeYen === lowestCost.annualFeeYen ? 'is-best' : 'is-alt'
        });
      });
      const maxBarCost = Math.max(...barItems.map((b) => b.cost), 1);
      barCompareEl.innerHTML = barItems.map((item) => {
        const pct = Math.max(12, Math.round((item.cost / maxBarCost) * 100));
        const costColor = item.kind === 'is-legacy' ? 'color:var(--negative);' : item.kind === 'is-best' ? 'color:var(--positive);' : '';
        return `
          <div class="bar-row">
            <div class="bar-row-top">
              <span style="font-weight:${item.kind === 'is-best' || item.kind === 'is-legacy' ? '700' : '500'};">${escapeHtml(item.label)}</span>
              <strong style="${costColor}">${formatYen(item.cost)} / 年</strong>
            </div>
            <div class="bar-track"><div class="bar-fill ${item.kind}" style="width:${pct}%;"></div></div>
          </div>
        `;
      }).join('');

      // Render Panel 3: Live 4-Company Comparison Matrix
      liveTableBody.innerHTML = ranked.map((p, idx) => {
        const targetHref = p.affiliate_url.includes('REPLACE_WITH_') ? p.official_pricing_url : p.affiliate_url;
        return `
          <tr>
            <td><span class="rank-tag ${idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : ''}" style="margin-right:6px;">${idx + 1}位</span><strong>${escapeHtml(p.short_name)}</strong></td>
            <td>${formatYen(p.monthly_fee_yen)}</td>
            <td><span class="rate-em">${(p.card_fee_rate * 100).toFixed(2)}%</span></td>
            <td><strong>${formatYen(p.annualFeeYen)}</strong></td>
            <td><a href="${escapeHtml(targetHref)}" target="_blank" rel="sponsored noopener noreferrer" style="color:var(--brand);font-weight:700;text-decoration:underline;">[PR] 詳細を見る</a></td>
          </tr>
        `;
      }).join('');

      latestMemoText = [
        `【店舗キャッシュレス決済 損益分岐試算メモ】`,
        `・試算条件：月商${salesMan}万円 / キャッシュレス比率${ratioPct}%（月間決済額 約${monthlyCardMan}万円）`,
        `・判定結果：${kpi2Val.textContent}`,
        `・第1候補：${ranked[0].name}（年間実質負担 約${formatYen(ranked[0].annualFeeYen)}）`,
        `・第2候補：${ranked[1].name}（年間実質負担 約${formatYen(ranked[1].annualFeeYen)}）`,
        `※データ基準日：${data.last_verified_date}（最新条件は各公式サイトにてご確認ください）`
      ].join('\n');
    }

    function applyPreset(key) {
      const preset = PRESETS[key];
      if (!preset) return;
      salesEl.value = preset.sales;
      ratioEl.value = preset.ratio;
      modeEl.value = preset.mode;
      priorityEl.value = preset.priority;
      presetButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === key)));
      updateCalculation();
    }

    presetButtons.forEach((btn) => btn.addEventListener('click', () => applyPreset(btn.dataset.preset)));
    salesEl.addEventListener('input', updateCalculation);
    ratioEl.addEventListener('input', updateCalculation);
    modeEl.addEventListener('change', updateCalculation);
    priorityEl.addEventListener('change', updateCalculation);

    copyBtn.addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(latestMemoText).then(() => {
          copyFeedback.textContent = '検討メモをコピーしました';
          setTimeout(() => { copyFeedback.textContent = ''; }, 3000);
        });
      }
    });
    printBtn.addEventListener('click', () => window.print());

    window.addEventListener('scroll', () => {
      if (!stickyBar) return;
      stickyBar.classList.toggle('is-visible', window.scrollY > 360);
    }, { passive: true });

    updateCalculation();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSimulator);
  } else {
    initSimulator();
  }
})();

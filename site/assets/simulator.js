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
    salon: { label: '美容室・サロン', sales: 180, ratio: 65, mode: '3.24', priority: 'cost' },
    cafe: { label: '個人カフェ・喫茶店', sales: 90, ratio: 50, mode: '0', priority: 'cost' },
    dining: { label: '居酒屋・レストラン', sales: 300, ratio: 65, mode: '3.24', priority: 'pos' },
    clinic: { label: '歯科・整体院', sales: 280, ratio: 55, mode: '3.24', priority: 'cashflow' },
    apparel: { label: 'アパレル・雑貨店', sales: 220, ratio: 75, mode: '3.24', priority: 'pos' }
  };

  const BRAND_META = {
    smaregi_paygate: {
      pills: ['主要カード 1.98%〜', 'レシート印刷一体型端末', 'POSレジ「スマレジ」連携'],
      microcopy: '公式サイトで端末キャンペーン条件と導入見積もりを無料確認できます'
    },
    stores_standard: {
      pills: ['主要カード 1.98%', 'スタンダード契約で端末無償', 'ネットショップ在庫連携'],
      microcopy: '公式サイトでスタンダード／フリープランの適用条件を確認できます'
    },
    airpay: {
      pills: ['月額固定費 0円', '振込手数料 0円', '対応決済ブランド数 国内最大級'],
      microcopy: 'ディスカウントプログラム（2.48%）の対象条件を公式サイトで確認できます'
    },
    square: {
      pills: ['月額固定費 0円', '最短翌営業日入金', 'スマホタッチ決済で端末0円可'],
      microcopy: 'オンライン3分登録・初期費用0円でアカウント作成できます'
    }
  };

  function buildBreakEvenSvg(monthlyCardYen, breakevenYen) {
    // Clean Japanese financial press style SVG chart (Nikkei Visual Data aesthetic)
    const W = 440;
    const H = 178;
    const padL = 46;
    const padR = 16;
    const padT = 20;
    const padB = 30;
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
    const labelX = userX > W - 122 ? userX - 90 : userX + 8;

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="月間カード決済66万円の損益分岐グラフ">
        <rect x="${padL}" y="${padT}" width="${xBreak - padL}" height="${plotH}" fill="var(--brand-soft)" opacity="0.65" />
        <rect x="${xBreak}" y="${padT}" width="${xMax - xBreak}" height="${plotH}" fill="var(--positive-bg)" opacity="0.75" />

        <line x1="${padL}" y1="${yOf(20000)}" x2="${xMax}" y2="${yOf(20000)}" stroke="var(--border)" stroke-dasharray="2 3" />
        <line x1="${padL}" y1="${yOf(40000)}" x2="${xMax}" y2="${yOf(40000)}" stroke="var(--border)" stroke-dasharray="2 3" />

        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--border-strong)" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${xMax}" y2="${padT + plotH}" stroke="var(--border-strong)" />

        <line x1="${xBreak}" y1="${padT}" x2="${xBreak}" y2="${padT + plotH}" stroke="var(--caution)" stroke-width="1.2" stroke-dasharray="4 3" />
        <text x="${xBreak}" y="${padT - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--caution)">分岐点 66万円</text>

        <line x1="${x0}" y1="${freeY0}" x2="${xMax}" y2="${freeYMax}" stroke="var(--brand)" stroke-width="2.1" />
        <line x1="${x0}" y1="${paidY0}" x2="${xMax}" y2="${paidYMax}" stroke="var(--positive)" stroke-width="2.3" />

        <circle cx="${xBreak}" cy="${yBreak}" r="3.5" fill="var(--surface)" stroke="var(--caution)" stroke-width="1.8" />

        <line x1="${userX}" y1="${userY}" x2="${userX}" y2="${padT + plotH}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="2 2" />
        <circle cx="${userX}" cy="${userY}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.6" />

        <rect x="${labelX - 4}" y="${Math.max(padT + 4, userY - 22)}" width="86" height="19" rx="3" fill="var(--ink)" />
        <text x="${labelX + 39}" y="${Math.max(padT + 17, userY - 9)}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--surface)">
          お店: ${Math.round(monthlyCardYen / 10000)}万円
        </text>

        <text x="${(padL + xBreak) / 2}" y="${padT + plotH - 7}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--brand)">0円プラン有利</text>
        <text x="${(xBreak + xMax) / 2}" y="${padT + plotH - 7}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--positive)">1.98%プラン有利</text>

        <text x="${padL - 6}" y="${yOf(40000) + 3}" text-anchor="end" font-size="9.5" fill="var(--ink-faint)">4万円</text>
        <text x="${padL - 6}" y="${yOf(20000) + 3}" text-anchor="end" font-size="9.5" fill="var(--ink-faint)">2万円</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="9.5" fill="var(--ink-faint)">0円</text>

        <text x="${padL}" y="${H - 8}" text-anchor="start" font-size="9.5" fill="var(--ink-faint)">月0円</text>
        <text x="${xOf(1000000)}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="var(--ink-faint)">月100万円</text>
        <text x="${xMax}" y="${H - 8}" text-anchor="end" font-size="9.5" fill="var(--ink-faint)">月200万円+</text>
      </svg>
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
      <div class="sim-shell" id="calculator-section">
        <div class="sim-bar-title">
          <h2>決済手数料・POSレジ 損益分岐シミュレーター</h2>
          <span style="font-size:12px;color:var(--ink-faint);">入力した数値は外部へ送信されません</span>
        </div>

        <div class="sim-step-label">
          <span class="step-num">1</span>
          <span>近い業種を選ぶか、下のスライダーを直接動かしてください</span>
        </div>
        <div class="preset-strip" role="group" aria-label="業種別プリセット選択">
          ${Object.entries(PRESETS).map(([key, p]) => `
            <button type="button" class="preset-chip" data-preset="${key}" aria-pressed="false">
              ${escapeHtml(p.label)}
            </button>
          `).join('')}
        </div>

        <div class="grid-12">
          <section class="sim-inputs-panel col-span-5" aria-label="売上・決済条件の入力">
            <div class="sim-step-label" style="margin-bottom:0;">
              <span class="step-num">2</span>
              <span>お店の月商とキャッシュレス比率を合わせる</span>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-sales">
                <span>月間総売上（税込の目安）</span>
                <output id="out-sales" for="sim-sales" class="tabular">${initSales}万円 / 月</output>
              </label>
              <div class="range-hit-wrap">
                <input id="sim-sales" type="range" min="40" max="800" step="10" value="${initSales}" />
              </div>
              <div class="slider-ticks tabular"><span>40万</span><span>200万</span><span>400万</span><span>600万</span><span>800万</span></div>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-ratio">
                <span>キャッシュレス決済の割合</span>
                <output id="out-ratio" for="sim-ratio" class="tabular">${initRatio}%</output>
              </label>
              <div class="range-hit-wrap">
                <input id="sim-ratio" type="range" min="15" max="95" step="5" value="${initRatio}" />
              </div>
              <div class="slider-ticks tabular"><span>15%</span><span>35%</span><span>55%</span><span>75%</span><span>95%</span></div>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-mode"><span>現在のご状況</span></label>
              <select id="sim-mode" class="field-select">
                <option value="3.24" ${initMode === '3.24' ? 'selected' : ''}>既存契約の見直し（3.24%前後を利用中）</option>
                <option value="3.74" ${initMode === '3.74' ? 'selected' : ''}>既存契約の見直し（3.74%前後を利用中）</option>
                <option value="0" ${initMode === '0' ? 'selected' : ''}>新規開業・キャッシュレスを初めて導入する</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="sim-priority"><span>重視したいポイント</span></label>
              <select id="sim-priority" class="field-select">
                <option value="cost" ${initPriority === 'cost' ? 'selected' : ''}>年間コスト（手数料＋固定費）を最安にしたい</option>
                <option value="cashflow" ${initPriority === 'cashflow' ? 'selected' : ''}>入金スピード重視（最短翌営業日入金）</option>
                <option value="pos" ${initPriority === 'pos' ? 'selected' : ''}>POSレジ連携・レシート印刷を1台でまとめたい</option>
              </select>
            </div>
          </section>

          <div class="verdict-panel col-span-7">
            <section class="verdict-hero" aria-live="polite">
              <div class="verdict-top">
                <span style="font-size:12px;font-weight:700;color:var(--ink-soft);">試算結果の判定</span>
                <span id="sim-verdict-pill" class="verdict-pill">判定中</span>
              </div>
              <div id="sim-headline" class="verdict-headline"></div>
              <p id="sim-explain" style="margin:0;font-size:13px;color:var(--ink-soft);line-height:1.7;"></p>

              <div class="verdict-kpis tabular">
                <div class="kpi-tile">
                  <div class="kpi-label">月間のカード決済額目安</div>
                  <div id="kpi-card-vol" class="kpi-value"></div>
                </div>
                <div class="kpi-tile">
                  <div id="kpi-right-label" class="kpi-label">3年間累計の改善目安</div>
                  <div id="kpi-right-val" class="kpi-value is-good"></div>
                </div>
              </div>

              <div class="action-toolbar">
                <button type="button" id="btn-copy-memo" class="btn-secondary">
                  ${ICON_COPY} 検討メモをコピー
                </button>
                <button type="button" id="btn-print-pdf" class="btn-secondary">
                  ${ICON_PRINT} 試算表をPDF印刷
                </button>
                <span id="copy-feedback" style="font-size:12px;color:var(--positive);font-weight:700;align-self:center;"></span>
              </div>
            </section>

            <div class="chart-block">
              <div class="chart-header">
                <span>月間コストの交差グラフ（分岐点：月66万円）</span>
                <div class="chart-legend">
                  <span><i class="legend-line" style="background:var(--brand);"></i>月額0円 (2.48%)</span>
                  <span><i class="legend-line" style="background:var(--positive);"></i>月額3,300円 (1.98%)</span>
                </div>
              </div>
              <div id="sim-svg-chart" class="svg-chart-wrap"></div>
            </div>
          </div>
        </div>

        <div class="chart-block" style="margin-top:var(--space-300);">
          <div class="chart-header">
            <span>年間実質負担額の比較（決済手数料＋月額固定費の1年合計）</span>
            <span style="font-size:11.5px;color:var(--ink-faint);font-weight:500;">棒が短いほど手元に残る金額が増えます</span>
          </div>
          <div id="sim-bar-compare" class="bar-compare-list tabular"></div>
        </div>
      </div>

      <section id="ranking-section" class="page-section" style="margin-top:var(--space-500);" aria-label="年間実質コスト比較ランキング">
        <div class="chapter-head">
          <span class="chapter-num">01</span>
          <h2 class="chapter-title">この条件に合う決済サービス比較（年間負担の少ない順）</h2>
        </div>
        <p class="chapter-lead">
          決済審査の通過期間やブランド対応の違いによるリスクを避けるため、1位と2位の2社をあわせて比較・資料確認しておく店舗オーナーが多く見られます。
        </p>
        <div id="sim-ranking-list" class="provider-list"></div>
        <div id="sim-cross-sell-list"></div>
      </section>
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
        <a href="#ranking-section" class="mobile-sticky-cta">1位を見る</a>
      `;
      document.body.appendChild(stickyBar);
    }

    const salesEl = document.getElementById('sim-sales');
    const ratioEl = document.getElementById('sim-ratio');
    const modeEl = document.getElementById('sim-mode');
    const priorityEl = document.getElementById('sim-priority');
    const outSales = document.getElementById('out-sales');
    const outRatio = document.getElementById('out-ratio');
    const verdictPill = document.getElementById('sim-verdict-pill');
    const headlineEl = document.getElementById('sim-headline');
    const explainEl = document.getElementById('sim-explain');
    const kpiCardVol = document.getElementById('kpi-card-vol');
    const kpiRightLabel = document.getElementById('kpi-right-label');
    const kpiRightVal = document.getElementById('kpi-right-val');
    const svgChartEl = document.getElementById('sim-svg-chart');
    const barCompareEl = document.getElementById('sim-bar-compare');
    const rankingList = document.getElementById('sim-ranking-list');
    const stickyText = document.getElementById('sticky-bar-text');
    const presetButtons = root.querySelectorAll('.preset-chip');
    const heroQuickBtns = document.querySelectorAll('[data-hero-preset]');
    const copyBtn = document.getElementById('btn-copy-memo');
    const printBtn = document.getElementById('btn-print-pdf');
    const copyFeedback = document.getElementById('copy-feedback');

    let latestMemoText = '';

    function updateCalculation() {
      const salesMan = Number(salesEl.value);
      const ratioPct = Number(ratioEl.value);
      const currentRatePct = Number(modeEl.value);
      const priority = priorityEl.value;

      const monthlyCardMan = Math.round(salesMan * (ratioPct / 100));
      const monthlyCardYen = salesMan * 10000 * (ratioPct / 100);
      const annualCardYen = monthlyCardYen * 12;

      outSales.textContent = `${salesMan}万円 / 月`;
      outRatio.textContent = `${ratioPct}%（月約${monthlyCardMan}万円）`;
      kpiCardVol.textContent = `約 ${monthlyCardMan}万円 / 月`;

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
        verdictPill.textContent = '月額3,300円・1.98%プランが有利';
        if (currentRatePct > 0) {
          const saved = Math.max(0, oldAnnual - lowestCost.annualFeeYen);
          headlineEl.innerHTML = `見直しで <span class="savings-highlight">年間 約${formatYen(saved)}</span> 手残りが増える試算です`;
          explainEl.textContent = `月間決済額（約${monthlyCardMan}万円）が分岐点の66万円を超えているため、月額0円プラン（2.48%）より、月額3,300円の1.98%プランの方が年間さらに約${formatYen(tierGapYen)}負担を抑えられます。`;
          kpiRightLabel.textContent = '3年間累計の改善目安';
          kpiRightVal.textContent = `+約 ${formatMan(saved * 3)}`;
          stickyText.textContent = `年間 約${formatYen(saved)} 改善（1位: ${ranked[0].short_name}）`;
        } else {
          headlineEl.innerHTML = `1.98%プランの方が <span class="savings-highlight">年間 約${formatYen(tierGapYen)}</span> お得です`;
          explainEl.textContent = `月間決済額（約${monthlyCardMan}万円）が分岐点66万円を上回るため、月額3,300円の固定費を支払っても手数料差0.50%で十分に回収できます。`;
          kpiRightLabel.textContent = '3年間累計の差額目安';
          kpiRightVal.textContent = `+約 ${formatMan(tierGapYen * 3)}`;
          stickyText.textContent = `1.98%プランが年間約${formatYen(tierGapYen)}お得`;
        }
      } else {
        verdictPill.textContent = '月額0円・2.48〜2.50%プランが有利';
        headlineEl.innerHTML = `月額0円プランの方が <span class="savings-highlight">年間 約${formatYen(tierGapYen)}</span> お得です`;
        explainEl.textContent = `月間決済額（約${monthlyCardMan}万円）が分岐点の66万円未満のため、まずは固定費0円のAirペイやSquareから始め、売上が伸びた段階で1.98%へ乗り換えるのが堅実です。`;
        kpiRightLabel.textContent = '3年間累計の固定費節約';
        kpiRightVal.textContent = `約 ${formatMan(tierGapYen * 3)}`;
        stickyText.textContent = `月額0円プラン有利（1位: ${ranked[0].short_name}）`;
      }

      svgChartEl.innerHTML = buildBreakEvenSvg(monthlyCardYen, breakevenYen);

      const barItems = [];
      if (currentRatePct > 0) {
        barItems.push({
          label: `現在の契約を続けた場合（${currentRatePct}%想定）`,
          cost: oldAnnual,
          kind: 'is-legacy'
        });
      }
      const uniqueByCost = [...ranked].sort((a, b) => a.annualFeeYen - b.annualFeeYen);
      uniqueByCost.forEach((p, i) => {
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
            <div class="bar-track">
              <div class="bar-fill ${item.kind}" style="width:${pct}%;"></div>
            </div>
          </div>
        `;
      }).join('');

      latestMemoText = [
        `【店舗キャッシュレス決済 損益分岐試算メモ】`,
        `・試算条件：月商${salesMan}万円 / キャッシュレス比率${ratioPct}%（月間決済額 約${monthlyCardMan}万円）`,
        `・判定結果：${verdictPill.textContent}`,
        `・第1候補：${ranked[0].name}（年間実質負担 約${formatYen(ranked[0].annualFeeYen)}）`,
        `・第2候補：${ranked[1].name}（年間実質負担 約${formatYen(ranked[1].annualFeeYen)}）`,
        `※データ基準日：${data.last_verified_date}（最新条件は各公式サイトにてご確認ください）`
      ].join('\n');

      rankingList.innerHTML = ranked.map((p, idx) => {
        const meta = BRAND_META[p.id] || { pills: [], microcopy: '' };
        const badgeClass = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : '';
        const badgeLabel = idx === 0 ? '第1候補（最適）' : idx === 1 ? '第2候補（比較推奨）' : `第${idx + 1}候補`;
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
                <div style="font-size:11px;color:var(--ink-faint);font-weight:600;">年間実質負担（手数料＋月額費）</div>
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

            <p style="margin:0 0 4px;font-size:13.5px;font-weight:700;color:var(--ink);">${escapeHtml(p.highlight_tag)}</p>
            <p style="margin:0 0 16px;font-size:12px;color:var(--ink-soft);">
              端末・適用条件：${escapeHtml(p.terminal_note)} ／ ${escapeHtml(p.eligibility_note)}
            </p>

            <a class="cta-button ${idx === 0 ? 'is-hot' : ''}" href="${escapeHtml(targetHref)}" target="_blank" rel="sponsored noopener noreferrer">
              <span>${escapeHtml(p.cta_label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
            </a>
            ${meta.microcopy ? `<p class="cta-microcopy">${escapeHtml(meta.microcopy)}</p>` : ''}
            ${subActionsHtml}
          </article>
        `;
      }).join('');

      const crossSellRoot = document.getElementById('sim-cross-sell-list');
      const crossSells = Array.isArray(data.cross_sell_offers)
        ? data.cross_sell_offers.filter((cs) => cs && cs.affiliate_url && !cs.affiliate_url.includes('REPLACE_WITH_'))
        : [];
      if (crossSellRoot) {
        crossSellRoot.innerHTML = crossSells.map((cs) => `
          <aside class="cross-sell-box" aria-label="あわせて検討される店舗業務ツール">
            <div style="margin-bottom:6px;">
              <span class="rank-tag rank-2">${escapeHtml(cs.badge || '店舗業務の同時見直し')}</span>
            </div>
            <h3 style="font-family:var(--font-serif);margin:4px 0 6px;font-size:1.05rem;">${escapeHtml(cs.title)}</h3>
            <p style="margin:0 0 12px;font-size:13.5px;color:var(--ink-soft);">${escapeHtml(cs.description)}</p>
            <a class="sub-cta-link" style="width:100%;" href="${escapeHtml(cs.affiliate_url)}" target="_blank" rel="sponsored noopener noreferrer">
              <span>${escapeHtml(cs.cta_label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
            </a>
          </aside>
        `).join('');
      }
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

    presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    heroQuickBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPreset(btn.dataset.heroPreset);
        const calcEl = document.getElementById('calculator-section');
        if (calcEl) calcEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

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

    printBtn.addEventListener('click', () => {
      window.print();
    });

    window.addEventListener('scroll', () => {
      if (!stickyBar) return;
      const show = window.scrollY > 420;
      stickyBar.classList.toggle('is-visible', show);
    }, { passive: true });

    updateCalculation();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSimulator);
  } else {
    initSimulator();
  }
})();

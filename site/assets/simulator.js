(function () {
  'use strict';

  const yenFmt = new Intl.NumberFormat('ja-JP');
  function formatYen(n) {
    return yenFmt.format(Math.round(n)) + '円';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const PRESETS = {
    salon: { label: '美容室・サロン', sales: 180, ratio: 65, mode: '3.24', priority: 'cost' },
    cafe: { label: '個人カフェ・小規模飲食', sales: 90, ratio: 50, mode: '0', priority: 'cost' },
    dining: { label: '居酒屋・レストラン', sales: 300, ratio: 65, mode: '3.24', priority: 'pos' },
    clinic: { label: '歯科・整体クリニック', sales: 280, ratio: 55, mode: '3.24', priority: 'cashflow' }
  };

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
      <div class="preset-strip" role="group" aria-label="業種別プリセット選択">
        ${Object.entries(PRESETS).map(([key, p]) => `
          <button type="button" class="preset-chip" data-preset="${key}" aria-pressed="false">
            ${escapeHtml(p.label)}
          </button>
        `).join('')}
      </div>

      <section class="card" aria-label="売上・決済条件の入力">
        <div class="controls-grid">
          <div>
            <label class="field-label" for="sim-sales">
              <span>月間総売上（税込目安）</span>
              <output id="out-sales" for="sim-sales" class="tabular">${initSales}万円 / 月</output>
            </label>
            <input id="sim-sales" type="range" min="40" max="800" step="10" value="${initSales}" />
          </div>

          <div>
            <label class="field-label" for="sim-ratio">
              <span>キャッシュレス決済比率</span>
              <output id="out-ratio" for="sim-ratio" class="tabular">${initRatio}%</output>
            </label>
            <input id="sim-ratio" type="range" min="15" max="95" step="5" value="${initRatio}" />
          </div>

          <div>
            <label class="field-label" for="sim-mode"><span>現在の契約状況</span></label>
            <select id="sim-mode" class="field-select">
              <option value="3.24" ${initMode === '3.24' ? 'selected' : ''}>既存店舗の見直し（旧来の3.24%契約を利用中）</option>
              <option value="3.74" ${initMode === '3.74' ? 'selected' : ''}>既存店舗の見直し（3.74%前後の高料率契約を利用中）</option>
              <option value="0" ${initMode === '0' ? 'selected' : ''}>これから新規開業・キャッシュレス初導入</option>
            </select>
          </div>

          <div>
            <label class="field-label" for="sim-priority"><span>最重視する運用ポイント</span></label>
            <select id="sim-priority" class="field-select">
              <option value="cost" ${initPriority === 'cost' ? 'selected' : ''}>年間実質コスト（手数料＋固定費）の最安化</option>
              <option value="cashflow" ${initPriority === 'cashflow' ? 'selected' : ''}>入金スピード重視（最短翌営業日入金）</option>
              <option value="pos" ${initPriority === 'pos' ? 'selected' : ''}>POSレジ連携・レシート印刷一体運用</option>
            </select>
          </div>
        </div>
      </section>

      <section class="verdict-box" aria-live="polite">
        <div class="verdict-top">
          <span style="font-size:12px;font-weight:700;">損益分岐ライン：月間キャッシュレス決済 ${formatYen(breakevenYen)}</span>
          <span id="sim-verdict-pill" class="verdict-pill">判定中</span>
        </div>
        <div id="sim-headline" class="verdict-headline tabular"></div>
        <p id="sim-explain" style="margin:0;font-size:13px;color:var(--text-muted);"></p>

        <div class="meter-wrap">
          <div class="meter-track" aria-hidden="true">
            <div id="sim-meter-fill" class="meter-fill" style="width:50%;"></div>
          </div>
          <div class="meter-marker tabular">
            <span>0円（月額0円プラン有利ゾーン）</span>
            <span>分岐点: 66万円/月</span>
            <span>150万円+（1.98%プラン有利ゾーン）</span>
          </div>
        </div>

        <div class="action-toolbar">
          <button type="button" id="btn-copy-memo" class="btn-secondary">稟議・比較メモをコピー</button>
          <button type="button" id="btn-print-pdf" class="btn-secondary">この試算結果を印刷 / PDF保存</button>
          <span id="copy-feedback" style="font-size:12px;color:var(--success);align-self:center;"></span>
        </div>
      </section>

      <section aria-label="年間実質コスト比較ランキング">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:10px;">
          <h2 style="font-size:1.1rem;margin:0;">あなたの店舗条件での年間実質コスト比較ランキング</h2>
          <span style="font-size:12px;color:var(--text-muted);">※審査期間・業種審査対策のため上位2社の同時確認が推奨されます</span>
        </div>
        <div id="sim-ranking-list"></div>
        <div id="sim-cross-sell-list"></div>
      </section>
    `;

    const salesEl = document.getElementById('sim-sales');
    const ratioEl = document.getElementById('sim-ratio');
    const modeEl = document.getElementById('sim-mode');
    const priorityEl = document.getElementById('sim-priority');
    const outSales = document.getElementById('out-sales');
    const outRatio = document.getElementById('out-ratio');
    const verdictPill = document.getElementById('sim-verdict-pill');
    const headlineEl = document.getElementById('sim-headline');
    const explainEl = document.getElementById('sim-explain');
    const meterFill = document.getElementById('sim-meter-fill');
    const rankingList = document.getElementById('sim-ranking-list');
    const presetButtons = root.querySelectorAll('.preset-chip');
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

      const meterPct = Math.min(100, Math.round((monthlyCardYen / 1500000) * 100));
      meterFill.style.width = `${meterPct}%`;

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

      if (monthlyCardYen >= breakevenYen) {
        verdictPill.textContent = '月額3,300円 × 1.98%プランが有利';
        if (currentRatePct > 0) {
          const oldAnnual = Math.round(annualCardYen * (currentRatePct / 100));
          const saved = oldAnnual - lowestCost.annualFeeYen;
          headlineEl.textContent = `現在の${currentRatePct}%契約から見直すと、年間 約${formatYen(saved)}（3年で約${formatYen(saved * 3)}）の利益改善`;
          explainEl.textContent = `貴店の月間キャッシュレス決済額（約${formatYen(monthlyCardYen)}）は損益分岐ラインの66万円を超えています。月額0円プラン（2.48%）よりも、月額3,300円の1.98%プランを選ぶ方が年間さらに約${formatYen(tierGapYen)}手残りが増えます。`;
        } else {
          headlineEl.textContent = `月額0円プランより「1.98%プラン」の方が 年間 約${formatYen(tierGapYen)} お得です`;
          explainEl.textContent = `月間キャッシュレス決済額（約${formatYen(monthlyCardYen)}）が損益分岐ライン（66万円/月）を上回るため、月額固定費3,300円を払っても手数料差（0.50%）で年間${formatYen(tierGapYen)}プラスになります。`;
        }
      } else {
        verdictPill.textContent = '月額0円 × 2.48〜2.50%プランが有利';
        headlineEl.textContent = `固定費のかからない「月額0円プラン」の方が 年間 約${formatYen(tierGapYen)} お得です`;
        explainEl.textContent = `月間キャッシュレス決済額（約${formatYen(monthlyCardYen)}）が損益分岐ライン（66万円/月）未満のため、固定費0円のAirペイやSquareから導入し、決済額が月66万円を超えた段階で1.98%プランへ切り替えるのが最も堅実です。`;
      }

      latestMemoText = [
        `【店舗キャッシュレス決済 損益分岐試算メモ】`,
        `・試算条件：月商${salesMan}万円 / キャッシュレス比率${ratioPct}%（月間決済額 約${monthlyCardMan}万円）`,
        `・判定結果：${verdictPill.textContent}`,
        `・比較上位1位：${ranked[0].name}（年間実質負担 約${formatYen(ranked[0].annualFeeYen)}）`,
        `・比較上位2位：${ranked[1].name}（年間実質負担 約${formatYen(ranked[1].annualFeeYen)}）`,
        `※データ基準日：${data.last_verified_date}（詳細は各公式サイトにて要確認）`
      ].join('\n');

      rankingList.innerHTML = ranked.map((p, idx) => {
        const isTop = idx < 2;
        const badgeLabel = idx === 0 ? '最適候補 1位' : idx === 1 ? '同時比較推奨 2位' : `候補 ${idx + 1}位`;
        const targetHref = p.affiliate_url.includes('REPLACE_WITH_') ? p.official_pricing_url : p.affiliate_url;
        const subActions = Array.isArray(p.sub_actions) ? p.sub_actions.filter((sa) => sa && sa.url && !sa.url.includes('REPLACE_WITH_')) : [];
        const subActionsHtml = subActions.length > 0 ? `
          <div class="sub-cta-grid">
            ${subActions.map((sa) => `
              <a class="sub-cta-link" href="${escapeHtml(sa.url)}" target="_blank" rel="sponsored noopener noreferrer">
                ${escapeHtml(sa.label)} →
              </a>
            `).join('')}
          </div>
        ` : '';

        return `
          <article class="provider-card ${isTop ? 'is-top' : ''}">
            <div class="provider-header">
              <div>
                <span class="rank-tag ${idx === 0 ? 'rank-1' : ''}">${badgeLabel}</span>
                <h3 style="margin:6px 0 0;font-size:1.05rem;">${escapeHtml(p.name)}</h3>
              </div>
              <div style="text-align:right;">
                <div style="font-size:12px;color:var(--text-muted);">年間実質負担（手数料＋月額費）</div>
                <div class="cost-figure tabular">${formatYen(p.annualFeeYen)} / 年</div>
                <div class="tabular" style="font-size:12px;color:var(--text-muted);">3年累計目安：${formatYen(p.threeYearYen)}</div>
              </div>
            </div>

            <div class="spec-grid">
              <div><strong>月額固定費：</strong>${formatYen(p.monthly_fee_yen)}</div>
              <div><strong>主要カード料率：</strong>${escapeHtml(p.rate_display)}</div>
              <div><strong>入金・振込：</strong>${escapeHtml(p.payout_cycle)}</div>
            </div>

            <p style="margin:0 0 6px;font-size:13px;font-weight:600;">${escapeHtml(p.highlight_tag)}</p>
            <p style="margin:0 0 12px;font-size:12px;color:var(--text-muted);">
              端末・適用条件：${escapeHtml(p.terminal_note)} ／ ${escapeHtml(p.eligibility_note)}
            </p>

            <a class="cta-button" href="${escapeHtml(targetHref)}" target="_blank" rel="sponsored noopener noreferrer">
              ${escapeHtml(p.cta_label)} →
            </a>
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
          <aside class="cross-sell-box" aria-label="関連する店舗DXツール">
            <div style="margin-bottom:6px;">
              <span class="rank-tag">${escapeHtml(cs.badge || '関連DX')}</span>
            </div>
            <h3 style="margin:4px 0 6px;font-size:1rem;">${escapeHtml(cs.title)}</h3>
            <p style="margin:0 0 12px;font-size:13px;color:var(--text-muted);">${escapeHtml(cs.description)}</p>
            <a class="sub-cta-link" style="width:100%;" href="${escapeHtml(cs.affiliate_url)}" target="_blank" rel="sponsored noopener noreferrer">
              ${escapeHtml(cs.cta_label)} →
            </a>
          </aside>
        `).join('');
      }
    }

    presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PRESETS[btn.dataset.preset];
        if (!preset) return;
        salesEl.value = preset.sales;
        ratioEl.value = preset.ratio;
        modeEl.value = preset.mode;
        priorityEl.value = preset.priority;
        presetButtons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
        btn.setAttribute('aria-pressed', 'true');
        updateCalculation();
      });
    });

    salesEl.addEventListener('input', updateCalculation);
    ratioEl.addEventListener('input', updateCalculation);
    modeEl.addEventListener('change', updateCalculation);
    priorityEl.addEventListener('change', updateCalculation);

    copyBtn.addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(latestMemoText).then(() => {
          copyFeedback.textContent = '稟議メモをクリップボードにコピーしました';
          setTimeout(() => { copyFeedback.textContent = ''; }, 3000);
        });
      }
    });

    printBtn.addEventListener('click', () => {
      window.print();
    });

    updateCalculation();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSimulator);
  } else {
    initSimulator();
  }
})();

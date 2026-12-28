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

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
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

  const MODE_LABELS = {
    '3.24': '既存3.24%見直し',
    '3.74': '既存3.74%見直し',
    '0': '新規開業'
  };

  const PRIORITY_LABELS = {
    cost: 'コスト最安重視',
    cashflow: '翌日入金重視',
    pos: 'POS連携重視'
  };

  const BRAND_META = {
    smaregi_paygate: {
      pills: ['主要カード 1.98%〜', 'レシート印刷一体型', 'スマレジPOS連携']
    },
    stores_standard: {
      pills: ['主要カード 1.98%（年契約）', 'スタンダード端末無償', 'EC在庫連携']
    },
    airpay: {
      pills: ['月額固定費 0円', '振込手数料 0円', '対応ブランド国内最大級']
    },
    square: {
      pills: ['月額固定費 0円', '最短翌営業日入金', 'スマホタッチ決済対応']
    }
  };

  /* ------------------------------------------------------------------------
     Privacy-Safe Analytics Dispatcher (Buckets amounts; NEVER sends raw yen)
     ------------------------------------------------------------------------ */
  function toMonthlyCardBand(monthlyCardYen) {
    if (monthlyCardYen < 300000) return 'under_30man';
    if (monthlyCardYen < 590000) return '30_to_58man';
    if (monthlyCardYen <= 730000) return '59_to_73man_parity';
    if (monthlyCardYen < 1500000) return '74_to_149man';
    return '150man_plus';
  }

  const analyticsState = {
    monthlyCardBand: '74_to_149man',
    industry: 'default',
    recommendedPlan: '1.98_paid',
    firstPartyEndpoint: '/api/event'
  };

  function trackPosEvent(eventName, params) {
    const pagePath = (typeof window.location !== 'undefined' && window.location.pathname)
      ? window.location.pathname
      : '/';
    const safePayload = {
      placement: (params && params.placement) || 'page',
      monthly_card_band: (params && params.monthly_card_band) || analyticsState.monthlyCardBand,
      industry: (params && params.industry) || analyticsState.industry,
      recommended_plan: (params && params.recommended_plan) || analyticsState.recommendedPlan,
      destination_id: (params && params.destination_id) || 'none',
      link_type: (params && params.link_type) || 'internal'
    };

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: eventName }, safePayload));

    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, safePayload);
    }

    // First-party Cloudflare Worker beacon (active on http/https; zero raw sales numbers)
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function' &&
      typeof window.location !== 'undefined' &&
      (window.location.protocol === 'https:' || window.location.protocol === 'http:') &&
      analyticsState.firstPartyEndpoint
    ) {
      try {
        const body = JSON.stringify(Object.assign({ event: eventName, page_path: pagePath }, safePayload));
        navigator.sendBeacon(analyticsState.firstPartyEndpoint, body);
      } catch (_err) {
        // Ignore beacon failures gracefully
      }
    }

    window.__POS_ANALYTICS_QUEUE__ = window.__POS_ANALYTICS_QUEUE__ || [];
    window.__POS_ANALYTICS_QUEUE__.push({
      event: eventName,
      payload: safePayload,
      ts: Date.now()
    });
    if (window.__POS_ANALYTICS_QUEUE__.length > 100) {
      window.__POS_ANALYTICS_QUEUE__.shift();
    }

    if (typeof window.CustomEvent === 'function' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('pos:analytics', {
        detail: { event: eventName, payload: safePayload }
      }));
    }

    if (typeof window.location !== 'undefined' && String(window.location.search || '').indexOf('debug_analytics=1') !== -1) {
      console.info('[POS Analytics]', eventName, safePayload);
    }
  }

  /* ------------------------------------------------------------------------
     Affiliate vs Official Link Resolution (Phase 1-1 & 1-4)
     ------------------------------------------------------------------------ */
  function isApprovedAffiliate(item) {
    const url = item && (item.affiliate_url || item.url) ? String(item.affiliate_url || item.url) : '';
    return Boolean(item && item.affiliate_status === 'approved' && url && url.indexOf('REPLACE_WITH_') === -1);
  }

  function resolveDestinationUrl(provider) {
    if (isApprovedAffiliate(provider)) {
      return provider.affiliate_url;
    }
    return provider.official_pricing_url;
  }

  function buildLinkRelAttrs(isAffiliate) {
    return isAffiliate
      ? 'target="_blank" rel="sponsored nofollow noopener"'
      : 'target="_blank" rel="noopener noreferrer"';
  }

  /* ------------------------------------------------------------------------
     Pure Deterministic Cost & Recommendation Engine (Testable & Unbiased Math)
     ------------------------------------------------------------------------ */
  function computePosSimulation(input, masterData) {
    const salesMan = Number(input.salesMan);
    const ratioPct = Number(input.ratioPct);
    const currentRatePct = Number(input.currentRatePct || 0);
    const priority = String(input.priority || 'cost');

    const breakevenYen = Number(masterData.breakeven_monthly_card_yen || 660000);
    const squareBreakevenYen = Number(masterData.breakeven_square_monthly_card_yen || Math.round(3300 / (0.025 - 0.0198)));
    const parityRange = Array.isArray(masterData.parity_zone_monthly_card_yen)
      ? masterData.parity_zone_monthly_card_yen
      : [590000, 730000];
    const parityMin = Number(parityRange[0]);
    const parityMax = Number(parityRange[1]);

    const monthlyCardYen = Math.round(salesMan * 10000 * (ratioPct / 100));
    const monthlyCardMan = Math.round((monthlyCardYen / 10000) * 10) / 10;
    const annualCardYen = monthlyCardYen * 12;

    const freeTierAnnual = Math.round(annualCardYen * 0.0248);
    const paidTierAnnual = Math.round(annualCardYen * 0.0198 + 3300 * 12);
    const tierGapYen = Math.abs(freeTierAnnual - paidTierAnnual);
    const tierMonthlyGapYen = Math.round(tierGapYen / 12);
    const oldAnnual = currentRatePct > 0 ? Math.round(annualCardYen * (currentRatePct / 100)) : 0;

    // 1. Unbiased cost calculation + fee/fixed breakdown for each provider
    const withCosts = masterData.providers.map((p) => {
      const cardFeeOnlyAnnual = Math.round(annualCardYen * p.card_fee_rate);
      const fixedFeeAnnual = Math.round(p.monthly_fee_yen * 12);
      const annualFeeYen = cardFeeOnlyAnnual + fixedFeeAnnual;
      const threeYearYen = annualFeeYen * 3;
      const approved = isApprovedAffiliate(p);
      return Object.assign({}, p, {
        cardFeeOnlyAnnual: cardFeeOnlyAnnual,
        fixedFeeAnnual: fixedFeeAnnual,
        annualFeeYen: annualFeeYen,
        threeYearYen: threeYearYen,
        isApprovedAffiliate: approved
      });
    });

    const minAnnualCost = Math.min.apply(null, withCosts.map((p) => p.annualFeeYen));
    const pureCostSorted = withCosts.slice().sort((a, b) => {
      if (a.annualFeeYen !== b.annualFeeYen) return a.annualFeeYen - b.annualFeeYen;
      return (b.isApprovedAffiliate ? 1 : 0) - (a.isApprovedAffiliate ? 1 : 0);
    });
    const lowestCostProvider = pureCostSorted[0];
    const savedVsOldMax = currentRatePct > 0 ? Math.max(0, oldAnnual - minAnnualCost) : 0;
    const savedVsOldMonthly = Math.round(savedVsOldMax / 12);

    let costWinnerTier = 'exact_tie';
    if (paidTierAnnual < freeTierAnnual) {
      costWinnerTier = '1.98_paid';
    } else if (freeTierAnnual < paidTierAnnual) {
      costWinnerTier = '0_yen_free';
    }

    const isParityZone = monthlyCardYen >= parityMin && monthlyCardYen <= parityMax;
    const zone = isParityZone
      ? 'parity_zone'
      : (monthlyCardYen > parityMax ? '1.98_paid' : '0_yen_free');

    const ranked = withCosts.map((p) => {
      let sortScore = p.annualFeeYen;
      if (priority === 'cashflow' && p.cashflow_strength) sortScore -= 45000;
      if (priority === 'pos' && p.pos_strength && p.monthly_fee_yen > 0) sortScore -= 20000;
      if (p.isApprovedAffiliate) {
        sortScore -= 4500;
      } else if (p.affiliate_status === 'rejected') {
        sortScore += 500;
      }
      const isLowestCostTie = p.annualFeeYen === minAnnualCost;
      return Object.assign({}, p, {
        sortScore: sortScore,
        isLowestCostTie: isLowestCostTie
      });
    }).sort((a, b) => a.sortScore - b.sortScore);

    const primaryCandidate = ranked[0];
    let backupCandidate = ranked.find((p) => p.id !== primaryCandidate.id && p.monthly_fee_yen === 0);
    if (!backupCandidate) {
      backupCandidate = ranked[1];
    }
    if (primaryCandidate.monthly_fee_yen > 0) {
      const squareItem = ranked.find((p) => p.id === 'square');
      if (squareItem && squareItem.id !== primaryCandidate.id) {
        backupCandidate = squareItem;
      }
    }

    return {
      salesMan: salesMan,
      ratioPct: ratioPct,
      currentRatePct: currentRatePct,
      priority: priority,
      breakevenYen: breakevenYen,
      squareBreakevenYen: squareBreakevenYen,
      parityMin: parityMin,
      parityMax: parityMax,
      isParityZone: isParityZone,
      zone: zone,
      costWinnerTier: costWinnerTier,
      monthlyCardYen: monthlyCardYen,
      monthlyCardMan: monthlyCardMan,
      annualCardYen: annualCardYen,
      freeTierAnnual: freeTierAnnual,
      paidTierAnnual: paidTierAnnual,
      tierGapYen: tierGapYen,
      tierMonthlyGapYen: tierMonthlyGapYen,
      oldAnnual: oldAnnual,
      minAnnualCost: minAnnualCost,
      savedVsOldMax: savedVsOldMax,
      savedVsOldMonthly: savedVsOldMonthly,
      lowestCostProvider: lowestCostProvider,
      primaryCandidate: primaryCandidate,
      backupCandidate: backupCandidate,
      ranked: ranked
    };
  }

  window.computePosSimulation = computePosSimulation;
  window.trackPosEvent = trackPosEvent;

  /* ------------------------------------------------------------------------
     SVG Chart & Card Templates
     ------------------------------------------------------------------------ */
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

        <rect x="${labelX - 4}" y="${Math.max(padT + 4, userY - 24)}" width="92" height="20" rx="3" fill="var(--ink)" />
        <text x="${labelX + 42}" y="${Math.max(padT + 18, userY - 10)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--surface)">
          お店: ${Math.round(monthlyCardYen / 10000)}万円
        </text>

        <text x="${(padL + xBreak) / 2}" y="${padT + plotH - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--brand)">0円プラン有利</text>
        <text x="${(xBreak + xMax) / 2}" y="${padT + plotH - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--positive)">1.98%プラン有利</text>

        <text x="${padL - 6}" y="${yOf(40000) + 3}" text-anchor="end" font-size="10.5" fill="var(--ink-faint)">4万円</text>
        <text x="${padL - 6}" y="${yOf(20000) + 3}" text-anchor="end" font-size="10.5" fill="var(--ink-faint)">2万円</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="10.5" fill="var(--ink-faint)">0円</text>

        <text x="${padL}" y="${H - 8}" text-anchor="start" font-size="10.5" fill="var(--ink-faint)">月0円</text>
        <text x="${xOf(1000000)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="var(--ink-faint)">月100万円</text>
        <text x="${xMax}" y="${H - 8}" text-anchor="end" font-size="10.5" fill="var(--ink-faint)">月200万円+</text>
      </svg>
    `;
  }

  function renderDualActionBox(sim) {
    const p1 = sim.primaryCandidate;
    const p2 = sim.backupCandidate;
    const p1Href = resolveDestinationUrl(p1);
    const p2Href = resolveDestinationUrl(p2);
    const p1IsAff = p1.isApprovedAffiliate;
    const p2IsAff = p2.isApprovedAffiliate;

    let headTitle = '';
    let headNote = '';
    if (sim.isParityZone) {
      headTitle = sim.tierGapYen === 0
        ? '月66万円ちょうどで両プラン同額 — 実務相性（本命＋予備）で選ぶゾーンです'
        : `月59万〜73万円は「ほぼ互角」（年間差額 ${formatYen(sim.tierGapYen)}）— 機能と審査速度で選ぶのが合理的です`;
      headNote = '手数料差が月数百円圏内のため、POSレジ一体運用を見据える本命1社と、審査・開業日遅延に備える月額0円の予備1社を確認しておくと失敗しません。';
    } else if (sim.costWinnerTier === '1.98_paid') {
      headTitle = `1.98%プランが年間 ${formatYen(sim.tierGapYen)} 有利 — 本命1社＋審査予備1社の確認ステップ`;
      headNote = '月66万円を超えているため1.98%プランが最安圏になります。審査落ちや導入日遅延リスクに備え、固定費0円の予備候補も並行確認するのが現場の定石です。';
    } else {
      headTitle = `月額0円プランが年間 ${formatYen(sim.tierGapYen)} 有利 — 固定費0円の本命＋予備候補`;
      headNote = '月66万円未満のため、まずは月額固定費0円のサービスから始めるのが最も低リスクです。';
    }

    const p1BtnClass = p1IsAff ? 'cta-button is-hot' : 'cta-button is-backup-outline';
    const p1BtnLabel = p1IsAff
      ? p1.cta_label
      : `公式サイトで${p1.short_name}のプラン条件を確認する`;
    const p1Micro = p1.cta_microcopy || '無料・登録不要で公式サイトの最新条件を確認できます';

    const p2BtnClass = p2IsAff ? 'cta-button' : 'cta-button is-official';
    const p2BtnLabel = p2IsAff
      ? p2.cta_label
      : `審査に備えて予備候補（${p2.short_name}公式）も確認する`;

    const paygate = sim.ranked.find((p) => p.id === 'smaregi_paygate');
    const posConsultNote = (!p1IsAff && paygate && paygate.isApprovedAffiliate) ? `
      <div style="margin-top:var(--space-3);padding-top:var(--space-3);border-top:var(--border-thin) solid var(--border);font-size:var(--text-caption-size);line-height:var(--text-body-sm-lh);color:var(--ink-soft);">
        ※開業時から高機能POSレジ＋レシート印刷一体型端末で組みたい店舗や、すぐ月66万円超を見込む店舗は
        <a href="${escapeHtml(resolveDestinationUrl(paygate))}"
           ${buildLinkRelAttrs(true)}
           data-track-event="result_cta_click"
           data-track-placement="result_pos_consult_note"
           data-track-dest="smaregi_paygate"
           data-track-link-type="affiliate"
           style="color:var(--brand);font-weight:700;text-decoration:underline;">[PR] スマレジ・PAYGATEの無料導入相談窓口</a>
        でも試算・端末0円条件を確認できます。
      </div>
    ` : '';

    return `
      <section class="dual-action-box" id="dual-action-section" aria-label="推奨される本命1社と予備1社の確認ステップ">
        <div class="dual-action-head">
          <h3 class="dual-action-title">${escapeHtml(headTitle)}</h3>
          <p class="dual-action-note">${escapeHtml(headNote)}</p>
        </div>

        <div class="dual-action-grid">
          <div class="dual-slot is-primary">
            <div>
              <span class="dual-slot-role">本命候補（${p1.isLowestCostTie ? 'この条件で試算最安' : '実務・POS連携推奨'}）</span>
              <h4 class="dual-slot-name">${escapeHtml(p1.name)}</h4>
              <p class="dual-slot-desc">年間実質負担：<strong class="tabular">${formatYen(p1.annualFeeYen)}</strong>（手数料${formatYen(p1.cardFeeOnlyAnnual)}＋固定費${formatYen(p1.fixedFeeAnnual)}）</p>
            </div>
            <div>
              <a class="${p1BtnClass}"
                 href="${escapeHtml(p1Href)}"
                 ${buildLinkRelAttrs(p1IsAff)}
                 data-track-event="result_cta_click"
                 data-track-placement="result_primary"
                 data-track-dest="${escapeHtml(p1.id)}"
                 data-track-link-type="${p1IsAff ? 'affiliate' : 'official'}">
                <span>${escapeHtml(p1BtnLabel)}</span><span class="cta-arrow" aria-hidden="true">→</span>
              </a>
              <p class="cta-microcopy">${escapeHtml(p1Micro)}</p>
            </div>
          </div>

          <div class="dual-slot is-backup">
            <div>
              <span class="dual-slot-role">予備候補（審査・開業日リスク対策）</span>
              <h4 class="dual-slot-name">${escapeHtml(p2.short_name)}（月額${formatYen(p2.monthly_fee_yen)}・${(p2.card_fee_rate * 100).toFixed(2)}%）</h4>
              <p class="dual-slot-desc">カード審査の遅延・不通過やオープン日までの期間リスクに備え、固定費0円でオンライン登録が早い予備候補を並行確認しておくと安心です。</p>
            </div>
            <div>
              <a class="${p2BtnClass}"
                 href="${escapeHtml(p2Href)}"
                 ${buildLinkRelAttrs(p2IsAff)}
                 data-track-event="result_cta_click"
                 data-track-placement="result_backup"
                 data-track-dest="${escapeHtml(p2.id)}"
                 data-track-link-type="${p2IsAff ? 'affiliate' : 'official'}">
                <span>${escapeHtml(p2BtnLabel)}</span><span class="cta-arrow" aria-hidden="true">→</span>
              </a>
              <p class="cta-microcopy">無料・固定費0円でアカウント／適用条件を確認可能（所要約1〜3分）</p>
            </div>
          </div>
        </div>
        ${posConsultNote}
      </section>
    `;
  }

  function renderProviderCard(p, idx, sim) {
    const meta = BRAND_META[p.id] || { pills: [] };
    const isAff = p.isApprovedAffiliate;
    const targetHref = resolveDestinationUrl(p);
    const savedVsOld = sim.oldAnnual > p.annualFeeYen ? sim.oldAnnual - p.annualFeeYen : 0;

    const badgeClass = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : '';
    let badgeLabel = idx === 0 ? '第1候補' : idx === 1 ? '第2候補（予備・比較）' : `第${idx + 1}候補`;
    if (p.isLowestCostTie) {
      badgeLabel += '・試算最安';
    } else if (sim.isParityZone && Math.abs(p.annualFeeYen - sim.minAnnualCost) <= 4500) {
      badgeLabel += '・僅差圏内';
    }

    const conversionBadge = isAff
      ? `<span class="feature-pill">[PR] ${escapeHtml(p.conversion_point || '無料相談窓口')}</span>`
      : `<span class="feature-pill">公式ページ（${escapeHtml(p.conversion_point || '条件確認')}）</span>`;

    const subActions = Array.isArray(p.sub_actions)
      ? p.sub_actions.filter((sa) => isApprovedAffiliate(sa))
      : [];
    const subActionsHtml = subActions.length > 0 ? `
      <div class="sub-cta-grid">
        ${subActions.map((sa) => `
          <a class="sub-cta-link"
             href="${escapeHtml(sa.url)}"
             ${buildLinkRelAttrs(true)}
             data-track-event="ranking_cta_click"
             data-track-placement="ranking_sub_${escapeHtml(sa.id || 'action')}"
             data-track-dest="${escapeHtml(sa.id || p.id)}"
             data-track-link-type="affiliate">
            <span>${escapeHtml(sa.label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
          </a>
        `).join('')}
      </div>
    ` : '';

    const ctaClass = isAff
      ? (idx === 0 ? 'cta-button is-hot' : 'cta-button')
      : 'cta-button is-official';

    return `
      <article class="provider-card ${idx === 0 ? 'is-rank-1' : ''}">
        <div class="provider-header">
          <div>
            <div class="rank-row">
              <span class="rank-tag ${badgeClass}">${escapeHtml(badgeLabel)}</span>
              ${savedVsOld > 0 ? `<span class="savings-pill tabular">${sim.currentRatePct}%契約比：年間 −${formatYen(savedVsOld)}</span>` : ''}
              ${conversionBadge}
            </div>
            <h3 class="provider-name">${escapeHtml(p.name)}</h3>
          </div>
          <div class="cost-box tabular">
            <div class="cost-caption">年間実質負担（手数料${formatYen(p.cardFeeOnlyAnnual)}＋固定費${formatYen(p.fixedFeeAnnual)}）</div>
            <div class="cost-figure">${formatYen(p.annualFeeYen)}<span class="cost-unit"> / 年</span></div>
            <div class="cost-caption">3年累計目安：${formatYen(p.threeYearYen)}</div>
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

        <p style="margin:var(--space-0) var(--space-0) var(--space-1);font-weight:700;color:var(--ink);">${escapeHtml(p.highlight_tag)}</p>
        <p style="margin:var(--space-0) var(--space-0) var(--space-4);font-size:var(--text-caption-size);line-height:var(--text-body-sm-lh);color:var(--ink-soft);">
          端末・適用条件：${escapeHtml(p.terminal_note)} ／ ${escapeHtml(p.eligibility_note)}
        </p>

        <a class="${ctaClass}"
           href="${escapeHtml(targetHref)}"
           ${buildLinkRelAttrs(isAff)}
           data-track-event="ranking_cta_click"
           data-track-placement="ranking_card_${idx + 1}"
           data-track-dest="${escapeHtml(p.id)}"
           data-track-link-type="${isAff ? 'affiliate' : 'official'}">
          <span>${escapeHtml(p.cta_label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
        </a>
        ${p.cta_microcopy ? `<p class="cta-microcopy">${escapeHtml(p.cta_microcopy)}</p>` : ''}
        ${subActionsHtml}
      </article>
    `;
  }

  /* ------------------------------------------------------------------------
     Page-Wide Delegated Analytics Listeners
     ------------------------------------------------------------------------ */
  function attachGlobalAnalyticsDelegation() {
    document.addEventListener('click', (ev) => {
      //Industry category filter delegation (Phase 3-1)
      const filterBtn = ev.target && ev.target.closest ? ev.target.closest('[data-industry-filter]') : null;
      if (filterBtn) {
        const selectedCat = filterBtn.getAttribute('data-industry-filter') || 'all';
        const bar = filterBtn.closest('.industry-filter-bar');
        if (bar) {
          bar.querySelectorAll('[data-industry-filter]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b === filterBtn));
          });
        }
        document.querySelectorAll('.guide-link-card[data-industry-cat]').forEach((card) => {
          const cat = card.getAttribute('data-industry-cat') || '';
          card.hidden = selectedCat !== 'all' && cat !== selectedCat;
        });
        return;
      }

      const link = ev.target && ev.target.closest ? ev.target.closest('a') : null;
      if (!link) return;

      if (link.classList.contains('guide-link-card') || link.classList.contains('concern-card')) {
        const href = link.getAttribute('href') || '';
        const slugMatch = href.match(/([^/]+)\.html$/);
        trackPosEvent('industry_guide_click', {
          placement: link.classList.contains('concern-card') ? 'concern_list' : 'guide_list',
          destination_id: slugMatch ? slugMatch[1] : href,
          link_type: 'internal'
        });
        return;
      }

      const evtName = link.getAttribute('data-track-event');
      if (evtName) {
        const placement = link.getAttribute('data-track-placement') || 'cta';
        const dest = link.getAttribute('data-track-dest') || 'unknown';
        const linkType = link.getAttribute('data-track-link-type') || 'official';

        trackPosEvent(evtName, {
          placement: placement,
          destination_id: dest,
          link_type: linkType
        });

        if (linkType === 'affiliate') {
          trackPosEvent('affiliate_outbound', {
            placement: placement,
            destination_id: dest,
            link_type: 'affiliate'
          });
        }
      }
    });

    document.addEventListener('toggle', (ev) => {
      const details = ev.target;
      if (details && details.tagName === 'DETAILS' && details.classList.contains('faq-item') && details.open) {
        const sum = details.querySelector('summary');
        const qId = sum ? sum.textContent.trim().slice(0, 24) : 'faq';
        trackPosEvent('faq_open', {
          placement: 'faq_section',
          destination_id: qId,
          link_type: 'internal'
        });
      }
    }, true);
  }

  /* ------------------------------------------------------------------------
     Interactive Simulator Initialization (Phase 2 Mobile FV + Motion + Sticky)
     ------------------------------------------------------------------------ */
  function initSimulator() {
    attachGlobalAnalyticsDelegation();

    const root = document.getElementById('simulator-root');
    const data = window.POS_SIMULATOR_DATA;
    if (!root || !data || !Array.isArray(data.providers)) return;

    if (data.analytics && data.analytics.first_party_endpoint) {
      analyticsState.firstPartyEndpoint = data.analytics.first_party_endpoint;
    }

    const initSales = clampNum(root.dataset.presetSales, 10, 2000, 180);
    const initRatio = clampNum(root.dataset.presetRatio, 5, 100, 65);
    const initMode = root.dataset.presetMode || '3.24';
    const initPriority = root.dataset.presetPriority || 'cost';
    const isDesktopInit = typeof window.innerWidth === 'number' && window.innerWidth >= 840;

    const pathMatch = (typeof window.location !== 'undefined' && window.location.pathname)
      ? window.location.pathname.match(/guides\/([^/]+)\.html/)
      : null;
    analyticsState.industry = pathMatch ? `guide:${pathMatch[1]}` : 'top_default';

    root.innerHTML = `
      <div class="workbench-grid" id="calculator-section">
        <!-- Supporting Left Control Pane (Fits inside Mobile 375x667 First View) -->
        <aside class="pane-controls" aria-label="試算条件の入力">
          <div class="control-pane-card">
            <div class="control-pane-head">
              <h2>30秒 損益分岐試算</h2>
              <span class="control-pane-sub">個人情報不要・直接入力可</span>
            </div>

            <div class="preset-compact-grid" role="group" aria-label="業種別プリセット選択">
              ${Object.entries(PRESETS).map(([key, p]) => `
                <button type="button" class="preset-chip" data-preset="${key}" aria-pressed="false">
                  ${escapeHtml(p.label)}
                </button>
              `).join('')}
            </div>

            <div class="field-group">
              <div class="field-label">
                <label for="sim-sales-num">月間総売上（税込目安）</label>
                <div class="num-input-group">
                  <input id="sim-sales-num" class="num-direct-input tabular" type="number" inputmode="numeric" min="10" max="2000" step="1" value="${initSales}" />
                  <span class="num-unit">万円</span>
                </div>
              </div>
              <div class="range-hit-wrap">
                <input id="sim-sales" type="range" min="10" max="800" step="5" value="${Math.min(800, initSales)}" aria-label="月間総売上スライダー" />
              </div>
              <div class="slider-ticks tabular"><span>10万</span><span>200万</span><span>400万</span><span>800万+</span></div>
            </div>

            <div class="field-group">
              <div class="field-label">
                <label for="sim-ratio-num">キャッシュレス比率</label>
                <div class="num-input-group">
                  <input id="sim-ratio-num" class="num-direct-input tabular" type="number" inputmode="numeric" min="5" max="100" step="1" value="${initRatio}" />
                  <span class="num-unit">%</span>
                </div>
              </div>
              <div class="range-hit-wrap">
                <input id="sim-ratio" type="range" min="5" max="100" step="5" value="${initRatio}" aria-label="キャッシュレス比率スライダー" />
              </div>
              <div class="monthly-card-summary tabular">
                <span>月間カード決済額 目安</span>
                <strong id="out-monthly-card" style="color:var(--brand);"></strong>
              </div>
            </div>

            <details class="optional-fields-details" id="sim-optional-details" ${isDesktopInit ? 'open' : ''}>
              <summary>
                <span id="optional-summary-text">比較条件：${escapeHtml(MODE_LABELS[initMode] || '既存見直し')} ／ ${escapeHtml(PRIORITY_LABELS[initPriority] || 'コスト最安')}</span>
              </summary>
              <div class="optional-fields-body">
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
              </div>
            </details>

            <div class="action-toolbar">
              <button type="button" id="btn-copy-memo" class="btn-secondary" style="flex:1;">
                ${ICON_COPY} 検討メモ
              </button>
              <button type="button" id="btn-print-pdf" class="btn-secondary" style="flex:1;">
                ${ICON_PRINT} PDF印刷
              </button>
            </div>
            <div id="copy-feedback" style="font-size:var(--text-caption-size);line-height:var(--text-caption-lh);color:var(--positive);font-weight:700;min-height:1.25rem;"></div>
          </div>
        </aside>

        <!-- Primary Right Results Dashboard (Max Annual Diff + Inline Bars/Breakdown + Caveats -> Dual CTA -> Tabs) -->
        <div class="pane-results" id="ranking-section">
          <!-- 1. Hero Result Summary Card (Phase 2-2 & 2-3) -->
          <section class="result-hero-card" id="result-summary-card" aria-live="polite" aria-label="年間差額と実質負担内訳">
            <div class="result-hero-top">
              <span id="hero-verdict-badge" class="result-verdict-badge"></span>
              <span class="result-verified-stamp tabular">公式料金確認日：${escapeHtml(data.last_verified_date || '2026-12-28')}</span>
            </div>

            <div id="hero-diff-label" class="result-hero-label"></div>
            <div id="hero-diff-num" class="result-hero-figure tabular"></div>

            <div class="result-submetrics tabular">
              <span>月額差：<strong id="hero-monthly-diff"></strong></span>
              <span>プラン間比較：<strong id="hero-tier-diff"></strong></span>
              <span>3年間累計：<strong id="hero-3yr-diff"></strong></span>
            </div>

            <div>
              <div class="breakdown-section-title">
                <span>年間実質負担の内訳比較（決済手数料＋月額固定費）</span>
                <span class="bar-breakdown-note">棒が短いほど負担が軽い</span>
              </div>
              <div id="hero-bar-breakdown" class="bar-compare-list tabular"></div>
            </div>

            <aside class="result-caveats-box" aria-label="適用条件と注意事項">
              <p class="result-caveats-title">※試算結果の適用条件・ご注意（申し込み前に必ず各社公式条件をご確認ください）</p>
              <ul class="result-caveats-list">
                <li><strong>1.98%・優遇料率の対象と年間上限</strong>：中小事業者向けプラン適用時の試算です（PAYGATEは新規加盟かつ直近1年のVisa/Master売上2,500万円以内、Airペイ2.48%はVisa年2,000万円以下・Master年1,000万円以下等の審査基準、Square 2.50%は年間キャッシュレス3,000万円未満）。</li>
                <li><strong>年契約・料金改定</strong>：PAYGATEは月額3,300円。STORES 決済の月額3,300円は<strong>年契約時</strong>（月契約3,960円／公式発表により2027年2月1日以降の新規・更新は年契約 月額4,950円へ改定予定）。</li>
                <li><strong>ブランド差・QR／電子マネー料率</strong>：1.98%は <strong>Visa / Mastercard</strong> 対象（PAYGATEのJCB等は2.48%）。<strong>PayPay等のQR決済・交通系電子マネーは3.24%前後</strong>の別料率です（Square 2.50%比較時の分岐点は月約63.5万円）。</li>
                <li><strong>端末代</strong>：PAYGATEはキャンペーン条件達成でマルチ端末0円、STORESはスタンダード契約で無償（フリーは19,800円）、Airペイはリーダー無償貸与（iPad/iPhone別途必要）、Squareはリーダー4,980円〜（スマホタッチ決済は0円）。</li>
              </ul>
            </aside>
          </section>

          <!-- 2. Recommended Main + Backup Action Box (Phase 1-2) -->
          <div id="sim-dual-action-root"></div>

          <!-- 3. Progressive Disclosure Segmented Tabs -->
          <div class="result-tabs" role="tablist" aria-label="詳細比較の表示切替">
            <button type="button" class="result-tab-btn" role="tab" id="tab-ranking" aria-controls="panel-ranking" aria-selected="true">
              候補別の詳細・条件比較
            </button>
            <button type="button" class="result-tab-btn" role="tab" id="tab-charts" aria-controls="panel-charts" aria-selected="false">
              66万円損益分岐グラフ
            </button>
            <button type="button" class="result-tab-btn" role="tab" id="tab-matrix" aria-controls="panel-matrix" aria-selected="false">
              4社スペック一覧表
            </button>
          </div>

          <!-- Tab Panel 1: Top Ranked Cards -->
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

          <!-- Tab Panel 2: Visual Break-Even SVG Chart -->
          <div id="panel-charts" class="tab-panel" role="tabpanel" aria-labelledby="tab-charts" hidden>
            <div class="card">
              <div class="chart-header">
                <span>月間コストの交差グラフ（2.48%比 分岐点：月66万円／Square 2.50%比：月約63.5万円）</span>
                <div class="chart-legend">
                  <span><i class="legend-line" style="background:var(--brand);"></i>月額0円 (2.48%)</span>
                  <span><i class="legend-line" style="background:var(--positive);"></i>月額3,300円 (1.98%)</span>
                </div>
              </div>
              <div id="sim-svg-chart" class="svg-chart-wrap"></div>
              <p id="sim-chart-caption" class="chart-caption"></p>
            </div>
          </div>

          <!-- Tab Panel 3: Live Calculated 4-Company Matrix -->
          <div id="panel-matrix" class="tab-panel" role="tabpanel" aria-labelledby="tab-matrix" hidden>
            <div class="card">
              <div class="chart-header">
                <span>この試算条件での主要4社・横並び比較表</span>
                <span class="chart-note">試算最安判定は提携有無に左右されず実計算順で表示</span>
              </div>
              <div class="table-scroll">
                <table class="comp-table tabular">
                  <thead>
                    <tr>
                      <th>サービス名</th>
                      <th>月額固定費</th>
                      <th>主要カード料率</th>
                      <th>年間実質負担</th>
                      <th>確認窓口</th>
                    </tr>
                  </thead>
                  <tbody id="sim-live-table-body"></tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Executive Approval Print Sheet (Phase 3-4: 試算条件・確認日・2社比較表・4社一覧・公式出典URL) -->
      <section id="print-approval-sheet" class="print-approval-sheet" aria-label="印刷用・社内稟議比較シート"></section>
    `;

    // Mobile Sticky Bar (Phase 2-4: Pre-diagnosis "30秒診断" -> Post-diagnosis "年間差額 + 公式条件を確認")
    let stickyBar = document.getElementById('mobile-sticky-verdict');
    if (!stickyBar) {
      stickyBar = document.createElement('div');
      stickyBar.id = 'mobile-sticky-verdict';
      stickyBar.className = 'mobile-sticky-bar';
      stickyBar.innerHTML = `
        <div style="min-width:0;">
          <div id="sticky-bar-label" class="mobile-sticky-label">30秒・個人情報不要</div>
          <div id="sticky-bar-text" class="tabular" style="font-size:var(--text-label-size);line-height:var(--text-label-lh);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">月商を入れるだけで年間差額を表示</div>
        </div>
        <a href="#calculator-section"
           id="mobile-sticky-cta-link"
           class="mobile-sticky-cta"
           data-track-event="sticky_cta_click"
           data-track-placement="mobile_sticky_pre"
           data-track-dest="calculator-section"
           data-track-link-type="internal">30秒診断 ↑</a>
      `;
      document.body.appendChild(stickyBar);
    }

    const salesEl = document.getElementById('sim-sales');
    const salesNumEl = document.getElementById('sim-sales-num');
    const ratioEl = document.getElementById('sim-ratio');
    const ratioNumEl = document.getElementById('sim-ratio-num');
    const modeEl = document.getElementById('sim-mode');
    const priorityEl = document.getElementById('sim-priority');
    const outMonthlyCard = document.getElementById('out-monthly-card');
    const optionalSummaryText = document.getElementById('optional-summary-text');

    const resultSummaryCard = document.getElementById('result-summary-card');
    const heroVerdictBadge = document.getElementById('hero-verdict-badge');
    const heroDiffLabel = document.getElementById('hero-diff-label');
    const heroDiffNum = document.getElementById('hero-diff-num');
    const heroMonthlyDiff = document.getElementById('hero-monthly-diff');
    const heroTierDiff = document.getElementById('hero-tier-diff');
    const hero3yrDiff = document.getElementById('hero-3yr-diff');
    const heroBarBreakdown = document.getElementById('hero-bar-breakdown');

    const dualActionRoot = document.getElementById('sim-dual-action-root');
    const top2List = document.getElementById('sim-top2-list');
    const restList = document.getElementById('sim-rest-list');
    const svgChartEl = document.getElementById('sim-svg-chart');
    const chartCaptionEl = document.getElementById('sim-chart-caption');
    const liveTableBody = document.getElementById('sim-live-table-body');
    const printSheetEl = document.getElementById('print-approval-sheet');

    const stickyLabel = document.getElementById('sticky-bar-label');
    const stickyText = document.getElementById('sticky-bar-text');
    const stickyCtaLink = document.getElementById('mobile-sticky-cta-link');

    const presetButtons = root.querySelectorAll('.preset-chip');
    const tabButtons = root.querySelectorAll('.result-tab-btn');
    const tabPanels = root.querySelectorAll('.tab-panel');
    const copyBtn = document.getElementById('btn-copy-memo');
    const printBtn = document.getElementById('btn-print-pdf');
    const copyFeedback = document.getElementById('copy-feedback');

    let currentSalesMan = initSales;
    let currentRatioPct = initRatio;
    let latestMemoText = '';
    let latestStickySummary = '';
    let latestVerdictShort = '';
    let hasStarted = false;
    let completeTimer = null;

    /* ----------------------------------------------------------------------
       Motion Controller (750ms count-up & 800ms GPU bar; off-screen & RM safe)
       ---------------------------------------------------------------------- */
    const motionQuery = (typeof window.matchMedia === 'function')
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : { matches: false };
    let isHeroInViewport = true;
    let countUpRafId = null;
    let displayedHeroYen = null;
    let currentHeroTarget = { yen: 0, prefix: '', suffix: '' };

    function isMotionAllowed() {
      return !motionQuery.matches && !document.hidden && isHeroInViewport;
    }

    function syncMotionPauseClass() {
      if (!resultSummaryCard) return;
      resultSummaryCard.classList.toggle('is-motion-paused', !isMotionAllowed());
    }

    function stopCountUpAndSnap() {
      if (countUpRafId !== null) {
        cancelAnimationFrame(countUpRafId);
        countUpRafId = null;
      }
      displayedHeroYen = currentHeroTarget.yen;
      if (heroDiffNum) {
        heroDiffNum.textContent = currentHeroTarget.yen === 0 && currentHeroTarget.zeroText
          ? currentHeroTarget.zeroText
          : `${currentHeroTarget.prefix}${formatYen(currentHeroTarget.yen)}${currentHeroTarget.suffix}`;
      }
    }

    function animateHeroNumber(targetYen, prefix, suffix, zeroText) {
      currentHeroTarget = { yen: targetYen, prefix: prefix, suffix: suffix, zeroText: zeroText || '' };
      syncMotionPauseClass();

      if (targetYen === 0 && zeroText) {
        stopCountUpAndSnap();
        return;
      }
      if (!isMotionAllowed() || displayedHeroYen === null || displayedHeroYen === targetYen) {
        stopCountUpAndSnap();
        return;
      }

      if (countUpRafId !== null) {
        cancelAnimationFrame(countUpRafId);
      }
      const startVal = displayedHeroYen;
      const delta = targetYen - startVal;
      const durationMs = 750; // Within 600-1,200ms spec
      const startTs = performance.now();

      function step(now) {
        if (!isMotionAllowed()) {
          stopCountUpAndSnap();
          return;
        }
        const elapsed = now - startTs;
        const progress = Math.min(1, Math.max(0, elapsed / durationMs));
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(startVal + delta * eased);
        displayedHeroYen = current;
        heroDiffNum.textContent = `${prefix}${formatYen(current)}${suffix}`;
        if (progress < 1) {
          countUpRafId = requestAnimationFrame(step);
        } else {
          countUpRafId = null;
          displayedHeroYen = targetYen;
        }
      }
      countUpRafId = requestAnimationFrame(step);
    }

    if (typeof IntersectionObserver === 'function' && resultSummaryCard) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          isHeroInViewport = entry.isIntersecting;
          syncMotionPauseClass();
          if (!isHeroInViewport) {
            stopCountUpAndSnap();
          }
        });
      }, { threshold: 0.05 });
      observer.observe(resultSummaryCard);
    }

    document.addEventListener('visibilitychange', () => {
      syncMotionPauseClass();
      if (document.hidden) {
        stopCountUpAndSnap();
      }
    });

    function syncMobileStickyState() {
      if (!stickyBar || !stickyLabel || !stickyText || !stickyCtaLink) return;
      if (!hasStarted) {
        stickyLabel.textContent = '30秒・個人情報不要';
        stickyText.textContent = '月商を入れるだけで年間差額を表示';
        stickyCtaLink.textContent = '30秒診断 ↑';
        stickyCtaLink.setAttribute('href', '#calculator-section');
        stickyCtaLink.setAttribute('data-track-placement', 'mobile_sticky_pre');
        stickyCtaLink.setAttribute('data-track-dest', 'calculator-section');
        stickyBar.classList.toggle('is-visible', window.scrollY > 420);
      } else {
        stickyLabel.textContent = `試算結果（${latestVerdictShort}）`;
        stickyText.textContent = latestStickySummary;
        stickyCtaLink.textContent = '公式条件を確認 →';
        stickyCtaLink.setAttribute('href', '#dual-action-section');
        stickyCtaLink.setAttribute('data-track-placement', 'mobile_sticky_post');
        stickyCtaLink.setAttribute('data-track-dest', 'dual-action-section');
        stickyBar.classList.toggle('is-visible', window.scrollY > 100);
      }
    }

    stickyCtaLink.addEventListener('click', () => {
      if (!hasStarted && salesNumEl) {
        setTimeout(() => {
          try { salesNumEl.focus({ preventScroll: true }); } catch (_e) {}
        }, 350);
      }
    });

    function notifyUserInteraction(sourcePlacement) {
      const wasStarted = hasStarted;
      if (!hasStarted) {
        hasStarted = true;
        trackPosEvent('simulator_start', {
          placement: sourcePlacement,
          destination_id: 'simulator',
          link_type: 'internal'
        });
      }
      if (!wasStarted || hasStarted) {
        syncMobileStickyState();
      }
      if (completeTimer) clearTimeout(completeTimer);
      completeTimer = setTimeout(() => {
        trackPosEvent('simulator_complete', {
          placement: sourcePlacement,
          destination_id: analyticsState.recommendedPlan,
          link_type: 'internal'
        });
      }, 650);
    }

    tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('aria-controls');
        tabButtons.forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
        tabPanels.forEach((p) => { p.hidden = p.id !== targetId; });
      });
    });

    function updateCalculation() {
      const sim = computePosSimulation({
        salesMan: currentSalesMan,
        ratioPct: currentRatioPct,
        currentRatePct: modeEl.value,
        priority: priorityEl.value
      }, data);

      analyticsState.monthlyCardBand = toMonthlyCardBand(sim.monthlyCardYen);
      analyticsState.recommendedPlan = sim.zone;

      outMonthlyCard.textContent = `約 ${sim.monthlyCardMan.toLocaleString('ja-JP')} 万円 / 月（年 ${formatMan(sim.annualCardYen)}）`;
      if (optionalSummaryText) {
        optionalSummaryText.textContent = `比較条件：${MODE_LABELS[modeEl.value] || '既存見直し'} ／ ${PRIORITY_LABELS[priorityEl.value] || 'コスト最安'}`;
      }

      // 1. Verdict Badge & Hero Figure
      let verdictText = '';
      if (sim.isParityZone) {
        verdictText = sim.tierGapYen === 0
          ? '分岐点ちょうど（両プラン同額）'
          : '月59〜73万円 ほぼ互角ゾーン';
        latestVerdictShort = 'ほぼ互角';
      } else if (sim.costWinnerTier === '1.98_paid') {
        verdictText = '損益分岐判定：1.98%プランが有利';
        latestVerdictShort = '1.98%有利';
      } else {
        verdictText = '損益分岐判定：月額0円プランが有利';
        latestVerdictShort = '月額0円有利';
      }
      heroVerdictBadge.textContent = verdictText;
      heroVerdictBadge.classList.toggle('is-parity', sim.isParityZone);
      heroDiffNum.classList.toggle('is-parity', sim.isParityZone && sim.savedVsOldMax === 0);

      if (sim.currentRatePct > 0 && sim.savedVsOldMax > 0) {
        heroDiffLabel.textContent = `旧${sim.currentRatePct}%契約から見直した場合の年間コスト改善見込み`;
        animateHeroNumber(sim.savedVsOldMax, '+', ' / 年', '');
        heroMonthlyDiff.textContent = `約 +${formatYen(sim.savedVsOldMonthly)} / 月`;
        heroTierDiff.textContent = sim.tierGapYen === 0
          ? '0円プランと1.98%プランは同額'
          : `${sim.costWinnerTier === '1.98_paid' ? '1.98%' : '月額0円'}側が年${formatYen(sim.tierGapYen)}お得`;
        hero3yrDiff.textContent = `約 +${formatMan(sim.savedVsOldMax * 3)}`;
        latestStickySummary = `年間 +${formatYen(sim.savedVsOldMax)} 改善見込み`;
      } else {
        heroDiffLabel.textContent = '月額0円（2.48%）と月額3,300円（1.98%）の年間実質差額';
        animateHeroNumber(sim.tierGapYen, '', ' / 年', '差額 0円（同額）');
        heroMonthlyDiff.textContent = sim.tierGapYen === 0
          ? '0円 / 月'
          : `約 ${formatYen(sim.tierMonthlyGapYen)} / 月`;
        heroTierDiff.textContent = sim.isParityZone
          ? '僅差のため機能・審査速度で選定'
          : (sim.costWinnerTier === '1.98_paid' ? '固定費込みでも1.98%が最安' : '固定費0円プランが最安');
        hero3yrDiff.textContent = sim.tierGapYen === 0 ? '0円' : `約 ${formatMan(sim.tierGapYen * 3)} 差`;
        latestStickySummary = sim.tierGapYen === 0
          ? '両プラン同額（実務相性で比較）'
          : `年間 ${formatYen(sim.tierGapYen)} 差（${latestVerdictShort}）`;
      }

      // 2. Inline GPU Bar Comparison + Fee/Fixed Breakdown (Update DOM in-place so CSS scaleX animates smoothly!)
      const barItems = [];
      if (sim.currentRatePct > 0) {
        barItems.push({
          key: 'legacy',
          label: `現行契約のまま（${sim.currentRatePct}%想定）`,
          cost: sim.oldAnnual,
          breakdown: `手数料 ${formatYen(sim.oldAnnual)} ＋ 固定費 0円`,
          kind: 'is-legacy'
        });
      }
      sim.ranked.slice().sort((a, b) => {
        if (a.annualFeeYen !== b.annualFeeYen) return a.annualFeeYen - b.annualFeeYen;
        return (b.isApprovedAffiliate ? 1 : 0) - (a.isApprovedAffiliate ? 1 : 0);
      }).forEach((p) => {
        barItems.push({
          key: p.id,
          label: `${p.short_name}（${(p.card_fee_rate * 100).toFixed(2)}%）`,
          cost: p.annualFeeYen,
          breakdown: `手数料 ${formatYen(p.cardFeeOnlyAnnual)} ＋ 固定費 ${formatYen(p.fixedFeeAnnual)}`,
          kind: p.annualFeeYen === sim.minAnnualCost ? 'is-best' : 'is-alt'
        });
      });

      const maxBarCost = Math.max.apply(null, barItems.map((b) => b.cost).concat([1]));
      const existingRows = heroBarBreakdown.querySelectorAll('.bar-row');
      if (existingRows.length !== barItems.length) {
        heroBarBreakdown.innerHTML = barItems.map((item) => {
          const scale = Math.max(0.12, Math.min(1, item.cost / maxBarCost)).toFixed(4);
          return `
            <div class="bar-row" data-bar-key="${escapeHtml(item.key)}">
              <div class="bar-row-top">
                <span class="bar-row-label"></span>
                <strong class="bar-row-cost"></strong>
              </div>
              <div class="bar-track"><div class="bar-fill-gpu ${item.kind}" style="--bar-scale:${scale};"></div></div>
              <div class="bar-breakdown-note"></div>
            </div>
          `;
        }).join('');
      }
      const rowsNow = heroBarBreakdown.querySelectorAll('.bar-row');
      barItems.forEach((item, idx) => {
        const row = rowsNow[idx];
        if (!row) return;
        const scale = Math.max(0.12, Math.min(1, item.cost / maxBarCost)).toFixed(4);
        const labelEl = row.querySelector('.bar-row-label');
        const costEl = row.querySelector('.bar-row-cost');
        const fillEl = row.querySelector('.bar-fill-gpu');
        const noteEl = row.querySelector('.bar-breakdown-note');
        if (labelEl) {
          labelEl.textContent = item.label;
          labelEl.style.fontWeight = (item.kind === 'is-best' || item.kind === 'is-legacy') ? '700' : '500';
        }
        if (costEl) {
          costEl.textContent = `${formatYen(item.cost)} / 年`;
          costEl.style.color = item.kind === 'is-legacy'
            ? 'var(--negative)'
            : (item.kind === 'is-best' ? 'var(--positive)' : 'var(--ink)');
        }
        if (fillEl) {
          fillEl.className = `bar-fill-gpu ${item.kind}`;
          fillEl.style.setProperty('--bar-scale', scale);
        }
        if (noteEl) {
          noteEl.textContent = `内訳：${item.breakdown}`;
        }
      });

      chartCaptionEl.textContent = sim.isParityZone
        ? `月間決済額（約${sim.monthlyCardMan}万円）は分岐点66万円前後の互角ゾーン（59万〜73万円）にあるため、年間差額は${formatYen(sim.tierGapYen)}と僅差です。POS連携・入金サイクル・審査速度の相性で選んで問題ありません（※Square 2.50%比較時の分岐点は月約63.5万円）。`
        : (sim.costWinnerTier === '1.98_paid'
          ? `月間決済額（約${sim.monthlyCardMan}万円）は損益分岐点の月66万円を超えているため、月額3,300円の1.98%プランが月額0円（2.48%）より年間${formatYen(sim.tierGapYen)}有利な試算です（※Square 2.50%比較時の分岐点は月約63.5万円）。`
          : `月間決済額（約${sim.monthlyCardMan}万円）は分岐点66万円未満のため、月額固定費0円プラン（2.48%）が1.98%プランより年間${formatYen(sim.tierGapYen)}有利な試算です（※Square 2.50%比較時の分岐点は月約63.5万円）。`);

      dualActionRoot.innerHTML = renderDualActionBox(sim);
      top2List.innerHTML = sim.ranked.slice(0, 2).map((p, idx) => renderProviderCard(p, idx, sim)).join('');
      restList.innerHTML = sim.ranked.slice(2).map((p, idx) => renderProviderCard(p, idx + 2, sim)).join('');

      const crossSellRoot = document.getElementById('sim-cross-sell-list');
      const crossSells = Array.isArray(data.cross_sell_offers)
        ? data.cross_sell_offers.filter((cs) => isApprovedAffiliate(cs))
        : [];
      if (crossSellRoot) {
        crossSellRoot.innerHTML = crossSells.map((cs) => `
          <aside class="cross-sell-box" aria-label="あわせて検討される店舗業務ツール">
            <div style="margin-bottom:var(--space-2);">
              <span class="rank-tag rank-2">${escapeHtml(cs.badge || '店舗業務の同時見直し')}</span>
            </div>
            <h3 class="sub-heading" style="margin-top:var(--space-1);margin-bottom:var(--space-2);">${escapeHtml(cs.title)}</h3>
            <p style="margin:var(--space-0) var(--space-0) var(--space-3);color:var(--ink-soft);">${escapeHtml(cs.description)}</p>
            <a class="sub-cta-link"
               style="width:100%;"
               href="${escapeHtml(cs.affiliate_url)}"
               ${buildLinkRelAttrs(true)}
               data-track-event="ranking_cta_click"
               data-track-placement="cross_sell_${escapeHtml(cs.id)}"
               data-track-dest="${escapeHtml(cs.id)}"
               data-track-link-type="affiliate">
              <span>${escapeHtml(cs.cta_label)}</span><span class="cta-arrow" aria-hidden="true">→</span>
            </a>
          </aside>
        `).join('');
      }

      svgChartEl.innerHTML = buildBreakEvenSvg(sim.monthlyCardYen, sim.breakevenYen);

      const pureCostRows = sim.ranked.slice().sort((a, b) => {
        if (a.annualFeeYen !== b.annualFeeYen) return a.annualFeeYen - b.annualFeeYen;
        return (b.isApprovedAffiliate ? 1 : 0) - (a.isApprovedAffiliate ? 1 : 0);
      });
      liveTableBody.innerHTML = pureCostRows.map((p) => {
        const isAff = p.isApprovedAffiliate;
        const targetHref = resolveDestinationUrl(p);
        const linkLabel = isAff ? '[PR] 無料相談で確認' : '公式サイトで確認';
        const linkStyle = isAff
          ? 'color:var(--accent);font-weight:700;text-decoration:underline;'
          : 'color:var(--ink-soft);font-weight:600;text-decoration:underline;';
        return `
          <tr>
            <td>
              <strong>${escapeHtml(p.short_name)}</strong>
              ${p.isLowestCostTie ? '<span class="savings-pill" style="margin-left:var(--space-2);">試算最安</span>' : ''}
            </td>
            <td>${formatYen(p.monthly_fee_yen)}</td>
            <td><span class="rate-em">${(p.card_fee_rate * 100).toFixed(2)}%</span></td>
            <td><strong>${formatYen(p.annualFeeYen)}</strong></td>
            <td>
              <a href="${escapeHtml(targetHref)}"
                 ${buildLinkRelAttrs(isAff)}
                 data-track-event="ranking_cta_click"
                 data-track-placement="matrix_table"
                 data-track-dest="${escapeHtml(p.id)}"
                 data-track-link-type="${isAff ? 'affiliate' : 'official'}"
                 style="${linkStyle}">${linkLabel}</a>
            </td>
          </tr>
        `;
      }).join('');

      const p1 = sim.primaryCandidate;
      const p2 = sim.backupCandidate;
      const sourceLines = data.providers.map((p) => `  - ${p.short_name} 公式料金・条件：${p.official_pricing_url}`);
      const pageUrl = (typeof window.location !== 'undefined' && window.location.href && window.location.protocol.indexOf('http') === 0)
        ? window.location.href
        : 'https://tenpo-pos-simulator.horie-ya-sukagawa.workers.dev/';

      latestMemoText = [
        '============================================================',
        '【社内検討・稟議用】店舗キャッシュレス決済・POSレジ 損益分岐試算メモ',
        '============================================================',
        `■ 1. 試算条件（公式料金確認日：${data.last_verified_date}）`,
        `・月間総売上（税込目安）：${sim.salesMan}万円 ／ キャッシュレス比率：${sim.ratioPct}%`,
        `・月間カード決済額 目安：約${sim.monthlyCardMan}万円（年間 約${formatMan(sim.annualCardYen)}）`,
        `・比較前提：${MODE_LABELS[modeEl.value] || '既存見直し'} ／ 重視軸：${PRIORITY_LABELS[priorityEl.value] || 'コスト最安'}`,
        `・損益分岐判定：${verdictText}`,
        `・年間コスト影響：${heroDiffLabel.textContent} ＝ ${heroDiffNum.textContent}（月額差 ${heroMonthlyDiff.textContent} ／ 3年累計 ${hero3yrDiff.textContent}）`,
        '  ※分岐点基準：月額0円(2.48%)比＝月66万円 ／ Square(2.50%)比＝月約63.5万円',
        '',
        '■ 2. 推奨2社（本命候補 × 審査予備候補）比較表',
        `【本命候補】${p1.name}`,
        `  - 月額固定費：${formatYen(p1.monthly_fee_yen)} ／ 主要カード料率：${p1.rate_display}`,
        `  - 年間実質負担：${formatYen(p1.annualFeeYen)}（内訳：決済手数料 ${formatYen(p1.cardFeeOnlyAnnual)} ＋ 月額固定費 ${formatYen(p1.fixedFeeAnnual)}）`,
        `  - 3年累計目安：${formatYen(p1.threeYearYen)} ／ 入金サイクル：${p1.payout_cycle}`,
        `  - 端末・適用条件：${p1.terminal_note} ／ ${p1.eligibility_note}`,
        '',
        `【予備候補（審査・開業日リスク対策）】${p2.name}`,
        `  - 月額固定費：${formatYen(p2.monthly_fee_yen)} ／ 主要カード料率：${p2.rate_display}`,
        `  - 年間実質負担：${formatYen(p2.annualFeeYen)}（内訳：決済手数料 ${formatYen(p2.cardFeeOnlyAnnual)} ＋ 月額固定費 ${formatYen(p2.fixedFeeAnnual)}）`,
        `  - 3年累計目安：${formatYen(p2.threeYearYen)} ／ 入金サイクル：${p2.payout_cycle}`,
        `  - 端末・適用条件：${p2.terminal_note} ／ ${p2.eligibility_note}`,
        '',
        '■ 3. 一次情報（各社公式料金ページ出典URL）',
        ...sourceLines,
        `・試算ページURL：${pageUrl}`,
        '※ご注意：年間決済高上限、年契約条件（STORESは2027年2月以降改定予定）、QR/電子マネー別料率（3.24%前後）、審査結果は各公式サイトで最終確認してください。'
      ].join('\n');

      if (printSheetEl) {
        printSheetEl.innerHTML = `
          <div class="print-sheet-header">
            <h2 class="print-sheet-title">キャッシュレス決済・POSレジ 損益分岐試算シート（社内検討・稟議用）</h2>
            <div class="print-sheet-meta tabular">
              公式料金確認日：${escapeHtml(data.last_verified_date)} ／ 試算元：店舗DX損益ラボ（${escapeHtml(pageUrl)}）
            </div>
          </div>

          <h3 class="print-section-head">1. 試算前提条件と損益分岐判定</h3>
          <table class="print-table tabular">
            <tbody>
              <tr>
                <th style="width:28%;">試算売上・キャッシュレス比率</th>
                <td>月間総売上 ${sim.salesMan}万円 × 比率 ${sim.ratioPct}% ＝ <strong>月間カード決済額 約${sim.monthlyCardMan}万円（年間 ${formatYen(sim.annualCardYen)}）</strong></td>
              </tr>
              <tr>
                <th>比較前提・重視軸</th>
                <td>${escapeHtml(MODE_LABELS[modeEl.value] || '')} ／ ${escapeHtml(PRIORITY_LABELS[priorityEl.value] || '')}</td>
              </tr>
              <tr>
                <th>損益分岐判定・年間差額</th>
                <td><strong>${escapeHtml(verdictText)}</strong> — ${escapeHtml(heroDiffLabel.textContent)}：<strong>${escapeHtml(heroDiffNum.textContent)}</strong>（月額差 ${escapeHtml(heroMonthlyDiff.textContent)} ／ 3年累計 ${escapeHtml(hero3yrDiff.textContent)}）</td>
              </tr>
              <tr>
                <th>統一計算式・分岐基準</th>
                <td>年間実質負担＝（年間カード決済額×主要カード料率）＋（月額固定費×12ヶ月） ／ 2.48%比 分岐点：月66万円（Square 2.50%比：月約63.5万円）</td>
              </tr>
            </tbody>
          </table>

          <h3 class="print-section-head">2. 推奨2社（本命候補 × 審査予備候補）詳細比較表</h3>
          <table class="print-table tabular">
            <thead>
              <tr>
                <th style="width:18%;">比較項目</th>
                <th style="width:41%;">【本命候補】${escapeHtml(p1.name)}</th>
                <th style="width:41%;">【予備候補】${escapeHtml(p2.name)}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>月額固定費</th>
                <td>${formatYen(p1.monthly_fee_yen)}</td>
                <td>${formatYen(p2.monthly_fee_yen)}</td>
              </tr>
              <tr>
                <th>主要カード料率</th>
                <td>${escapeHtml(p1.rate_display)}</td>
                <td>${escapeHtml(p2.rate_display)}</td>
              </tr>
              <tr>
                <th>年間実質負担（内訳）</th>
                <td><strong>${formatYen(p1.annualFeeYen)} / 年</strong><br />（手数料 ${formatYen(p1.cardFeeOnlyAnnual)} ＋ 固定費 ${formatYen(p1.fixedFeeAnnual)}）</td>
                <td><strong>${formatYen(p2.annualFeeYen)} / 年</strong><br />（手数料 ${formatYen(p2.cardFeeOnlyAnnual)} ＋ 固定費 ${formatYen(p2.fixedFeeAnnual)}）</td>
              </tr>
              <tr>
                <th>3年間累計目安</th>
                <td>${formatYen(p1.threeYearYen)}</td>
                <td>${formatYen(p2.threeYearYen)}</td>
              </tr>
              <tr>
                <th>入金サイクル・振込手数料</th>
                <td>${escapeHtml(p1.payout_cycle)} ／ ${escapeHtml(p1.transfer_fee_note)}</td>
                <td>${escapeHtml(p2.payout_cycle)} ／ ${escapeHtml(p2.transfer_fee_note)}</td>
              </tr>
              <tr>
                <th>端末代・適用上限条件</th>
                <td>${escapeHtml(p1.terminal_note)}<br />${escapeHtml(p1.eligibility_note)}</td>
                <td>${escapeHtml(p2.terminal_note)}<br />${escapeHtml(p2.eligibility_note)}</td>
              </tr>
            </tbody>
          </table>

          <h3 class="print-section-head">3. 主要4社 年間実質負担一覧（実計算順）</h3>
          <table class="print-table tabular">
            <thead>
              <tr>
                <th>サービス名</th>
                <th>月額固定費</th>
                <th>主要カード料率</th>
                <th>年間実質負担（手数料＋固定費）</th>
                <th>公式出典URL</th>
              </tr>
            </thead>
            <tbody>
              ${pureCostRows.map((p) => `
                <tr>
                  <td><strong>${escapeHtml(p.short_name)}</strong>${p.isLowestCostTie ? '（試算最安）' : ''}</td>
                  <td>${formatYen(p.monthly_fee_yen)}</td>
                  <td>${(p.card_fee_rate * 100).toFixed(2)}%</td>
                  <td><strong>${formatYen(p.annualFeeYen)}</strong>（${formatYen(p.cardFeeOnlyAnnual)}＋${formatYen(p.fixedFeeAnnual)}）</td>
                  <td>${escapeHtml(p.official_pricing_url)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <p style="font-size:0.75rem;line-height:1.25rem;margin:var(--space-2) 0 0;">
            ※稟議確認事項：本シートはVisa/Mastercard等の中小事業者向け優遇料率適用時の概算です。直近1年間の売上高上限、年契約条件（STORES 決済は2027年2月1日以降の新規・更新より年契約 月額4,950円へ改定予定）、JCBやQR・電子マネー（3.24%前後）の比率、端末キャンペーン条件は上記公式URLにて最終確認してください。
          </p>
        `;
      }

      syncMobileStickyState();
    }

    function clearPresetActive() {
      presetButtons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    }

    function applyPreset(key) {
      const preset = PRESETS[key];
      if (!preset) return;
      currentSalesMan = preset.sales;
      currentRatioPct = preset.ratio;
      salesNumEl.value = String(preset.sales);
      salesEl.value = String(Math.min(800, preset.sales));
      ratioNumEl.value = String(preset.ratio);
      ratioEl.value = String(preset.ratio);
      modeEl.value = preset.mode;
      priorityEl.value = preset.priority;
      analyticsState.industry = key;
      presetButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === key)));
      updateCalculation();
      notifyUserInteraction('preset_chip');
    }

    presetButtons.forEach((btn) => btn.addEventListener('click', () => applyPreset(btn.dataset.preset)));

    salesEl.addEventListener('input', () => {
      currentSalesMan = clampNum(salesEl.value, 10, 2000, 180);
      salesNumEl.value = String(currentSalesMan);
      clearPresetActive();
      updateCalculation();
      notifyUserInteraction('sales_slider');
    });

    salesNumEl.addEventListener('input', () => {
      if (salesNumEl.value === '') return;
      currentSalesMan = clampNum(salesNumEl.value, 1, 5000, currentSalesMan);
      salesEl.value = String(clampNum(currentSalesMan, 10, 800, 180));
      clearPresetActive();
      updateCalculation();
      notifyUserInteraction('sales_direct_input');
    });

    salesNumEl.addEventListener('blur', () => {
      currentSalesMan = clampNum(salesNumEl.value, 10, 2000, 180);
      salesNumEl.value = String(currentSalesMan);
      salesEl.value = String(clampNum(currentSalesMan, 10, 800, 180));
      updateCalculation();
    });

    ratioEl.addEventListener('input', () => {
      currentRatioPct = clampNum(ratioEl.value, 5, 100, 65);
      ratioNumEl.value = String(currentRatioPct);
      clearPresetActive();
      updateCalculation();
      notifyUserInteraction('ratio_slider');
    });

    ratioNumEl.addEventListener('input', () => {
      if (ratioNumEl.value === '') return;
      currentRatioPct = clampNum(ratioNumEl.value, 1, 100, currentRatioPct);
      ratioEl.value = String(clampNum(currentRatioPct, 5, 100, 65));
      clearPresetActive();
      updateCalculation();
      notifyUserInteraction('ratio_direct_input');
    });

    ratioNumEl.addEventListener('blur', () => {
      currentRatioPct = clampNum(ratioNumEl.value, 5, 100, 65);
      ratioNumEl.value = String(currentRatioPct);
      ratioEl.value = String(currentRatioPct);
      updateCalculation();
    });

    modeEl.addEventListener('change', () => {
      updateCalculation();
      notifyUserInteraction('mode_select');
    });
    priorityEl.addEventListener('change', () => {
      updateCalculation();
      notifyUserInteraction('priority_select');
    });

    copyBtn.addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(latestMemoText).then(() => {
          copyFeedback.textContent = '検討メモをコピーしました';
          setTimeout(() => { copyFeedback.textContent = ''; }, 3000);
        });
      }
    });
    printBtn.addEventListener('click', () => window.print());

    window.addEventListener('scroll', syncMobileStickyState, { passive: true });

    updateCalculation();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initSimulator);
    } else {
      initSimulator();
    }
  }
})();

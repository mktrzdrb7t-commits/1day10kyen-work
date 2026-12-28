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
    recommendedPlan: '1.98_paid'
  };

  function trackPosEvent(eventName, params) {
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

    window.__POS_ANALYTICS_QUEUE__ = window.__POS_ANALYTICS_QUEUE__ || [];
    window.__POS_ANALYTICS_QUEUE__.push({
      event: eventName,
      payload: safePayload,
      ts: Date.now()
    });
    if (window.__POS_ANALYTICS_QUEUE__.length > 100) {
      window.__POS_ANALYTICS_QUEUE__.shift();
    }

    if (typeof window.CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('pos:analytics', {
        detail: { event: eventName, payload: safePayload }
      }));
    }

    if (typeof window.location !== 'undefined' && window.location.search.indexOf('debug_analytics=1') !== -1) {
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
    const monthlyCardMan = Math.round(monthlyCardYen / 10000);
    const annualCardYen = monthlyCardYen * 12;

    const freeTierAnnual = Math.round(annualCardYen * 0.0248);
    const paidTierAnnual = Math.round(annualCardYen * 0.0198 + 3300 * 12);
    const tierGapYen = Math.abs(freeTierAnnual - paidTierAnnual);
    const oldAnnual = currentRatePct > 0 ? Math.round(annualCardYen * (currentRatePct / 100)) : 0;

    // 1. Unbiased cost calculation for each provider
    const withCosts = masterData.providers.map((p) => {
      const annualFeeYen = Math.round(annualCardYen * p.card_fee_rate + p.monthly_fee_yen * 12);
      const threeYearYen = annualFeeYen * 3;
      const approved = isApprovedAffiliate(p);
      return Object.assign({}, p, {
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

    // Pure cost judgment (NEVER distorted by affiliate_status)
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

    // 2. Display ranking: keeps true cost order, only breaking ties & parity-zone near-ties in favor of approved offer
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

    // 3. Select "本命1社 + 予備1社" pair (distinct risk-hedging pair: main + fast/0-yen screening backup)
    const primaryCandidate = ranked[0];
    let backupCandidate = ranked.find((p) => p.id !== primaryCandidate.id && p.monthly_fee_yen === 0);
    if (!backupCandidate) {
      backupCandidate = ranked[1];
    }
    // Prefer Square as screening/opening-date backup when primary is a paid 1.98% terminal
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
      oldAnnual: oldAnnual,
      minAnnualCost: minAnnualCost,
      savedVsOldMax: savedVsOldMax,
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
      headNote = '手数料差が月数百円圏内のため、POSレジ一体運用を見据える本命1社と、審査・開業日遅延に備える月額0円の予備1社を確認しておくと失敗しません（※Square 2.50%比較時の分岐点は月約63.5万円）。';
    } else if (sim.costWinnerTier === '1.98_paid') {
      headTitle = `1.98%プランが年間 ${formatYen(sim.tierGapYen)} 有利 — 本命1社＋審査予備1社の確認ステップ`;
      headNote = '月66万円を超えているため1.98%プランが最安圏になります。審査落ちや導入日遅延リスクに備え、固定費0円の予備候補も並行確認するのが現場の定石です（※Square 2.50%比較時の分岐点は月約63.5万円）。';
    } else {
      headTitle = `月額0円プランが年間 ${formatYen(sim.tierGapYen)} 有利 — 固定費0円の本命＋予備候補`;
      headNote = '月66万円未満のため、まずは月額固定費0円のサービスから始めるのが最も低リスクです（※Square 2.50%比較時の分岐点は月約63.5万円）。';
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

    // If <59万 and neither p1 nor p2 is PAYGATE, provide a quiet 1-line link for stores wanting POS integration from day 1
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
      <section class="dual-action-box" aria-label="推奨される本命1社と予備1社の確認ステップ">
        <div class="dual-action-head">
          <h3 class="dual-action-title">${escapeHtml(headTitle)}</h3>
          <p class="dual-action-note">${escapeHtml(headNote)}</p>
        </div>

        <div class="dual-action-grid">
          <div class="dual-slot is-primary">
            <div>
              <span class="dual-slot-role">本命候補（${p1.isLowestCostTie ? 'この条件で試算最安' : '実務・POS連携推奨'}）</span>
              <h4 class="dual-slot-name">${escapeHtml(p1.name)}</h4>
              <p class="dual-slot-desc">年間実質負担 目安：<strong class="tabular">${formatYen(p1.annualFeeYen)}</strong> ／ ${escapeHtml(p1.highlight_tag)}</p>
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

    // Visual CTA strength strictly reflects approved revenue status vs official reference link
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
            <div class="cost-caption">年間実質負担（手数料＋月額）</div>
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
     Page-Wide Delegated Analytics Listeners (Guides, FAQs, Outbound CTAs)
     ------------------------------------------------------------------------ */
  function attachGlobalAnalyticsDelegation() {
    document.addEventListener('click', (ev) => {
      const link = ev.target && ev.target.closest ? ev.target.closest('a') : null;
      if (!link) return;

      if (link.classList.contains('guide-link-card')) {
        const href = link.getAttribute('href') || '';
        const slugMatch = href.match(/([^/]+)\.html$/);
        trackPosEvent('industry_guide_click', {
          placement: 'guide_list',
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
     Interactive Simulator Initialization
     ------------------------------------------------------------------------ */
  function initSimulator() {
    attachGlobalAnalyticsDelegation();

    const root = document.getElementById('simulator-root');
    const data = window.POS_SIMULATOR_DATA;
    if (!root || !data || !Array.isArray(data.providers)) return;

    const initSales = Number(root.dataset.presetSales || 180);
    const initRatio = Number(root.dataset.presetRatio || 65);
    const initMode = root.dataset.presetMode || '3.24';
    const initPriority = root.dataset.presetPriority || 'cost';

    const pathMatch = (typeof window.location !== 'undefined' && window.location.pathname)
      ? window.location.pathname.match(/guides\/([^/]+)\.html/)
      : null;
    analyticsState.industry = pathMatch ? `guide:${pathMatch[1]}` : 'top_default';

    root.innerHTML = `
      <div class="workbench-grid" id="calculator-section">
        <!-- Supporting Left Control Pane (Sticky on Expanded 840px+) -->
        <aside class="pane-controls" aria-label="試算条件の入力">
          <div class="control-pane-card">
            <div class="control-pane-head">
              <h2>試算条件を入力</h2>
              <div class="control-pane-sub">個人情報不要・スライダー連動</div>
            </div>

            <div>
              <div class="field-label" style="margin-bottom:var(--space-2);"><span>業種プリセット</span></div>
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
                <input id="sim-ratio" type="range" min="10" max="100" step="5" value="${initRatio}" />
              </div>
              <div class="slider-ticks tabular"><span>10%</span><span>40%</span><span>70%</span><span>100%</span></div>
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

        <!-- Primary Right Results Dashboard (KPI Strip -> Dual CTA Box -> Tabs) -->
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
              <div id="kpi-2-val" class="kpi-card-num is-verdict"></div>
              <div id="kpi-2-sub" class="kpi-card-sub tabular"></div>
            </div>
            <div class="kpi-card">
              <div id="kpi-3-label" class="kpi-card-label">3年間累計インパクト</div>
              <div id="kpi-3-val" class="kpi-card-num tabular"></div>
              <div id="kpi-3-sub" class="kpi-card-sub">手元に残る純利益の目安</div>
            </div>
          </section>

          <!-- 1.5 Recommended Main + Backup Action Box (Phase 1-2) -->
          <div id="sim-dual-action-root"></div>

          <!-- 2. Progressive Disclosure Segmented Tabs -->
          <div class="result-tabs" role="tablist" aria-label="比較結果の表示切替">
            <button type="button" class="result-tab-btn" role="tab" id="tab-ranking" aria-controls="panel-ranking" aria-selected="true">
              候補別の詳細・条件比較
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
                <span>月間コストの交差グラフ（2.48%比 分岐点：月66万円／Square 2.50%比：月約63.5万円）</span>
                <div class="chart-legend">
                  <span><i class="legend-line" style="background:var(--brand);"></i>月額0円 (2.48%)</span>
                  <span><i class="legend-line" style="background:var(--positive);"></i>月額3,300円 (1.98%)</span>
                </div>
              </div>
              <div id="sim-svg-chart" class="svg-chart-wrap"></div>
              <p id="sim-chart-caption" class="chart-caption"></p>

              <div class="chart-block">
                <div class="chart-header">
                  <span>年間実質負担額の視覚比較（手数料＋月額固定費）</span>
                  <span class="chart-note">棒が短いほど実質負担が軽い</span>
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
    `;

    let stickyBar = document.getElementById('mobile-sticky-verdict');
    if (!stickyBar) {
      stickyBar = document.createElement('div');
      stickyBar.id = 'mobile-sticky-verdict';
      stickyBar.className = 'mobile-sticky-bar';
      stickyBar.innerHTML = `
        <div style="min-width:0;">
          <div class="mobile-sticky-label">現在の試算結果</div>
          <div id="sticky-bar-text" class="tabular" style="font-size:var(--text-label-size);line-height:var(--text-label-lh);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
        </div>
        <a href="#ranking-section"
           id="mobile-sticky-cta-link"
           class="mobile-sticky-cta"
           data-track-event="sticky_cta_click"
           data-track-placement="mobile_sticky"
           data-track-dest="ranking-section"
           data-track-link-type="internal">結果を見る</a>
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

    const dualActionRoot = document.getElementById('sim-dual-action-root');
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
    let hasStarted = false;
    let completeTimer = null;

    function notifyUserInteraction(sourcePlacement) {
      if (!hasStarted) {
        hasStarted = true;
        trackPosEvent('simulator_start', {
          placement: sourcePlacement,
          destination_id: 'simulator',
          link_type: 'internal'
        });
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
        salesMan: salesEl.value,
        ratioPct: ratioEl.value,
        currentRatePct: modeEl.value,
        priority: priorityEl.value
      }, data);

      analyticsState.monthlyCardBand = toMonthlyCardBand(sim.monthlyCardYen);
      analyticsState.recommendedPlan = sim.zone;

      outSales.textContent = `${sim.salesMan}万円`;
      outRatio.textContent = `${sim.ratioPct}%（月${sim.monthlyCardMan}万）`;

      // KPI 2: Honest Breakeven / Parity Judgment
      if (sim.isParityZone) {
        kpi2Val.textContent = sim.tierGapYen === 0
          ? '両プラン同額（差額0円）'
          : 'ほぼ互角（実務相性で選定）';
        kpi2Sub.textContent = `月約${sim.monthlyCardMan}万円（59〜73万互角帯・年差${formatYen(sim.tierGapYen)}）`;
      } else if (sim.costWinnerTier === '1.98_paid') {
        kpi2Val.textContent = '1.98%プランが有利';
        kpi2Sub.textContent = `月約${sim.monthlyCardMan}万円（66万超過・年${formatYen(sim.tierGapYen)}有利）`;
      } else {
        kpi2Val.textContent = '月額0円プランが有利';
        kpi2Sub.textContent = `月約${sim.monthlyCardMan}万円（66万未満・年${formatYen(sim.tierGapYen)}有利）`;
      }

      // KPI 1 & KPI 3: Annual & 3-Year Impact
      if (sim.currentRatePct > 0 && sim.savedVsOldMax > 0) {
        kpi1Label.textContent = `旧${sim.currentRatePct}%からの年間改善見込み`;
        kpi1Val.textContent = `+${formatYen(sim.savedVsOldMax)}`;
        kpi1Sub.textContent = sim.tierGapYen === 0
          ? '0円プランと1.98%プランの差額は0円'
          : `${sim.costWinnerTier === '1.98_paid' ? '1.98%' : '月額0円'}側が年${formatYen(sim.tierGapYen)}有利`;
        kpi3Label.textContent = '3年間累計の改善目安';
        kpi3Val.textContent = `+約 ${formatMan(sim.savedVsOldMax * 3)}`;
        stickyText.textContent = `年間 +${formatYen(sim.savedVsOldMax)} 改善見込み（${kpi2Val.textContent}）`;
      } else {
        kpi1Label.textContent = 'プラン間の年間差額（2.48% vs 1.98%）';
        kpi1Val.textContent = sim.tierGapYen === 0 ? '差額 0円' : `${formatYen(sim.tierGapYen)} 差`;
        kpi1Sub.textContent = sim.isParityZone
          ? '手数料差が僅差のため機能・審査速度で比較'
          : (sim.costWinnerTier === '1.98_paid' ? '固定費3,300円を含めても1.98%が安い' : '月額固定費0円プランの方が負担が軽い');
        kpi3Label.textContent = '3年間累計の差額目安';
        kpi3Val.textContent = sim.tierGapYen === 0 ? '0円' : `約 ${formatMan(sim.tierGapYen * 3)}`;
        stickyText.textContent = `${kpi2Val.textContent}（年差 ${formatYen(sim.tierGapYen)}）`;
      }

      chartCaptionEl.textContent = sim.isParityZone
        ? `月間決済額（約${sim.monthlyCardMan}万円）は分岐点66万円前後の互角ゾーン（59万〜73万円）にあるため、年間差額は${formatYen(sim.tierGapYen)}と僅差です。POS連携・入金サイクル・審査速度の相性で選んで問題ありません（※Square 2.50%比較時の分岐点は月約63.5万円）。`
        : (sim.costWinnerTier === '1.98_paid'
          ? `月間決済額（約${sim.monthlyCardMan}万円）は損益分岐点の月66万円を超えているため、月額3,300円の1.98%プランが月額0円（2.48%）より年間${formatYen(sim.tierGapYen)}有利な試算です（※Square 2.50%比較時の分岐点は月約63.5万円）。`
          : `月間決済額（約${sim.monthlyCardMan}万円）は分岐点66万円未満のため、月額固定費0円プラン（2.48%）が1.98%プランより年間${formatYen(sim.tierGapYen)}有利な試算です（※Square 2.50%比較時の分岐点は月約63.5万円）。`);

      // Render Dual Action Box ("本命1社 + 予備1社")
      dualActionRoot.innerHTML = renderDualActionBox(sim);

      // Render Panel 1: Featured Top 2 + Progressive Disclosure Rest
      top2List.innerHTML = sim.ranked.slice(0, 2).map((p, idx) => renderProviderCard(p, idx, sim)).join('');
      restList.innerHTML = sim.ranked.slice(2).map((p, idx) => renderProviderCard(p, idx + 2, sim)).join('');

      // Cross-sell card (approved affiliate)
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

      // Render Panel 2: SVG Chart + Horizontal Cost Bars
      svgChartEl.innerHTML = buildBreakEvenSvg(sim.monthlyCardYen, sim.breakevenYen);
      const barItems = [];
      if (sim.currentRatePct > 0) {
        barItems.push({ label: `現在の契約そのまま（${sim.currentRatePct}%想定）`, cost: sim.oldAnnual, kind: 'is-legacy' });
      }
      sim.ranked.slice().sort((a, b) => a.annualFeeYen - b.annualFeeYen).forEach((p) => {
        barItems.push({
          label: `${p.short_name}（${p.monthly_fee_yen === 0 ? '月額0円' : '月額3,300円'}・${(p.card_fee_rate * 100).toFixed(2)}%）`,
          cost: p.annualFeeYen,
          kind: p.annualFeeYen === sim.minAnnualCost ? 'is-best' : 'is-alt'
        });
      });
      const maxBarCost = Math.max.apply(null, barItems.map((b) => b.cost).concat([1]));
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

      // Render Panel 3: Live 4-Company Comparison Matrix (Pure Cost Order for Unbiased Transparency)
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

      latestMemoText = [
        '【店舗キャッシュレス決済 損益分岐試算メモ】',
        `・試算条件：月商${sim.salesMan}万円 / キャッシュレス比率${sim.ratioPct}%（月間決済額 約${sim.monthlyCardMan}万円）`,
        `・判定結果：${kpi2Val.textContent}（2.48%比 分岐月66万円／Square 2.50%比 月約63.5万円）`,
        `・本命候補：${sim.primaryCandidate.name}（年間実質負担 目安 ${formatYen(sim.primaryCandidate.annualFeeYen)}）`,
        `・予備候補：${sim.backupCandidate.name}（年間実質負担 目安 ${formatYen(sim.backupCandidate.annualFeeYen)}）`,
        `※料金確認日：${data.last_verified_date}（最新条件・適用上限は各公式サイトにてご確認ください）`
      ].join('\n');
    }

    function applyPreset(key) {
      const preset = PRESETS[key];
      if (!preset) return;
      salesEl.value = preset.sales;
      ratioEl.value = preset.ratio;
      modeEl.value = preset.mode;
      priorityEl.value = preset.priority;
      analyticsState.industry = key;
      presetButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === key)));
      updateCalculation();
      notifyUserInteraction('preset_chip');
    }

    presetButtons.forEach((btn) => btn.addEventListener('click', () => applyPreset(btn.dataset.preset)));
    salesEl.addEventListener('input', () => {
      updateCalculation();
      notifyUserInteraction('sales_slider');
    });
    ratioEl.addEventListener('input', () => {
      updateCalculation();
      notifyUserInteraction('ratio_slider');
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

    window.addEventListener('scroll', () => {
      if (!stickyBar) return;
      stickyBar.classList.toggle('is-visible', window.scrollY > 360);
    }, { passive: true });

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

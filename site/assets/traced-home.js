/* Traced homepage interactive logic powered by data/providers.json (window.POS_SIMULATOR_DATA) */
(function () {
  var master = window.POS_SIMULATOR_DATA;
  if (!master || !Array.isArray(master.providers)) {
    return;
  }

  var byId = {};
  master.providers.forEach(function (p) {
    byId[p.id] = p;
  });

  var paygate = byId.smaregi_paygate;
  var stores = byId.stores_standard;
  var airpay = byId.airpay;
  var square = byId.square;

  var posSub = null;
  if (paygate && Array.isArray(paygate.sub_actions)) {
    paygate.sub_actions.forEach(function (s) {
      if (s.id === "smaregi_pos_doc") posSub = s;
    });
  }

  function resolveLink(p) {
    if (!p) {
      return { url: "#", isAff: false, rel: "noopener noreferrer" };
    }
    var isAff = p.affiliate_status === "approved" && p.affiliate_url && p.affiliate_url.indexOf("REPLACE_WITH_") === -1;
    return {
      url: isAff ? p.affiliate_url : p.official_pricing_url,
      isAff: isAff,
      rel: isAff ? "sponsored nofollow noopener" : "noopener noreferrer"
    };
  }

  var LINKS = {
    square: Object.assign({ name: "Square", cta: "Squareの公式条件を確認する", note: "月額0円・主要カード2.50%。最短翌営業日入金・審査が早い" }, resolveLink(square)),
    airpay: Object.assign({ name: "Airペイ", cta: "端末条件を含めAirペイを見る", note: "月額0円・主要カード2.48%。振込手数料0円・対応ブランド多数" }, resolveLink(airpay)),
    stores: Object.assign({ name: "STORES 決済", cta: "STORES決済の公式条件を確認する", note: "現行 年契約 月額3,300円・1.98%（2027年2月1日以降改定予定）" }, resolveLink(stores)),
    paygate: Object.assign({ name: "スマレジ・PAYGATE", cta: "PAYGATEに無料相談する", note: "月額3,300円・1.98%。無料導入相談・問い合わせ窓口" }, resolveLink(paygate)),
    smaregi: posSub
      ? { name: "スマレジ", url: posSub.url, isAff: true, rel: "sponsored nofollow noopener", cta: "スマレジの資料を見る", note: "POSレジ本体。PAYGATE等と連携可能" }
      : { name: "スマレジ", url: "https://smaregi.jp/", isAff: false, rel: "noopener noreferrer", cta: "スマレジ公式を確認する", note: "POSレジ本体" }
  };

  var PRICING = {
    feeCheckedDate: master.last_verified_date || "2026-12-28",
    zero: { monthly: 0, rate: 0.0248, label: "月額0円・2.48%プラン" },
    low: { monthly: 3300, rate: 0.0198, label: "月額3,300円・1.98%プラン" },
    breakEven: master.breakeven_monthly_card_yen || 660000
  };

  var INDUSTRIES = {
    dental: {
      name: "歯科",
      axis: "高単価で手数料差が年間で大きく効きます",
      worry: "自費診療の高単価決済で、手数料の差が年間では大きく効いてきます。",
      guideUrl: "./guides/dental-clinic-cashless-switch.html",
      guideLabel: "歯科専用シミュレーターを読む →"
    },
    salon: {
      name: "美容室",
      axis: "予約・顧客管理・POS連携も含めて確認してください",
      worry: "予約・顧客管理とレジがバラバラだと、会計の手間が増えます。",
      guideUrl: "./guides/hair-salon-cashless-breakeven.html",
      guideLabel: "美容室専用シミュレーターを読む →"
    },
    izakaya: {
      name: "居酒屋",
      axis: "ピーク時の決済速度と二度打ち削減も含めて確認してください",
      worry: "ピーク時にレジと端末の二度打ちがあると、回転率が落ちます。",
      guideUrl: "./guides/izakaya-restaurant-table-pos.html",
      guideLabel: "居酒屋専用シミュレーターを読む →"
    },
    cafe: {
      name: "カフェ",
      axis: "固定費0円で始め、売上増後に切り替える手もあります",
      worry: "客単価が低く固定費が重いので、まず月額0円で始める判断も有効です。",
      guideUrl: "./guides/personal-cafe-opening-pos.html",
      guideLabel: "カフェ専用シミュレーターを読む →"
    },
    other: {
      name: "その他",
      axis: "POS連携と入金サイクルも含めて確認してください",
      worry: "業態に合ったPOS連携と入金サイクルの確認が大切です。",
      guideUrl: "",
      guideLabel: ""
    }
  };

  var CANDIDATES = {
    airpay: {
      key: "airpay",
      fit: "月66万円未満で固定費リスクなく始めたい店",
      price: "月額0円／主要カード2.48%（中小ディスカウント）",
      points: [
        "POS連携：無料POS『Airレジ』と連携",
        "振込・ブランド：振込手数料0円（ゆうちょ除く）／主要決済網羅",
        "向いている店：まず固定費0円でキャッシュレスを始めたい店"
      ],
      weak: "弱点・注意点：月66万円を超えると1.98%プランより割高になります。Visa年2,000万／Master年1,000万以下などの上限条件・銀聯／電子マネー／QR対象外に注意してください。"
    },
    square: {
      key: "square",
      fit: "入金スピード・審査の早さ・予備確保を重視する店",
      price: "月額0円／主要カード2.50%（年間3,000万円未満条件）",
      points: [
        "POS連携：Square POSレジと一体運用",
        "入金・審査：最短翌営業日入金・オンライン登録で始めやすい",
        "向いている店：資金繰り重視の店や、審査落ちリスクに備える予備候補"
      ],
      weak: "弱点・注意点：料率2.50%のため分岐点は約63.5万円。リーダー4,980円〜（スマホのタッチ決済は0円）。QR・電子マネーは別料率です。"
    },
    stores: {
      key: "stores",
      fit: "月66万円超でネットショップ在庫連携も視野に入れる店",
      price: "現行 年契約 月額3,300円／主要カード1.98%",
      points: [
        "POS連携：ネットショップ・予約システムと在庫連携しやすい",
        "端末条件：スタンダード契約で端末無償（フリーは19,800円）",
        "向いている店：実店舗とECの在庫をまとめたい安定店舗"
      ],
      weak: "弱点・注意点：公式発表により2027年2月1日以降の新規・更新は年契約 月額4,950円（月契約6,930円）へ改定予定です。2027年1月31日までに年契約を開始・切り替えすれば最初の1年間は月額3,300円のまま利用できます。最新料金表を公式サイトで確認してください。"
    },
    paygate: {
      key: "paygate",
      fit: "スマレジ連携＆端末一体型で1.98%を使いたい店",
      price: "月額3,300円／主要カード1.98%（JCB等は2.48%）",
      points: [
        "POS連携：高機能POS『スマレジ』と連携し二度打ちを削減",
        "端末・導入：プリンター・4G内蔵マルチ端末／無料相談から確認",
        "向いている店：月66万円超でPOS連携と手数料削減を両立したい店"
      ],
      weak: "弱点・注意点：月額固定費3,300円がかかります。直近1年のVisa/Master売上2,500万円以内・新規加盟等の条件があり、QR・電子マネーは別料率です。導線は資料請求ではなく無料相談です。"
    }
  };

  function amountBand(a) {
    if (a < 300000) return "under_300k";
    if (a < 590000) return "300k_to_590k";
    if (a <= 730000) return "parity_590k_to_730k";
    if (a <= 1000000) return "730k_to_1m";
    return "over_1m";
  }

  function sendBeaconEvent(payload) {
    var ep = (master.analytics && master.analytics.first_party_endpoint) || "/api/event";
    try {
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon(ep, blob);
      } else if (window.fetch) {
        window.fetch(ep, { method: "POST", body: body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(function () {});
      }
    } catch (_e) {
      /* ignore beacon failure */
    }
  }

  function track(eventName, params) {
    var payload = Object.assign(
      {
        event: eventName,
        page_path: window.location.pathname || "/",
        monthly_card_band: amountBand(state.amount),
        industry_slug: state.industry || "general"
      },
      params || {}
    );
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
    sendBeaconEvent(payload);
  }

  var state = { amount: 1000000, industry: "", currentRate: null, diagnosed: false, stickyClosed: false, started: false };

  function yen(n) {
    return Math.round(n).toLocaleString("ja-JP") + "円";
  }
  function man(a) {
    return (a / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 1 }) + "万円";
  }
  function calc(a) {
    var costZero = a * PRICING.zero.rate;
    var costLow = PRICING.low.monthly + a * PRICING.low.rate;
    var diffMonthly = 0.005 * a - 3300;
    return { costZero: costZero, costLow: costLow, diffMonthly: diffMonthly, diffAnnual: diffMonthly * 12 };
  }
  function zoneOf(a) {
    if (a < 300000) return "low";
    if (a < 590000) return "under";
    if (a <= 730000) return "tie";
    if (a <= 1000000) return "over";
    return "high";
  }
  function pickCandidates(a) {
    if (a < 590000) return { main: CANDIDATES.airpay, sub: CANDIDATES.square };
    if (a <= 730000) return { main: CANDIDATES.airpay, sub: CANDIDATES.paygate };
    return { main: CANDIDATES.paygate, sub: CANDIDATES.square };
  }

  function ctaLinkHtml(key, label, cls, placement) {
    var s = LINKS[key];
    var prSpan = s.isAff ? '<span class="btn-note-pr">PR</span>' : "";
    return (
      '<a class="' + cls + '" href="' + s.url + '" target="_blank" rel="' + s.rel +
      '" data-aff="' + key + '" data-link-type="' + (s.isAff ? "affiliate" : "official") +
      '" data-placement="' + placement + '">' + prSpan + label + " →</a>"
    );
  }

  var $ = function (id) {
    return document.getElementById(id);
  };

  document.querySelectorAll("[data-fee-date]").forEach(function (el) {
    el.textContent = "料金確認日：" + PRICING.feeCheckedDate;
  });

  /* Policy pages (about / privacy) without simulator still get FAQ & outbound tracking */
  var simEl = $("simulator");
  if (!simEl) {
    document.querySelectorAll("#faq details").forEach(function (d) {
      d.addEventListener("toggle", function () {
        if (d.open) track("faq_open", {});
      });
    });
    return;
  }

  var assetPrefix = simEl.dataset.assetPrefix || ".";
  var presetAmount = parseInt(simEl.dataset.presetAmount || "1000000", 10);
  if (isNaN(presetAmount) || presetAmount < 0) presetAmount = 1000000;
  var presetIndustry = simEl.dataset.presetIndustry || "";
  var presetRateRaw = parseFloat(simEl.dataset.presetRate || "");
  var presetRate = !isNaN(presetRateRaw) && presetRateRaw > 0 ? presetRateRaw : null;

  var CHIPS = [300000, 500000, 660000, 1000000, 1500000];
  if ($("chips")) {
    $("chips").innerHTML = CHIPS.map(function (v) {
      return '<button type="button" class="chip" data-amount="' + v + '" aria-pressed="false">' + man(v) + "</button>";
    }).join("");
  }

  function render() {
    var a = state.amount;
    var c = calc(a);
    var zone = zoneOf(a);
    var picks = pickCandidates(a);
    var ind = state.industry ? INDUSTRIES[state.industry] : null;
    var indPrefix = ind ? ind.name + "で" : "";
    var absAnnual = Math.abs(c.diffAnnual);
    var absMonthly = Math.abs(c.diffMonthly);

    $("amount-man").textContent = "＝ 月" + man(a) + "のカード決済";
    document.querySelectorAll(".chip").forEach(function (ch) {
      ch.setAttribute("aria-pressed", Number(ch.dataset.amount) === a ? "true" : "false");
    });

    var currentCost = state.currentRate && state.currentRate > 0 ? (a * state.currentRate) / 100 : null;
    var bestCost = Math.min(c.costZero, c.costLow);
    var bestLabel = c.diffMonthly > 0 ? "1.98%プラン" : "月額0円プラン";
    var savingAnnual = currentCost !== null ? (currentCost - bestCost) * 12 : null;

    var verdict, annualHtml, sub;
    if (savingAnnual !== null && savingAnnual > 0) {
      verdict = indPrefix + "月" + man(a) + "・現在" + state.currentRate + "%の店は、見直しで削減が見込めます";
      annualHtml = '年間 <span>' + Math.round(savingAnnual).toLocaleString("ja-JP") + '</span><span class="yen">円 削減見込み</span>';
      sub = "現在 月" + yen(currentCost) + " → " + bestLabel + " 月" + yen(bestCost) + "（月あたり約" + yen(savingAnnual / 12) + "の差／主要カード対象）";
    } else if (zone === "tie") {
      verdict = indPrefix + "月" + man(a) + "の店は、ほぼ互角です";
      annualHtml = absAnnual === 0
        ? '差額 <span>0</span><span class="yen">円（分岐点ちょうど）</span>'
        : '年間差額は約 <span>' + Math.round(absAnnual).toLocaleString("ja-JP") + '</span><span class="yen">円程度</span>';
      sub = "料金差は小さいので、POS連携・審査速度・入金サイクルで選ぶのがおすすめです。本命と予備の両方を確認してください。";
    } else if (c.diffMonthly > 0) {
      verdict = indPrefix + "月" + man(a) + "の店は、1.98%プランが有利です";
      annualHtml = '年間 <span>' + Math.round(absAnnual).toLocaleString("ja-JP") + '</span><span class="yen">円 お得</span>';
      sub = "月あたり約" + yen(absMonthly) + "の差。" + (zone === "high" ? "放置するほど差が積み上がります。現在の契約料率も入力すると削減見込みが分かります。" : "決済額が増えるほど差は広がります。") + (ind ? " " + ind.axis + "。" : "");
    } else {
      verdict = indPrefix + "月" + man(a) + "の店は、月額0円プランが有利です";
      annualHtml = '年間 <span>' + Math.round(absAnnual).toLocaleString("ja-JP") + '</span><span class="yen">円 お得</span>';
      sub = "月あたり約" + yen(absMonthly) + "の差。" + (zone === "low" ? "固定費をかけずにまず始めるのがおすすめです。" : "将来66万円を超えたら、その時点で見直してください。") + (ind ? " " + ind.axis + "。" : "");
    }

    $("verdict").textContent = verdict;
    $("annual").innerHTML = annualHtml;
    $("annual-sub").textContent = sub;

    var rows = [];
    if (currentCost !== null) rows.push({ label: "現在の契約（" + state.currentRate + "%）", val: currentCost, cls: "now" });
    rows.push({ label: PRICING.zero.label, val: c.costZero, cls: c.costZero <= c.costLow ? "win" : "" });
    rows.push({ label: PRICING.low.label, val: c.costLow, cls: c.costLow < c.costZero ? "win" : "" });
    var maxVal = Math.max.apply(null, rows.map(function (r) { return r.val; })) || 1;
    $("bars").innerHTML = rows.map(function (r) {
      return '<div class="bar-row"><span>' + r.label + '</span><div class="bar-track"><div class="bar-fill ' + r.cls + '" style="width:' + Math.max(4, (r.val / maxVal) * 100) + '%"></div></div><span class="bar-val">月' + yen(r.val) + "</span></div>";
    }).join("");

    function tblRow(label, monthly, fee, total, win) {
      return "<tr" + (win ? ' class="win"' : "") + "><td>" + label + "</td><td>" + yen(monthly) + "</td><td>" + yen(fee) + "</td><td>" + yen(total) + "</td></tr>";
    }
    $("breakdown").innerHTML =
      "<thead><tr><th>プラン</th><th>月額固定費</th><th>手数料</th><th>月間総コスト</th></tr></thead><tbody>" +
      (currentCost !== null ? tblRow("現在の契約（" + state.currentRate + "%）", 0, currentCost, currentCost, false) : "") +
      tblRow(PRICING.zero.label, 0, c.costZero, c.costZero, c.costZero <= c.costLow) +
      tblRow(PRICING.low.label, 3300, a * PRICING.low.rate, c.costLow, c.costLow < c.costZero) +
      "</tbody>";

    $("result-note").textContent =
      "※ 試算は主要カード（Visa／Mastercard）対象の前提値です。QR決済・電子マネーは料率が異なる場合があります。適用条件・年間上限・端末代は各公式サイトでご確認ください。Square（2.50%）と比較する場合の分岐点は約63.5万円（3,300円÷0.52%）です。STORES 決済は2027年2月1日以降、年契約月額3,300円→4,950円へ改定予定（改定後の分岐点は約99万円／2027年1月31日までに年契約を開始・切り替えすれば最初の1年間は月額3,300円のまま）です。";

    function candCard(cand, role, isMain) {
      var s = LINKS[cand.key];
      var mainBtnLabel = cand.key === "paygate" ? "PAYGATEに無料相談する" : "公式サイトでこのプランの条件を確認する";
      var subBtnLabel = "審査に備えて" + s.name + "の公式条件も確認する";
      var micro = cand.key === "paygate"
        ? "無料・登録不要で約1分（資料請求ではなく導入相談・問い合わせ窓口で自店の適用条件を確認できます）"
        : s.note;
      return (
        '<div class="cand' + (isMain ? " main" : "") + '">' +
        '<div class="role">' + role + (isMain ? "｜あなたの店向け" : "") + "</div>" +
        "<h3>" + s.name + '</h3><div class="price">' + cand.price + "</div>" +
        "<p>" + cand.fit + "</p><ul>" +
        cand.points.map(function (pt) { return "<li>" + pt + "</li>"; }).join("") +
        '</ul><div class="weak">' + cand.weak + "</div>" +
        ctaLinkHtml(cand.key, isMain ? mainBtnLabel : subBtnLabel, "btn " + (isMain ? "btn-primary" : "btn-ghost"), "result") +
        '<p class="micro">' + micro + "</p></div>"
      );
    }

    $("candidates").innerHTML =
      candCard(picks.main, zone === "tie" ? "候補A（固定費リスクなし）" : "本命候補（コスト最安）", true) +
      candCard(picks.sub, zone === "tie" ? "候補B（POS連携・1.98%）" : "予備候補（入金・審査速度）", false);

    renderCompare(picks.main.key);
    renderFinal(a, absAnnual, picks, savingAnnual, zone);

    var stickyBtn = $("sticky-btn");
    if (state.diagnosed) {
      var label = savingAnnual !== null && savingAnnual > 0
        ? "年間" + Math.round(savingAnnual).toLocaleString("ja-JP") + "円削減見込み｜公式条件を確認"
        : zone === "tie"
          ? "ほぼ互角｜本命・予備の条件を確認"
          : "年間" + Math.round(absAnnual).toLocaleString("ja-JP") + "円お得｜公式条件を確認";
      stickyBtn.textContent = label;
      stickyBtn.href = LINKS[picks.main.key].url;
      stickyBtn.target = "_blank";
      stickyBtn.rel = LINKS[picks.main.key].rel;
      stickyBtn.dataset.aff = picks.main.key;
      stickyBtn.dataset.linkType = LINKS[picks.main.key].isAff ? "affiliate" : "official";
      stickyBtn.dataset.placement = "sticky";
    }
  }

  function renderCompare(recoKey) {
    var data = [
      { key: "paygate", monthly: "3,300円", rate: "1.98%〜", terminal: "条件で0円", payout: "月2回", pos: "スマレジと連携", fit: "月66万円超・POS連携重視" },
      { key: "stores", monthly: "3,300円*", rate: "1.98%", terminal: "年契約で無償", payout: "最短翌々日", pos: "EC・予約連携", fit: "実店舗×ネットショップ", extra: "※2027/2/1以降 年契約4,950円へ改定予定" },
      { key: "airpay", monthly: "0円", rate: "2.48%", terminal: "条件で貸与", payout: "月3〜6回", pos: "Airレジと連携", fit: "月66万円未満・固定費0円" },
      { key: "square", monthly: "0円", rate: "2.50%", terminal: "4,980円〜", payout: "最短翌営業日", pos: "Square POS一体", fit: "入金速度・予備確保" },
      { key: "smaregi", monthly: "公式確認", rate: "—（POS本体）", terminal: "—", payout: "—", pos: "PAYGATE等と連携", fit: "POSレジを見直したい店" }
    ];
    $("compare").innerHTML =
      "<thead><tr><th>サービス</th><th>月額</th><th>主要カード料率</th><th>端末費用</th><th>入金サイクル</th><th>POS連携</th><th>向いている店</th><th></th></tr></thead><tbody>" +
      data.map(function (d) {
        var s = LINKS[d.key];
        var reco = d.key === recoKey;
        var prBadge = s.isAff ? '<span class="pr-mini">PR</span>' : "";
        var extraHtml = d.extra ? '<span class="hike-note">' + d.extra + "</span>" : "";
        return (
          "<tr" + (reco ? ' class="reco"' : "") + "><th>" +
          prBadge + '<a href="' + s.url + '" target="_blank" rel="' + s.rel + '" data-aff="' + d.key + '" data-link-type="' + (s.isAff ? "affiliate" : "official") + '" data-placement="ranking">' + s.name + "</a>" +
          (reco ? '<span class="reco-tag">あなたの店向け</span>' : "") + "</th>" +
          "<td>" + d.monthly + extraHtml + "</td><td>" + d.rate + "</td><td>" + d.terminal + "</td><td>" + d.payout + "</td><td>" + d.pos + "</td><td>" + d.fit + "</td>" +
          "<td>" + ctaLinkHtml(d.key, s.cta, "btn btn-ghost", "ranking") + "</td></tr>"
        );
      }).join("") + "</tbody>";
  }

  function renderFinal(a, absAnnual, picks, savingAnnual, zone) {
    if (!state.diagnosed) {
      $("final-cta").innerHTML =
        "<h2>まずは30秒診断で、あなたの店の差額を出してください</h2>" +
        "<p>金額を入れるだけで、本命と予備の候補まで分かります。登録は不要です。</p>" +
        '<a class="btn btn-primary" href="#simulator">無料で年間差額を診断する →</a>';
      return;
    }
    var diffText = savingAnnual !== null && savingAnnual > 0
      ? "現在契約比で年間" + Math.round(savingAnnual).toLocaleString("ja-JP") + "円の削減見込み"
      : zone === "tie"
        ? "ほぼ互角なので、連携と審査速度で選ぶ段階"
        : "年間" + Math.round(absAnnual).toLocaleString("ja-JP") + "円の差";
    var mainLabel = picks.main.key === "paygate" ? "PAYGATEに無料相談する" : "月" + man(a) + "の店向け条件を確認する";
    var microText = picks.main.key === "paygate"
      ? "無料・登録不要で約1分／資料請求ではなく導入相談・問い合わせ窓口で確認できます"
      : "公式サイトへ移動します／申込前に審査条件と最新料金を確認できます";
    $("final-cta").innerHTML =
      "<h2>月" + man(a) + "の店は、" + diffText + "です</h2>" +
      "<p>本命は" + LINKS[picks.main.key].name + "、予備は" + LINKS[picks.sub.key].name + "。審査に備えて、2社同時に条件確認するのがおすすめです。</p>" +
      ctaLinkHtml(picks.main.key, mainLabel, "btn btn-primary", "final") +
      '<p class="micro" style="color:#C7D6E6">' + microText + "</p>";
  }

  /* 業種カード（抽出済みWebPイラスト＋専用ガイドリンク：トップページのみ描画） */
  var INDUSTRY_IMG = {
    dental: { src: assetPrefix + "/assets/img/dental.webp", alt: "歯科医院の受付で患者さんがカード決済をしているイラスト" },
    salon: { src: assetPrefix + "/assets/img/salon.webp", alt: "美容室のレジでお客様がカード決済をしているイラスト" },
    izakaya: { src: assetPrefix + "/assets/img/izakaya.webp", alt: "居酒屋のレジ前でお客様がカード決済をしているイラスト" },
    cafe: { src: assetPrefix + "/assets/img/cafe.webp", alt: "カフェのカウンターでお客様がカード決済をしているイラスト" }
  };
  if ($("industry-cards")) {
    $("industry-cards").innerHTML = ["dental", "salon", "izakaya", "cafe"].map(function (k) {
      var i = INDUSTRIES[k];
      var img = INDUSTRY_IMG[k];
      return (
        '<div class="card ind-card">' +
        '<img class="ind-img" src="' + img.src + '" alt="' + img.alt + '" width="796" height="796" loading="lazy">' +
        '<div class="ind-body"><h3>' + i.name + "</h3><p>" + i.worry + "</p>" +
        '<a class="guide-link" href="' + i.guideUrl + '" data-industry-guide="' + k + '">' + i.guideLabel + "</a>" +
        '<button type="button" class="btn btn-ghost" data-industry="' + k + '">' + i.name + "で試算する →</button></div></div>"
      );
    }).join("");
  }

  /* 試算例（実在事例ではないことを明示：トップページのみ描画） */
  if ($("examples")) {
    $("examples").innerHTML = [
      { label: "モデル試算例①：月30万円の店", a: 300000 },
      { label: "モデル試算例②：月100万円の店", a: 1000000 },
      { label: "モデル試算例③：月150万円の店", a: 1500000 }
    ].map(function (e) {
      var c = calc(e.a);
      var win = c.diffMonthly > 0 ? "1.98%プラン" : "月額0円プラン";
      return (
        '<div class="card example"><span class="tag">' + e.label + "</span>" +
        '<div class="save">年間' + Math.round(Math.abs(c.diffAnnual)).toLocaleString("ja-JP") + "円お得</div>" +
        "<p>" + win + "が有利（月あたり約" + yen(Math.abs(c.diffMonthly)) + "の差）。</p></div>"
      );
    }).join("");
  }

  /* 入力イベント */
  function setAmount(v, source) {
    v = Math.max(0, Math.min(10000000, Math.round(Number(v) || 0)));
    state.amount = v;
    $("amount").value = v;
    $("slider").value = Math.max(100000, Math.min(3000000, v));
    if (source) {
      state.diagnosed = true;
      if (!state.started) {
        state.started = true;
        track("simulator_start", { trigger: source });
      }
    }
    render();
  }

  $("amount").addEventListener("input", function (e) { setAmount(e.target.value, "amount_input"); });
  $("slider").addEventListener("input", function (e) { setAmount(e.target.value, "slider"); });
  $("chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-amount]");
    if (!b) return;
    setAmount(Number(b.dataset.amount), "preset_chip");
  });
  $("industry").addEventListener("change", function (e) {
    state.industry = e.target.value;
    state.diagnosed = true;
    render();
  });
  $("current-rate").addEventListener("input", function (e) {
    var v = parseFloat(e.target.value);
    state.currentRate = isNaN(v) ? null : v;
    state.diagnosed = true;
    render();
  });
  $("diagnose").addEventListener("click", function () {
    state.diagnosed = true;
    render();
    track("simulator_complete", { trigger: "diagnose_button" });
    $("result-section").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  if ($("industry-cards")) {
    $("industry-cards").addEventListener("click", function (e) {
      var gl = e.target.closest("[data-industry-guide]");
      if (gl) {
        track("industry_guide_click", { industry_slug: gl.dataset.industryGuide });
        return;
      }
      var b = e.target.closest("[data-industry]");
      if (!b) return;
      state.industry = b.dataset.industry;
      if ($("industry")) $("industry").value = state.industry;
      state.diagnosed = true;
      render();
      track("industry_guide_click", { industry_slug: state.industry });
      $("simulator").scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }
  document.querySelectorAll("#faq details").forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (d.open) track("faq_open", {});
    });
  });
  document.addEventListener("click", function (e) {
    var link = e.target.closest("[data-aff]");
    if (!link) return;
    var placement = link.dataset.placement || "other";
    var eventName = placement === "result"
      ? "result_cta_click"
      : placement === "ranking"
        ? "ranking_cta_click"
        : placement === "sticky"
          ? "sticky_cta_click"
          : "affiliate_outbound";
    var params = {
      placement: placement,
      destination_id: link.dataset.aff,
      link_type: link.dataset.linkType || "official"
    };
    track(eventName, params);
    if (eventName !== "affiliate_outbound" && params.link_type === "affiliate") {
      track("affiliate_outbound", params);
    }
  });

  if ($("sticky-close")) {
    $("sticky-close").addEventListener("click", function () {
      state.stickyClosed = true;
      if ($("sticky")) $("sticky").hidden = true;
    });
  }
  if ("IntersectionObserver" in window && $("final-section") && $("sticky")) {
    new IntersectionObserver(function (entries) {
      if (state.stickyClosed) return;
      $("sticky").hidden = entries[0].isIntersecting;
    }, { threshold: 0.15 }).observe($("final-section"));
  }

  if (presetIndustry && $("industry")) {
    state.industry = presetIndustry;
    $("industry").value = presetIndustry;
  }
  if (presetRate !== null && $("current-rate")) {
    state.currentRate = presetRate;
    $("current-rate").value = String(presetRate);
  }
  setAmount(presetAmount, false);
})();

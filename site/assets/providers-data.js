/* Auto-generated from data/providers.json by pipeline/build_site.py */
window.POS_SIMULATOR_DATA = {
  "schema_version": "1.2.0",
  "last_verified_date": "2026-12-29",
  "breakeven_monthly_card_yen": 660000,
  "breakeven_square_monthly_card_yen": 634615,
  "parity_zone_monthly_card_yen": [
    590000,
    730000
  ],
  "analytics": {
    "first_party_endpoint": "/api/event",
    "ga4_measurement_id": "",
    "cloudflare_beacon_token": ""
  },
  "compliance_rules": {
    "mandatory_pr_disclosure": "[PR] 本ページはプロモーション（アフィリエイト広告）を含みます。",
    "disclaimer": "本シミュレーションは各社公開の中小事業者向けプラン（Visa/Mastercard等）を基準とした概算試算です。業種・年間キャッシュレス決済高・審査結果・QR/電子マネー比率等により実際の適用料率は異なります。お申し込み前に必ず各公式サイトの最新規約・料金表をご確認ください。",
    "prohibited_phrases": [
      "絶対得する",
      "必ず審査に通る",
      "100%安くなる",
      "業界最安保証",
      "誰でも確実に1.98%",
      "日本一安い"
    ]
  },
  "providers": [
    {
      "id": "smaregi_paygate",
      "name": "スマレジ・PAYGATE（中小事業者プラン）",
      "short_name": "スマレジ・PAYGATE",
      "affiliate_status": "approved",
      "conversion_point": "無料導入相談・問い合わせ",
      "tier_group": "low_rate_monthly_paid",
      "monthly_fee_yen": 3300,
      "card_fee_rate": 0.0198,
      "standard_card_fee_rate": 0.0324,
      "rate_display": "1.98%〜（Visa/Master中小事業者プラン／JCB等は2.48%）",
      "eligibility_note": "中小事業者向けプラン適用時（新規加盟・直近1年間のVisa/Master合計売上高2,500万円以内等の条件あり。QR・電子マネーは3.24%等の別料率）",
      "payout_cycle": "月2回入金（15日締当月末・末日締翌月15日等）",
      "transfer_fee_note": "指定条件により無料〜所定手数料",
      "terminal_note": "キャンペーン適用でプリンター・4G内蔵マルチ端末0円条件あり",
      "pos_strength": true,
      "cashflow_strength": false,
      "highlight_tag": "高機能POS『スマレジ』連携＆レシート印刷一体型端末でレジ業務を自動化",
      "official_pricing_url": "https://smaregi.jp/payment/",
      "affiliate_url": "https://smaregi.jp/lp/payment05/?_by=OpI1Nfco.1TKzWfUlnI&utm_source=dairin&utm_campaign=pg&utm_medium=affiliate&argument=3WnqeVVP&dmai=a64acf4e108caa",
      "cta_label": "[PR] スマレジ・PAYGATEの1.98%適用条件・端末0円を無料相談で確認する",
      "cta_microcopy": "無料・登録不要で約1分（資料請求ではなく導入相談・問い合わせ窓口で自店の適用条件を確認できます）",
      "sub_actions": [
        {
          "id": "smaregi_online_consult",
          "affiliate_status": "approved",
          "conversion_point": "無料オンライン相談・ショールーム予約",
          "label": "[PR] 導入費用・構成をプロに相談する（無料オンライン相談・ショールーム予約）",
          "url": "https://smaregi.jp/lp/online/?_by=OpI1Nfco.mInVhfb5Vd&utm_source=dairin&utm_campaign=sw&utm_medium=affiliate&argument=3WnqeVVP&dmai=a639acad57be79"
        },
        {
          "id": "smaregi_pos_doc",
          "affiliate_status": "approved",
          "conversion_point": "POSサービス資料ダウンロード・問い合わせ",
          "label": "[PR] POSレジ『スマレジ』本体の無料サービス資料（PDF）を入手する",
          "url": "https://smaregi.jp/lp/al_general04/?_by=OpI1Nfco.3umXEkshsL&utm_source=dairin&utm_campaign=sw&utm_medium=affiliate&argument=3WnqeVVP&dmai=a639acad57be79"
        }
      ],
      "comparison_role": "月間カード決済66万円以上の店舗・POSレジ一体運用したい店舗の本命①"
    },
    {
      "id": "stores_standard",
      "name": "STORES 決済（スタンダードプラン）",
      "short_name": "STORES 決済",
      "affiliate_status": "rejected",
      "conversion_point": "公式料金・条件確認",
      "tier_group": "low_rate_monthly_paid",
      "monthly_fee_yen": 3300,
      "card_fee_rate": 0.0198,
      "standard_card_fee_rate": 0.0324,
      "rate_display": "1.98%（Visa/Master中小支援・年契約時 月額3,300円／フリーは月額0円・2.48%）",
      "eligibility_note": "年契約時 月額3,300円（月契約は3,960円）かつ中小支援条件適用時（QR・電子マネー等は別料率）。※公式発表により2027年2月1日以降の新規・更新は年契約 月額4,950円（月契約6,930円）へ改定予定（改定後の分岐点は約99万円）。2027年1月31日までに年契約を開始・切り替えすれば、最初の1年間は月額3,300円のまま利用できます（公式サイトで最新条件をご確認ください）。",
      "payout_cycle": "手動入金で最短翌々日（自動入金は月1回）",
      "transfer_fee_note": "入金額10万円以上で振込手数料0円（10万円未満は200円）",
      "terminal_note": "スタンダードプラン契約で決済端末無償（フリープランは19,800円）",
      "pos_strength": true,
      "cashflow_strength": false,
      "highlight_tag": "年契約 月額3,300円で主要カード1.98%＆決済端末無償・ネットショップ在庫連携に対応",
      "official_pricing_url": "https://stores.jp/payments",
      "affiliate_url": "https://px.a8.net/svt/ejp?a8mat=REPLACE_WITH_STORES_CODE",
      "cta_label": "STORES 決済の公式サイトでこのプランの条件・料金改定詳細を確認する",
      "cta_microcopy": "STORES 公式サイトへ移動します（無料・登録不要で最新の料金表と適用条件を確認可能）",
      "comparison_role": "ネットショップ・予約システムと在庫連携したい店舗の比較候補"
    },
    {
      "id": "airpay",
      "name": "Airペイ（決済手数料ディスカウントプログラム）",
      "short_name": "Airペイ",
      "affiliate_status": "pending",
      "conversion_point": "公式キャンペーン・対象条件確認",
      "tier_group": "zero_monthly_standard",
      "monthly_fee_yen": 0,
      "card_fee_rate": 0.0248,
      "standard_card_fee_rate": 0.0324,
      "rate_display": "2.48%（中小ディスカウント適用時・主要6ブランド／通常3.24%）",
      "eligibility_note": "中小企業定義・上場企業非関連・ブランド別年間決済上限（例：Visa 2,000万円以下／Master 1,000万円以下等）を満たす対面決済が対象（銀聯・電子マネー・QRは対象外）",
      "payout_cycle": "月3回または月6回入金（みずほ・三菱UFJ・三井住友は月6回）",
      "transfer_fee_note": "すべての金融機関で振込手数料0円（ゆうちょ銀行除く）",
      "terminal_note": "キャンペーンでカードリーダー無償貸与（操作用iPadまたはiPhoneが別途必要）",
      "pos_strength": true,
      "cashflow_strength": false,
      "highlight_tag": "月額固定費0円＆振込手数料0円・対応決済ブランド数が国内最大級（無料POS『Airレジ』連携）",
      "official_pricing_url": "https://airregi.jp/payment/",
      "affiliate_url": "https://px.a8.net/svt/ejp?a8mat=REPLACE_WITH_AIRPAY_CODE",
      "cta_label": "Airペイ公式サイトで2.48%適用条件・端末貸与キャンペーンを確認する",
      "cta_microcopy": "Airペイ公式サイトへ移動します（申し込み前の対象条件・対応端末確認は無料・登録不要）",
      "comparison_role": "月間カード決済66万円未満の店舗・固定費リスクゼロで始めたい店舗の定番候補"
    },
    {
      "id": "square",
      "name": "Square（スクエア・中小事業者向け決済手数料）",
      "short_name": "Square",
      "affiliate_status": "pending",
      "conversion_point": "無料アカウント作成・公式条件確認",
      "tier_group": "zero_monthly_standard",
      "monthly_fee_yen": 0,
      "card_fee_rate": 0.025,
      "standard_card_fee_rate": 0.0325,
      "rate_display": "2.50%（年間キャッシュレス3,000万円未満の中小条件／通常3.25%）",
      "eligibility_note": "年間キャッシュレス決済総額3,000万円未満・中小企業定義を満たす対象店舗（主要6ブランド対面決済対象。電子マネー・QR等は別料率）",
      "payout_cycle": "最短翌営業日入金（三井住友・みずほ）または週1回入金",
      "transfer_fee_note": "すべての銀行口座で振込手数料0円",
      "terminal_note": "Square リーダー 4,980円〜（iPhone/Androidのタッチ決済なら専用端末0円で利用可）",
      "pos_strength": true,
      "cashflow_strength": true,
      "highlight_tag": "月額0円＆最短翌営業日入金・オンライン登録のみで審査が早く予備確保にも適する",
      "official_pricing_url": "https://squareup.com/jp/ja/payments",
      "affiliate_url": "https://px.a8.net/svt/ejp?a8mat=REPLACE_WITH_SQUARE_CODE",
      "cta_label": "Square公式サイトで2.50%条件・無料アカウント作成を確認する",
      "cta_microcopy": "Square公式サイトへ移動します（初期・月額0円、最短翌営業日入金の条件を確認可能）",
      "comparison_role": "資金繰り（翌日入金）重視・審査スピード重視・予備アカウント確保の有力候補"
    }
  ],
  "cross_sell_offers": [
    {
      "id": "smaregi_timecard",
      "affiliate_status": "approved",
      "conversion_point": "無料サービス資料ダウンロード・問い合わせ",
      "badge": "店舗DX 同時見直し推奨",
      "title": "レジ導入・見直しと一緒に「シフト作成・勤怠集計」も自動化しませんか？",
      "description": "POSレジ『スマレジ』とシームレスに連携するクラウド勤怠管理『スマレジ・タイムカード』。紙タイムカードの集計やシフト調整の手間を削減したい店舗オーナー向けの無料サービス資料です。",
      "cta_label": "[PR] スマレジ・タイムカードの無料サービス資料（PDF）を入手する",
      "affiliate_url": "https://timecard.smaregi.jp/lp/versatility03/?_by=OpI1Nfco.aScXRLOBkt&utm_source=dairin&utm_medium=affiliate&utm_campaign=timecard&argument=3WnqeVVP&dmai=a68142d36272dc"
    }
  ]
};

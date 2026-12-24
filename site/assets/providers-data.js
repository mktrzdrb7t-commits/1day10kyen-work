/* Auto-generated from data/providers.json by pipeline/build_site.py */
window.POS_SIMULATOR_DATA = {
  "schema_version": "1.1.0",
  "last_verified_date": "2026-12-23",
  "breakeven_monthly_card_yen": 660000,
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
      "tier_group": "low_rate_monthly_paid",
      "monthly_fee_yen": 3300,
      "card_fee_rate": 0.0198,
      "standard_card_fee_rate": 0.0324,
      "rate_display": "1.98%〜（Visa/Master中小事業者プラン）",
      "eligibility_note": "中小事業者向けプラン適用時（新規導入・年間売上等の適用条件あり）",
      "payout_cycle": "月2回入金（15日締当月末・末日締翌月15日等）",
      "transfer_fee_note": "指定条件により無料〜所定手数料",
      "terminal_note": "キャンペーン適用でプリンター・4G内蔵マルチ端末0円条件あり",
      "pos_strength": true,
      "cashflow_strength": false,
      "highlight_tag": "高機能POS『スマレジ』連携＆レシート印刷一体型端末でレジ業務を自動化",
      "official_pricing_url": "https://smaregi.jp/payment/",
      "affiliate_url": "https://smaregi.jp/lp/payment05/?_by=OpI1Nfco.1TKzWfUlnI&utm_source=dairin&utm_campaign=pg&utm_medium=affiliate&argument=3WnqeVVP&dmai=a64acf4e108caa",
      "cta_label": "[PR] スマレジ・PAYGATE（1.98%〜・端末キャンペーン）を無料問い合わせで確認",
      "sub_actions": [
        {
          "label": "[PR] まずはPOSレジ『スマレジ』の無料サービス資料（PDF）をダウンロード",
          "url": "https://smaregi.jp/lp/al_general04/?_by=OpI1Nfco.3umXEkshsL&utm_source=dairin&utm_campaign=sw&utm_medium=affiliate&argument=3WnqeVVP&dmai=a639acad57be79"
        },
        {
          "label": "[PR] 自店に合う構成・導入費用をプロに聞く（無料オンライン相談・ショールーム予約）",
          "url": "https://smaregi.jp/lp/online/?_by=OpI1Nfco.mInVhfb5Vd&utm_source=dairin&utm_campaign=sw&utm_medium=affiliate&argument=3WnqeVVP&dmai=a639acad57be79"
        }
      ],
      "comparison_role": "月間カード決済66万円以上の店舗・POSレジ一体運用したい店舗の本命①"
    },
    {
      "id": "stores_standard",
      "name": "STORES 決済（スタンダードプラン）",
      "short_name": "STORES 決済",
      "tier_group": "low_rate_monthly_paid",
      "monthly_fee_yen": 3300,
      "card_fee_rate": 0.0198,
      "standard_card_fee_rate": 0.0324,
      "rate_display": "1.98%（Visa/Masterスタンダードプラン／フリーは月額0円・2.48%）",
      "eligibility_note": "月額3,300円のスタンダードプラン契約かつ中小支援条件適用時",
      "payout_cycle": "手動入金で最短翌々日（自動入金は月1回）",
      "transfer_fee_note": "入金額10万円以上で振込手数料0円（10万円未満は200円）",
      "terminal_note": "スタンダードプラン契約で決済端末無償（フリープランは19,800円）",
      "pos_strength": true,
      "cashflow_strength": false,
      "highlight_tag": "月額3,300円で主要カード1.98%＆決済端末無償・ネットショップ在庫連携にも強い",
      "official_pricing_url": "https://stores.jp/payments",
      "affiliate_url": "https://px.a8.net/svt/ejp?a8mat=REPLACE_WITH_STORES_CODE",
      "cta_label": "[PR] STORES 決済の公式料金表・無料資料を見る",
      "comparison_role": "月間カード決済66万円以上の店舗が比較稟議で並べて確認すべき本命②"
    },
    {
      "id": "airpay",
      "name": "Airペイ（決済手数料ディスカウントプログラム）",
      "short_name": "Airペイ",
      "tier_group": "zero_monthly_standard",
      "monthly_fee_yen": 0,
      "card_fee_rate": 0.0248,
      "standard_card_fee_rate": 0.0324,
      "rate_display": "2.48%（中小ディスカウント適用時／通常3.24%）",
      "eligibility_note": "中小企業庁定義等に準ずる中小事業者ディスカウントプログラム適用時",
      "payout_cycle": "月3回または月6回入金（みずほ・三菱UFJ・三井住友は月6回）",
      "transfer_fee_note": "すべての金融機関で振込手数料0円（ゆうちょ銀行除く）",
      "terminal_note": "キャンペーンでカードリーダー無償貸与（操作用iPadまたはiPhoneが別途必要）",
      "pos_strength": true,
      "cashflow_strength": false,
      "highlight_tag": "月額固定費0円＆振込手数料0円・対応決済ブランド数が国内最大級（無料POS『Airレジ』連携）",
      "official_pricing_url": "https://airregi.jp/payment/",
      "affiliate_url": "https://px.a8.net/svt/ejp?a8mat=REPLACE_WITH_AIRPAY_CODE",
      "cta_label": "[PR] Airペイの端末無償キャンペーン・申込条件を確認する",
      "comparison_role": "月間カード決済66万円未満の店舗・固定費リスクゼロで始めたい店舗の定番①"
    },
    {
      "id": "square",
      "name": "Square（スクエア・中小事業者向け決済手数料）",
      "short_name": "Square",
      "tier_group": "zero_monthly_standard",
      "monthly_fee_yen": 0,
      "card_fee_rate": 0.025,
      "standard_card_fee_rate": 0.0325,
      "rate_display": "2.50%（年間キャッシュレス3,000万円未満の中小条件／通常3.25%）",
      "eligibility_note": "年間キャッシュレス決済高3,000万円未満等の中小事業者要件を満たす新規・対象店舗",
      "payout_cycle": "最短翌営業日入金（三井住友・みずほ）または週1回入金",
      "transfer_fee_note": "すべての銀行口座で振込手数料0円",
      "terminal_note": "Square リーダー 4,980円〜（iPhone/Androidのタッチ決済なら専用端末0円で即日利用可）",
      "pos_strength": true,
      "cashflow_strength": true,
      "highlight_tag": "月額0円＆最短翌営業日入金・オンライン登録のみで最短当日から決済受付スタート可能",
      "official_pricing_url": "https://squareup.com/jp/ja/payments",
      "affiliate_url": "https://px.a8.net/svt/ejp?a8mat=REPLACE_WITH_SQUARE_CODE",
      "cta_label": "[PR] Squareの無料アカウントを3分で作成する（初期・月額0円）",
      "comparison_role": "資金繰り（翌日入金）重視・審査スピード重視・滑り止めアカウント確保の必須候補"
    }
  ],
  "cross_sell_offers": [
    {
      "id": "smaregi_timecard",
      "badge": "店舗DX 同時見直し推奨",
      "title": "レジ導入・見直しと一緒に「シフト作成・勤怠集計」も自動化しませんか？",
      "description": "POSレジ『スマレジ』とシームレスに連携するクラウド勤怠管理『スマレジ・タイムカード』。紙タイムカードの集計やシフト調整の手間を削減したい店舗オーナー向けの無料サービス資料です。",
      "cta_label": "[PR] スマレジ・タイムカードの無料サービス資料（PDF）をダウンロード",
      "affiliate_url": "https://timecard.smaregi.jp/lp/versatility03/?_by=OpI1Nfco.aScXRLOBkt&utm_source=dairin&utm_medium=affiliate&utm_campaign=timecard&argument=3WnqeVVP&dmai=a68142d36272dc"
    }
  ]
};

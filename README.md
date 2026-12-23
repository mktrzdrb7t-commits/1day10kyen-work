# 店舗キャッシュレス決済＆POSレジ 損益分岐シミュレーター（3役AI自動監査システム）

「平日0分・日曜朝にスマホで10分の一括承認のみ」で運用する、店舗DX特化型の損益分岐シミュレーターWebサイト＆マルチエージェント自動監査パイプライン一式です。

---

## 1. フォルダ構成

* `site/` — **公開Webサイト本体**（Cloudflare Pages の公開ディレクトリに指定します）
  * `site/index.html` — 総合トップページ（月66万円の損益分岐シミュレーター・稟議メモコピー＆PDF印刷対応）
  * `site/guides/*.html` — 3役AI監査を通過した業種×月商別の専用プリセット計算機付きページ群
  * `site/sitemap.xml` — Google検索登録用サイトマップ（自動更新）
* `data/` — **単一データマスター＆監査台帳**
  * `data/providers.json` — **最重要**：全ページの料金計算・手数料率・ASPアフィリエイトリンクを一元管理するマスターファイル
  * `data/topics_queue.json` — 自動生成する「業種×売上規模」のキーワード予約キュー
  * `data/verified_articles/` — 裏取り監査・法務監査を満点通過した記事JSON
  * `data/weekly_approval_summary.md` — 日曜朝にあなたがスマホで読む週間サマリー
* `pipeline/` — **外部ライブラリ不要（Python標準機能のみ）で動く3役AIパイプライン**
  * `check_official_fees.py` — 各社公式料金ページへ実アクセスし、料率変更を監視
  * `agents.py` — ①執筆AI、②プログラム機械検査＋裏取り監査AI、③景品表示法・重複監査ゲートAI
  * `build_site.py` — `providers.json` と合格記事から全HTMLとサイトマップを一括生成
  * `run_pipeline.py` — 最大2回の自動差し戻し＆不合格時の自動破棄（Fail-Closed）を制御
* `.github/workflows/nightly_editorial.yml` — 火・木・土の早朝にクラウド上で自動実行し、日曜承認用のPull Requestを1つにまとめる設定

---

## 2. 今すぐこのMacで画面を確認する方法

サーバー起動すら不要です。Finderで以下のファイルをダブルクリックするだけでブラウザで動作します。

* `site/index.html`

コマンドで監査ゲートの自己診断テストや初期ページ再ビルドを行う場合：

```bash
python3 pipeline/run_pipeline.py --self-test
python3 pipeline/run_pipeline.py --build-starters
```

---

## 3. 本番公開＆収益化までの初期セットアップ（最初の週末作業）

### 手順①：GitHub と Cloudflare Pages（無料）でサイトをWeb公開する
1. GitHub（無料）で新規リポジトリを作成し、このフォルダ一式をアップロード（Push）します。
2. Cloudflare Pages（無料）にログインし、「GitHubと連携」してこのリポジトリを選びます。
   * **ビルド出力ディレクトリ（Build output directory）** に `site` と入力するだけで公開完了です（独自ドメイン 年1,500円程度を繋ぐとSEO評価が安定します）。

### 手順②：正規ASPに登録し、アフィリエイトリンクを1箇所差し替える
1. 公開したサイトURLを使って、以下の無料ASPに登録・案件提携申請を出します。
   * **A8.net** / **バリューコマース** / **アクセストレード**（Square、STORES 決済、Airペイ 等）
   * **スマレジ パートナープログラム（Dairin等）** または取扱ASP
2. 提携が承認されたら、`data/providers.json` の中にある `"affiliate_url"`（4箇所）を発行されたあなたの広告URLに書き換え、`python3 pipeline/build_site.py` を実行（またはGitHub上で編集コミット）すると、**全ページのボタンが一括で収益化リンクに切り替わります**（※提携前は自動的に各社公式サイトへ安全にリンクされる設計になっています）。

### 手順③：クラウド自動運転（3役AI）をONにする
1. Google AI Studio で無料の `GEMINI_API_KEY` を取得します。
2. GitHubリポジトリの `Settings` ＞ `Secrets and variables` ＞ `Actions` に、`GEMINI_API_KEY` という名前で登録します。
3. これ以降、PCの電源を切っていても毎週火・木・土の朝5時にAIチームが自動で「公式料金チェック → 新規業種ページ執筆 → 裏取り監査 → 景表法チェック」を実行し、合格ページだけを1つの **Pull Request（承認待ち画面）** にまとめます。

---

## 4. 毎週日曜朝10分（スマホのみ）の運用ルーティン

* **月曜〜土曜**：**作業0分（完全ノータッチ）**
* **日曜の朝（10分）**：
  1. スマホでGitHubの `Pull requests` 画面を開く（3分）
  2. 料金改定アラートが出ていないか＆今週合格した3ページのタイトルを確認する（3分）
  3. ASPからの重要通知メール（キャンペーン終了や特別単価アップの案内）を確認する（2分）
  4. 緑色の **`Merge pull request`** ボタンを1回タップ → 30秒後に本番サイトへ自動反映されて今週の作業完了！（2分）

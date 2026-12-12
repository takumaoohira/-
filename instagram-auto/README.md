# Instagram 自動運用・収益化システム

個人の副業アカウントを、投稿の自動化で育てて収益化するための計画と仕組みです。

- **計画（ダッシュボード）**：`index.html` をブラウザで開く。ジャンル診断・ロードマップ・収益シミュレーター・キュー確認があります
- **仕組み**：`system/` の Python スクリプトを GitHub Actions が定期実行します

```
土曜夜  generate.py  Claude が翌週 7 本の原稿・キャプション・ハッシュタグを作る（過去の成果を参考にする）
        render.py    カルーセル → 1080×1350 の画像、リール → 文字の縦型動画（1080×1920）を作り、
                     NG 表現チェックに通ったものを自動承認（ready）
毎時    publish.py   予定時刻を過ぎた ready 投稿を公式 API で公開（1 回 1 本まで）
毎晩    insights.py  リーチ・保存・シェア・フォロワー数を data/insights.json に保存
毎月1日 トークン更新  アクセストークン（60 日有効）を自動で更新（GH_PAT を登録した場合）
```

**完全自動モード**（`config.json` の `auto_approve: true`、現在の設定）では、人の作業なしで生成から投稿まで回ります。
- NG 表現（「治る」「痩せる」など）が見つかった投稿は自動承認されず、下書きのまま `error` に理由が残ります。
- 予定時刻を 6 時間以上過ぎた投稿は、連投せずに次の空き枠へ自動で付け替えます。
- 投稿に失敗すると GitHub から失敗のお知らせメールが届きます。
- 内容を確認してから出したい週は `auto_approve` を `false` にして、`approve.py` で承認してください。

自動フォロー・自動いいね・自動コメントは規約違反のため実装していません。公式 API での「投稿」と「分析」だけを行います。

## ファイル

| パス | 内容 |
|---|---|
| `index.html` | 計画のダッシュボード（チェックや入力はブラウザに保存） |
| `system/config.example.json` | 設定の見本。`data/config.json` にコピーして使う |
| `system/generate.py` | 投稿案の生成（Claude API） |
| `system/render.py` | 原稿の画像化（Playwright） |
| `system/approve.py` | 一覧・確認・承認・スキップ・素材の紐付け |
| `system/publish.py` | 自動投稿（Instagram API） |
| `system/insights.py` | 成果の取得、アクセストークンの更新 |
| `system/templates/slide.html` | カルーセル画像のデザイン |
| `data/queue.json` | 投稿キュー（自動生成。手で直してもよい） |
| `data/insights.json` | 成果データ（自動生成） |
| `media/` | 投稿する画像・動画 |
| `../.github/workflows/instagram-auto.yml` | 定期実行の設定 |

## 初期設定

### 1. Instagram と API
1. Instagram アプリでアカウントを **プロアカウント（クリエイター）** に切り替える。
2. [Meta for Developers](https://developers.facebook.com/) でアプリを作成し、**Instagram API（Instagram ログイン）** を追加する。
   必要な権限：`instagram_business_basic`、`instagram_business_content_publish`（分析にも basic を使用）。
3. アプリの設定画面で自分のアカウントを接続し、**長期アクセストークン**（60 日有効）と **Instagram ユーザー ID** を取得する。
   API の画面や手順は変わることがあるので、Meta の公式ドキュメントで最新の手順を確認してください。

### 2. Claude API
[Claude Console](https://platform.claude.com/) で API キーを作成する（週 1 回の生成なので費用は少額です）。

### 3. 画像の公開場所
Instagram API は「インターネットから見える画像 URL」しか受け付けません。このリポジトリは公開なので、
GitHub Actions が `media/` を jsDelivr（GitHub の公開ファイルを配信する CDN）の URL で自動的に渡します（設定不要）。リポジトリを非公開にした場合は、
Cloudflare Pages などで `media/` を公開し、ワークフローの `MEDIA_BASE_URL` を書き換えてください。
リールの動画も同じ公開 URL から Instagram が取り込みます。

### 4. 設定ファイル
```bash
cp system/config.example.json data/config.json
```
`account`（ジャンル・ターゲット・約束）、`pillars`（投稿の柱と比率）、`monetization`、`brand`（色と @アカウント名）を書き換えます。
ジャンルが決まっていなければ `index.html` の「ジャンル診断」で決めてください。慣れるまで `auto_approve` は `false` のままにします。

### 5. GitHub Actions
リポジトリの **Settings → Secrets and variables → Actions** で登録します。

| 種類 | 名前 | 値 |
|---|---|---|
| Secret | `ANTHROPIC_API_KEY` | Claude API キー |
| Secret | `IG_USER_ID` | Instagram ユーザー ID |
| Secret | `IG_ACCESS_TOKEN` | 長期アクセストークン |
| Secret（任意） | `GH_PAT` | トークン自動更新用。Fine-grained トークンでこのリポジトリの「Secrets：Read and write」だけを許可 |
| Variable | `IG_AUTOMATION` | `true`（これを入れるまで何も動きません） |

定期実行は **デフォルトブランチ（main）にあるワークフローだけ** が動きます。作業ブランチをマージしてから有効になります。

### 6. 試運転
Actions 画面の「instagram-auto」→「Run workflow」で `generate` を実行 → 手元で承認 → `publish` を実行。

## 手元での使い方

```bash
cd instagram-auto/system
pip install -r requirements.txt
python -m playwright install chromium

export ANTHROPIC_API_KEY=...        # 生成に必要
export IG_USER_ID=... IG_ACCESS_TOKEN=...   # 投稿・分析に必要

python generate.py --dry-run        # 生成結果を見るだけ
python generate.py                  # キューに追加
python render.py                    # 画像化 → ../media/
python approve.py --list            # 一覧
python approve.py --show <id>       # 中身を確認
python approve.py <id> <id>         # 承認
python approve.py --media <id> reel.mp4   # リールを実写動画に差し替え（media/ に置いてから）
python publish.py --dry-run         # 投稿内容の確認
python insights.py                  # 成果の取得と週次レポート
python insights.py --refresh-token  # トークン更新（月 1 回。表示された値で Secret を更新）
```

承認したらコミットして push すると、Actions が予定時刻に投稿します。

## 運用ルール
- PR・アフィリエイトを含む投稿（`is_pr: true`）には、キャプション冒頭に【PR】が自動で付きます（ステマ規制対応）。
- 料金・営業時間など事実に関わる部分は、承認前に必ず自分で確認する。
- 勤務先の副業規定を確認する。勤務先の内部情報は投稿しない。
- 1 回の実行で公開するのは 1 本まで（連投防止）。
- 投稿が `failed` になったら `error` を確認し、直してから `status` を `ready` に戻すと再投稿されます。

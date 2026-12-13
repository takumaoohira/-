# AGENTS.md

このリポジトリで作業する AI エージェント（ChatGPT Codex / Claude Code など）向けの共通ルールです。
Codex は `AGENTS.md`、Claude Code は `CLAUDE.md`（このファイルを参照）を読み込みます。

## オーナーについて
- RAKU SPA 1010 神田 で勤務。書類作成・販促物・社内申請などの業務サポートが主目的。
- 回答・コメント・コミットメッセージは **日本語** で書く。

## ディレクトリ構成
| フォルダ | 内容 |
|---|---|
| `rakuspa-menu/` | RAKU SPA 1010 神田 ドリンク＆スナックセットメニュー（A4、HTML / PDF / PNG） |
| `rakuspa-campaign/` | RAKU SPA 1010 神田 キャンペーン告知ページ |
| `odawarajo-cc/` | 小田原城カントリー倶楽部 攻略ガイド・3D シミュレーター・コース管理 xlsx |
| `tokyo-skytree/` | 東京スカイツリー関連ページ（`data/`, `docs/`, `tools/` あり） |
| `mont-saint-michel/` | モン・サン・ミシェル ゲーム |
| `rakuspa-dryer-pop/` | RAKU SPA 1010 神田 ドライヤー（KINUJO KH301）使い方案内POP（A4、HTML / PDF / PNG、日英中3か国語。`img/` に公式商品画像・背景、陰影合成は `dryer-kh301-lit.png`） |
| `green-horizon-app/` | ゴルフゲームの公開版（Webアプリ・コース販売）。Cloudflare Pages + D1 + Stripe。`build.py` で `odawarajo-cc/fpv-sim.html` から生成 |

## 作業ルール
- 各成果物は **単一の `index.html`（または独立した `.html`）で完結** させる。ビルド工程はなし。
- 外部ライブラリは CDN（cdnjs / jsDelivr / unpkg）からバージョン固定で読み込む。
- 販促物は A4 印刷とスマホ表示の両方で崩れないこと。
- 店舗名の表記は「RAKU SPA 1010 神田」で統一。価格・営業時間など事実情報は推測で書かず、不明なら確認を求める。
- 既存フォルダのファイルを大きく変える前に、内容を確認してから編集する。
- コミットは機能単位で小さく。`main` ではなく作業ブランチで行う。

## 確認方法
- HTML はブラウザで開いて表示確認（Playwright でスクリーンショット可）。
- PDF/PNG を更新した場合は元の HTML と内容が一致しているか確認する。

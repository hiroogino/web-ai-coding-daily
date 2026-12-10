# Web開発＆AIコーディング デイリーレポート

X（旧Twitter）の英語・日本語の投稿から、**Web開発の最新トレンド**と**AIコーディングツールの実用情報**を毎朝まとめる、新聞風の静的サイトです。
公開URL（予定）: <https://hiroogino.github.io/web-ai-coding-daily/>

- ビルド工程のない静的サイト（HTML + CSS + JS）。外部のフォント・解析・トラッキングは使いません。
- 号のデータは `data/YYYY-MM-DD.json`。`node scripts/build.mjs` が検証して `data/index.json`（号一覧）と `posts/YYYY-MM-DD.md` を作ります。
- 毎日の更新手順・JSON の書き方は [PUBLISHING.md](PUBLISHING.md)、スキーマは [data/schema.json](data/schema.json)。
- 姉妹サイト: [CSS・HTML Tips 日報](https://hiroogino.github.io/css-tips-news/)

## 構成

```
index.html              ページ本体（JS が data/*.json を読んで描画）
css/style.css           スタイル（@layer: reset, tokens, base, layout, components, utilities）
js/app.js               描画（?date=YYYY-MM-DD で号を切り替え。省略で最新号）
data/YYYY-MM-DD.json    各号（毎日追加）
data/index.json         号一覧（build.mjs が生成）
data/schema.json        スキーマの説明
posts/YYYY-MM-DD.md     各号の Markdown（build.mjs が生成）
scripts/build.mjs       検証と index.json / posts の生成（依存なし・Node 18+）
.github/workflows/rebuild-index.yml   main への push で build.mjs を実行し、差分があればコミット
examples/sample-issue.json            表示確認用のサンプル号（公開されない）
favicon.ico / favicon.svg / icon-192.png / icon-512.png / apple-touch-icon.png / site.webmanifest
.nojekyll
```

## ローカルで確認する

```sh
node scripts/build.mjs
python3 -m http.server 8000   # → http://localhost:8000/
```

## デザイン

生成り色の紙（`#f7f4ec`）、明朝体の太い題字と二重罫、朱色（`#d9381e`）の差し色、濃紺（`#141b2d`）のフッター。
文字色は紙色に対して WCAG AA（4.5:1）以上。フォントは端末のものだけを使います（外部読み込みなし）。

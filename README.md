# Web開発＆AIコーディング デイリーレポート

X（旧Twitter）の英語・日本語の投稿から、**Web開発の最新トレンド**と**AIコーディングツールの実用情報**を毎朝まとめる、新聞風の静的サイトです。
公開URL（予定）: <https://hiroogino.github.io/web-ai-coding-daily/>

- ビルド工程のない静的サイト（HTML + CSS + JS）。書体は姉妹サイトと同じ Noto Sans JP と Noto Sans Mono。解析・トラッキングは使いません。
- 号のデータは `data/YYYY-MM-DD.json`。`node scripts/build.mjs` が検証して `data/index.json`（号一覧）と `posts/YYYY-MM-DD.md` を作ります。
- 毎日の更新手順・JSON の書き方は [PUBLISHING.md](PUBLISHING.md)、スキーマは [data/schema.json](data/schema.json)。
- 姉妹サイト: [CSS・HTML Tips 日報](https://hiroogino.github.io/css-tips-news/)

## 構成

```
index.html              最新号（JS が data/index.json と、その号の data/YYYY-MM-DD.json だけを読む）
archive.html            バックナンバー（月ごと・30件ずつ。data/index.json だけを読む）
css/tokens.css          色・余白・文字サイズなどのカスタムプロパティ（:root ひとつ）
css/style.css           スタイル（トークンだけを参照。@layer: reset, base, layout, components, utilities）
js/app.js               最新号の描画（?date=YYYY-MM-DD。省略で最新号。直近7号をページ内に表示）
js/archive.js           バックナンバーの描画（?page=N）
js/list.js              ページ分割・月まとめ（ブラウザと確認用スクリプトで共用）
data/YYYY-MM-DD.json    各号（毎日追加）
data/index.json         号一覧（date / title / top / count だけ。build.mjs が生成）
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

姉妹サイト [CSS・HTML Tips 日報](https://hiroogino.github.io/css-tips-news/) と同じ紙面です。白地、黒に近い見出し（`#111111`）、本文グレー、差し色の黄（`#f5b400`）、フッターはスレートブルー（`#3b4a5c`）。題字の下に短い黄線、記事は段組み、バックナンバーは表の行です。

色・余白・文字サイズ・書体・角丸・影・動きは `css/tokens.css` の `:root` にまとめてあり、`css/style.css` はそれを参照するだけです。テーマカラーは `#e99e21`。文字色は下地に対して WCAG AA（4.5:1）以上です。

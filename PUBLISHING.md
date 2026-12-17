# 毎日の公開手順（クラウドエージェント／デイリールーティン向け）

対象リポジトリ: `hiroogino/web-ai-coding-daily`（公開）／公開URL: <https://hiroogino.github.io/web-ai-coding-daily/>
配信: GitHub Pages「Deploy from a branch」・`main`・`/ (root)`。ビルド工程はなく、`main` のファイルがそのまま配信される。

## 毎日コミットするもの（これだけ）

| ファイル | 内容 | 作り方 |
| --- | --- | --- |
| `data/YYYY-MM-DD.json` | その日の号（発行日・JST） | エージェントが作る。下の「JSON の書き方」 |
| `data/index.json` | 号一覧（バックナンバー・最新号の指定） | `node scripts/build.mjs` が自動生成 |
| `posts/YYYY-MM-DD.md` | 同じ内容の Markdown | `node scripts/build.mjs` が自動生成 |

上の3つ以外（HTML・CSS・JS・アイコン・`.github/`）は触らない。

## 手順

1. `main` を最新にする（`git pull`）。
2. `data/YYYY-MM-DD.json` を UTF-8（BOMなし）・改行 LF で書く。`YYYY-MM-DD` は発行日（JST）。同じ日にやり直すときは同じファイルを上書きする。
3. `node scripts/build.mjs` を実行する（Node 18 以上。依存パッケージなし）。
   - `OK: N 号 / data/index.json と posts/*.md を更新しました` と出れば成功。
   - `検証エラー:` と出たら、メッセージの箇所を直して再実行する。エラーのままコミットしない（`index.json` が更新されず、サイトに載らない）。
   - `警告:` は公開を止めないが、内容を確認する。
4. 3つのファイルだけをコミットし、**`main` に直接 push する**（PRは作らない）。
   ```sh
   git add data/YYYY-MM-DD.json data/index.json posts
   git commit -m "Add YYYY-MM-DD issue"
   git push origin main
   ```
5. 1〜2分後に確認する: `https://hiroogino.github.io/web-ai-coding-daily/data/index.json` の先頭の号が今日の日付になっている。反映されないときは数分待って再確認し、それでもだめなら push 済みコミットの SHA と共に報告する。
6. 良い投稿がなく号を作れない日は、何もコミットしない（空の号を作らない）。

push の後に GitHub Actions（`Rebuild index and posts`）が `build.mjs` をもう一度走らせる。手順3まで済ませていれば差分が出ないので、追加コミットは作られない。差分が出たときだけ `github-actions[bot]` が `data/index.json` と `posts/` をコミットする（その push は新しいワークフロー実行を起動しないのでループしない）。**このため、次の作業の前には必ず `git pull` する。**

## JSON の書き方

```json
{
  "date": "2026-12-10",
  "title": "【2026/12/10 Web開発＆AIコーディング デイリーレポート】",
  "period": "対象期間：12/8 21:00〜12/10 10:30 JST ごろ",
  "top3": [
    {
      "headline": "見出し",
      "reason": "選定理由（任意・top3 のみ）",
      "summary": "1〜2行の要約",
      "tips": "実用Tips（手順が複数なら文字列の配列）",
      "author": "@nextjs",
      "url": "https://x.com/nextjs/status/2130703888374452568",
      "lang": "en",
      "related": [{ "author": "@rauchg", "url": "https://x.com/rauchg/status/2130711311772483687" }]
    }
  ],
  "sections": [
    { "name": "Web開発トレンド", "items": [ { "headline": "…", "summary": "…", "tips": "…", "author": "@…", "url": "https://x.com/…/status/…", "lang": "en" } ] },
    { "name": "AIコーディングツール", "items": [ "…同じ形…" ] },
    { "name": "国内の実践Tips", "items": [ "…（該当があるときだけ）…" ] }
  ],
  "notes": ["除外: …", "薄かった領域: …"]
}
```

| キー | 必須 | 説明 |
| --- | --- | --- |
| `date` | ○ | `YYYY-MM-DD`。ファイル名と一致 |
| `title` | ○ | `【YYYY/MM/DD Web開発＆AIコーディング デイリーレポート】` に完全一致（`date` から決まる） |
| `top3` | ○ | 1〜3件（通常3件）。順番が順位。`sections` の記事を再掲してよい。画面では本文を重ねて出さず、冒頭は各記事への見出しリンクだけになる |
| `sections[].name` / `.items` | ○ | 1件以上のセクション。名前は通常「Web開発トレンド」「AIコーディングツール」、該当があれば「国内の実践Tips」 |
| `headline` `summary` `tips` | ○ | 見出し／1〜2行の要約／実用Tips |
| `author` `url` | ○ | `@ユーザー名` と**完全な**X投稿URL `https://x.com/<ユーザー名>/status/<数字>`（クエリ `?s=20` や末尾 `/` は不可）。ユーザー名は両者で一致させる |
| `lang` | ○ | 引用元投稿の言語 `"en"` か `"ja"`（「英語」などの日本語は不可） |
| `related` | 任意 | 関連投稿 `[{author, url}]`。形式は `author`/`url` と同じ |
| `code` | 任意 | `{ "lang": "ts", "content": "…" }` 短いコード例 |
| `links` | 任意 | 公式ブログなど補足リンク `[{label, url}]`（X投稿の代わりにはならない） |
| `reason` | 任意 | 選定理由。JSON には残せるが、画面と `posts/*.md` には出さない |
| `period` / `notes` / `intro` | 任意 | 対象期間／収集メモ（文字列の配列）／リード文。`notes` は画面と `posts/*.md` に出さない。`period` は画面で「対象：12月16日7:30〜17日7:30（日本時間）」に整形する |
| `issue` | 任意 | 通常は**書かない**（古い順の連番が自動で付く） |
| `sample` | — | サンプル号のみ。実号には書かない |

テキスト内では `` `code` `` と `[ラベル](https://…)` だけが使える。HTML は書いても無効（エスケープされる）。

## 内容のルール

- 引用元は必ず `@ユーザー名` と完全なX投稿URL。英語の一次情報（公式・メンテナ・著名エンジニア）を優先する。
- 投稿内容を捏造しない。要約は投稿本文に基づく。二次情報・自己申告のベンチマーク・未確認の点は `tips` か `summary` にその旨を書く。
- 情報商材、過度な宣伝、センセーショナルなAI驚き系の投稿は載せない。
- Xへの投稿・いいね・DM は行わない（読むだけ）。

## 初回だけ（リポジトリを作るとき）

1. ユーザーが GitHub で**空の公開リポジトリ** `web-ai-coding-daily` を作る（README などの初期ファイルは付けない。付けた場合は、初回コミットでこのリポジトリのファイルが README を置き換えるようにする）。
2. このフォルダの中身（`.git` を除く）をリポジトリ直下に置いて `main` に直接 push する。`.nojekyll` と `.github/workflows/rebuild-index.yml` を忘れない。
3. **ユーザーが自分のブラウザで** Settings → Pages → Source「Deploy from a branch」、Branch「main」、Folder「/ (root)」を Save する。クラウドエージェントのトークンは Administration 権限がなく、Pages の有効化は 403 になる（`css-tips-news` で実際に起きた）。
4. 有効化の1〜2分後に <https://hiroogino.github.io/web-ai-coding-daily/> が表示され、`data/index.json` が取得できることを確認する。

## 困ったとき

| 症状 | 原因と対処 |
| --- | --- |
| サイトに「読み込みに失敗しました」 | `data/index.json` が無い／壊れている。`node scripts/build.mjs` を実行して再コミット |
| 新しい号がサイトに出ない | `index.json` を更新せず JSON だけコミットした、または Pages の反映待ち。ビルドを実行し、1〜2分待つ |
| `build.mjs` が「title は…にしてください」 | `title` が日付と食い違っている（日付は `/` 区切り・ゼロ埋め） |
| push が拒否される（non-fast-forward） | Actions の `github-actions[bot]` が先にコミットした。`git pull --rebase` してから再 push |
| 404 | Pages が未設定。上の「初回だけ」3 |

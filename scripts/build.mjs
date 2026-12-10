#!/usr/bin/env node
/**
 * data/YYYY-MM-DD.json を検証し、次を生成する。
 *   - data/index.json     号一覧（日付の新しい順）。サイトの目次・バックナンバーはこれを読む。
 *   - posts/YYYY-MM-DD.md 各号の Markdown（data/ に対応する JSON が無い .md は削除）
 *
 * 使い方: node scripts/build.mjs        （依存パッケージなし。Node 18 以上）
 * 検証エラーがあれば何も書き込まずに終了コード 1 で終わる。
 */
import { readdir, readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const POSTS_DIR = path.join(ROOT, "posts");
const SITE_NAME = "Web開発＆AIコーディング デイリーレポート";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HANDLE_RE = /^@[A-Za-z0-9_]{1,15}$/;
const X_URL_RE = /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})$/;
const LANGS = ["en", "ja"];

const errors = [];
const warnings = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.trim() !== "";

function isValidDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function expectedTitle(date) {
  return `【${date.replaceAll("-", "/")} Web開発＆AIコーディング デイリーレポート】`;
}

/** 記事（top3 の1件、または sections[].items[] の1件）を検証する */
function validateItem(it, where, file, sample) {
  if (!isObj(it)) return err(file, `${where} はオブジェクトにしてください`);
  if (!isStr(it.headline)) err(file, `${where}.headline がありません`);
  if (!isStr(it.summary)) err(file, `${where}.summary がありません`);

  if (it.tips !== undefined) {
    const okStr = isStr(it.tips);
    const okArr = Array.isArray(it.tips) && it.tips.length > 0 && it.tips.every(isStr);
    if (!okStr && !okArr) err(file, `${where}.tips は空でない文字列、または文字列の配列にしてください`);
  } else if (!sample) {
    err(file, `${where}.tips（実用Tips）がありません`);
  }

  // 引用元（サンプル号だけは省略可。ただし書くなら形式は守る）
  const hasAuthor = it.author !== undefined;
  const hasUrl = it.url !== undefined;
  if (!sample || hasAuthor || hasUrl) {
    if (typeof it.author !== "string" || !HANDLE_RE.test(it.author)) err(file, `${where}.author は @ユーザー名 の形式にしてください: ${it.author}`);
    const m = typeof it.url === "string" ? X_URL_RE.exec(it.url) : null;
    if (!m) err(file, `${where}.url は https://x.com/<ユーザー名>/status/<数字> の完全な投稿URLにしてください（クエリ文字列・末尾スラッシュなし）: ${it.url}`);
    else if (typeof it.author === "string" && it.author.slice(1).toLowerCase() !== m[1].toLowerCase())
      err(file, `${where}.author (${it.author}) と url のユーザー名 (${m[1]}) が一致しません`);
  }

  if (!LANGS.includes(it.lang)) {
    if (!(sample && it.lang === undefined)) err(file, `${where}.lang は "en" か "ja" にしてください: ${it.lang}`);
  }

  if (it.reason !== undefined && typeof it.reason !== "string") err(file, `${where}.reason は文字列にしてください`);
  if (it.related !== undefined) {
    if (!Array.isArray(it.related)) err(file, `${where}.related は配列にしてください`);
    else
      it.related.forEach((r, ri) => {
        const rm = typeof r?.url === "string" ? X_URL_RE.exec(r.url) : null;
        if (typeof r?.author !== "string" || !HANDLE_RE.test(r.author)) err(file, `${where}.related[${ri}].author は @ユーザー名 の形式にしてください`);
        if (!rm) err(file, `${where}.related[${ri}].url は完全なX投稿URLにしてください: ${r?.url}`);
        else if (typeof r?.author === "string" && r.author.slice(1).toLowerCase() !== rm[1].toLowerCase()) err(file, `${where}.related[${ri}] の author と url のユーザー名が一致しません`);
      });
  }

  if (it.code !== undefined) {
    if (!isObj(it.code) || typeof it.code.content !== "string") err(file, `${where}.code.content がありません`);
    else if (it.code.lang !== undefined && typeof it.code.lang !== "string") err(file, `${where}.code.lang は文字列にしてください`);
  }
  if (it.links !== undefined) {
    if (!Array.isArray(it.links)) err(file, `${where}.links は配列にしてください`);
    else
      it.links.forEach((l, li) => {
        if (!isStr(l?.label) || !isStr(l?.url)) err(file, `${where}.links[${li}] には label と url が必要です`);
        else if (!/^https?:\/\//.test(l.url)) err(file, `${where}.links[${li}].url は http(s) の URL にしてください`);
      });
  }
}

function validate(issue, file) {
  if (!isObj(issue)) return err(file, "ルートはオブジェクトにしてください");
  if (!isValidDate(issue.date)) err(file, `date が YYYY-MM-DD 形式の正しい日付ではありません: ${issue.date}`);
  else {
    if (`${issue.date}.json` !== file) err(file, `date (${issue.date}) とファイル名が一致しません`);
    if (issue.title !== expectedTitle(issue.date)) err(file, `title は "${expectedTitle(issue.date)}" にしてください: ${issue.title}`);
  }
  if (issue.issue !== undefined && !(Number.isInteger(issue.issue) && issue.issue > 0)) err(file, "issue（号数）は正の整数にしてください");
  if (issue.intro !== undefined && typeof issue.intro !== "string") err(file, "intro は文字列にしてください");
  if (issue.period !== undefined && typeof issue.period !== "string") err(file, "period は文字列にしてください");
  if (issue.notes !== undefined && !(Array.isArray(issue.notes) && issue.notes.every(isStr))) err(file, "notes は文字列の配列にしてください");
  if (issue.sample !== undefined && typeof issue.sample !== "boolean") err(file, "sample は true/false にしてください");
  const sample = issue.sample === true;

  if (!Array.isArray(issue.top3) || issue.top3.length < 1 || issue.top3.length > 3) {
    err(file, "top3 は 1〜3 件の配列にしてください（通常は3件）");
  } else {
    if (issue.top3.length < 3) warn(file, `top3 が ${issue.top3.length} 件です（通常は3件）`);
    issue.top3.forEach((it, i) => validateItem(it, `top3[${i}]`, file, sample));
  }

  if (!Array.isArray(issue.sections) || issue.sections.length === 0) {
    err(file, "sections は1つ以上の配列にしてください");
  } else {
    issue.sections.forEach((sec, si) => {
      const where = `sections[${si}]`;
      if (!isObj(sec)) return err(file, `${where} はオブジェクトにしてください`);
      if (!isStr(sec.name)) err(file, `${where}.name がありません`);
      if (!Array.isArray(sec.items) || sec.items.length === 0) return err(file, `${where}.items は1つ以上の配列にしてください`);
      sec.items.forEach((it, ii) => validateItem(it, `${where}.items[${ii}]`, file, sample));
    });
  }

  // 同じ投稿が sections の中で重複していないか（top3 は sections の記事を再掲してよい）
  const seen = new Set();
  const reported = new Set();
  if (Array.isArray(issue.sections)) {
    for (const it of issue.sections.flatMap((s) => (Array.isArray(s?.items) ? s.items : []))) {
      if (typeof it?.url !== "string") continue;
      if (seen.has(it.url) && !reported.has(it.url)) {
        reported.add(it.url);
        warn(file, `同じ投稿URLが sections 内で複数の記事に使われています: ${it.url}`);
      }
      seen.add(it.url);
    }
  }
}

function tipsLines(tips) {
  if (!tips) return [];
  return Array.isArray(tips) ? tips : [tips];
}

function itemMarkdown(it, heading) {
  const lines = [`${heading} ${it.headline}`, "", it.summary, ""];
  const tips = tipsLines(it.tips);
  if (tips.length === 1) lines.push(`**実用Tips:** ${tips[0]}`, "");
  else if (tips.length > 1) lines.push("**実用Tips:**", "", ...tips.map((t) => `- ${t}`), "");
  if (it.code) lines.push("```" + (it.code.lang ?? ""), it.code.content.replace(/\n$/, ""), "```", "");
  if (it.reason) lines.splice(2, 0, `*選定理由: ${it.reason}*`, "");
  if (it.url) {
    const extra = (it.links ?? []).map((l) => `[${l.label}](${l.url})`);
    lines.push(`引用元: [${it.author}](${it.url})${it.lang ? `（${it.lang === "en" ? "英語" : "日本語"}）` : ""}${extra.length ? `　補足: ${extra.join("、")}` : ""}`, `<${it.url}>`, ...(it.related?.length ? [`関連: ${it.related.map((r) => `[${r.author}](${r.url})`).join("、")}`, ""] : []), "");
  } else {
    lines.push("引用元: （サンプルのため省略）", "");
  }
  return lines;
}

export function toMarkdown(issue, issueNo) {
  const lines = [`# ${issue.title}`, "", `第${issueNo}号（${issue.date}）${issue.sample ? " ※サンプル号です。実際の投稿ではありません" : ""}`, ""];
  if (issue.period) lines.push(`*${issue.period}*`, "");
  if (issue.intro) lines.push(issue.intro, "");
  lines.push("## 今日のトップ3", "");
  issue.top3.forEach((it, i) => lines.push(...itemMarkdown(it, `### ${i + 1}.`)));
  for (const sec of issue.sections) {
    lines.push(`## ${sec.name}`, "");
    for (const it of sec.items) lines.push(...itemMarkdown(it, "###"));
  }
  if (issue.notes?.length) lines.push("## 収集メモ", "", ...issue.notes.map((n) => `- ${n}`), "");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

async function main() {
  const files = (await readdir(DATA_DIR)).filter((f) => f.endsWith(".json") && DATE_RE.test(f.slice(0, -5))).sort();
  if (files.length === 0) {
    console.error("data/YYYY-MM-DD.json が見つかりません");
    process.exit(1);
  }
  const issues = [];
  for (const f of files) {
    let json;
    try {
      json = JSON.parse(await readFile(path.join(DATA_DIR, f), "utf8"));
    } catch (e) {
      err(f, `JSON として読めません: ${e.message}`);
      continue;
    }
    validate(json, f);
    issues.push({ file: f, json });
  }
  for (const w of warnings) console.warn("警告: " + w);
  if (errors.length) {
    console.error("検証エラー:\n" + errors.map((e) => "  - " + e).join("\n"));
    process.exit(1);
  }

  issues.sort((a, b) => a.json.date.localeCompare(b.json.date));
  // 号数: JSON に issue があればそれを、なければ古い順の連番
  const withNo = issues.map((x, i) => ({ ...x, issueNo: x.json.issue ?? i + 1 }));

  await mkdir(POSTS_DIR, { recursive: true });
  const wanted = new Set();
  for (const x of withNo) {
    const name = `${x.json.date}.md`;
    wanted.add(name);
    await writeFile(path.join(POSTS_DIR, name), toMarkdown(x.json, x.issueNo), "utf8");
  }
  // 元の JSON が無くなった号（例: サンプル号を実号に差し替えたとき）の Markdown を消す
  for (const f of await readdir(POSTS_DIR)) {
    if (f.endsWith(".md") && DATE_RE.test(f.slice(0, -3)) && !wanted.has(f)) await unlink(path.join(POSTS_DIR, f));
  }

  const index = {
    site_name: SITE_NAME,
    updated: withNo[withNo.length - 1].json.date,
    issues: withNo
      .map((x) => ({
        date: x.json.date,
        issue: x.issueNo,
        file: x.file,
        ...(x.json.sample ? { sample: true } : {}),
        item_count: x.json.sections.reduce((n, s) => n + s.items.length, 0),
        top3: x.json.top3.map((t) => t.headline),
        sections: x.json.sections.map((s) => s.name),
      }))
      .reverse(), // 新しい順
  };
  await writeFile(path.join(DATA_DIR, "index.json"), JSON.stringify(index, null, 2) + "\n", "utf8");
  console.log(`OK: ${withNo.length} 号 / data/index.json と posts/*.md を更新しました（最新: ${index.updated}）`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

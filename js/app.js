/**
 * Web開発＆AIコーディング デイリーレポート：クライアント側レンダリング
 *
 * - data/index.json（号一覧）を読み、URL の ?date=YYYY-MM-DD で指定された号を表示する。
 *   指定がなければ最新号。
 * - 毎朝 data/YYYY-MM-DD.json を足して `node scripts/build.mjs` を実行すれば index.json が
 *   更新され、サイトに反映される（HTML の再生成は不要）。
 * - 参照はすべて相対パス。解析は使わない。
 */

import { HOME_LIMIT, formatDateJa, formatDateShort, formatPeriodLabel, issueNumber } from "./list.js";

const SITE_NAME = "Web開発＆AIコーディング デイリーレポート";
const LANG_LABEL = { en: "英語", ja: "日本語" };
const CONTENTS_WIDE = "(min-width: 44rem)";

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * ハイフン付きの英数トークン（CVE-2025-29927、x-forwarded-for、--system-chrome など）。
 * 先頭のフラグ用ハイフンも一塊に含める。ASCII の `-` はそのまま残す。
 */
const HYPHEN_TOKEN = /(?:-{1,2})?[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+|-{1,2}[A-Za-z0-9]+(?![A-Za-z0-9-])/g;

/** エスケープ済みテキストのハイフン付き英数を、途中で割れない span で包む */
function protectHyphens(escaped) {
  return escaped.replace(HYPHEN_TOKEN, (token) => `<span class="token-nowrap">${token}</span>`);
}

/** `code` と [label](https://…) だけを HTML にする。それ以外はすべてエスケープ */
function inline(text) {
  const s = String(text);
  const re = /`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let out = "";
  let last = 0;
  for (const m of s.matchAll(re)) {
    out += protectHyphens(esc(s.slice(last, m.index)));
    if (m[1] !== undefined) {
      out += `<code>${protectHyphens(esc(m[1]))}</code>`;
    } else {
      out += `<a href="${esc(m[3])}" rel="noopener noreferrer" target="_blank">${protectHyphens(esc(m[2]))}<span class="visually-hidden">（新しいタブで開く）</span></a>`;
    }
    last = m.index + m[0].length;
  }
  return out + protectHyphens(esc(s.slice(last)));
}

const pad2 = (n) => String(n).padStart(2, "0");
const issueHref = (date) => `./?date=${encodeURIComponent(date)}`;

async function fetchJson(path) {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${path} を読み込めませんでした（HTTP ${res.status}）`);
  return res.json();
}

function showStatus(message, isError = false) {
  const el = $("status");
  el.hidden = false;
  el.textContent = message;
  el.classList.toggle("status--error", isError);
}

/* ---------- 描画 ---------- */

function tipsHtml(tips) {
  if (!tips) return "";
  const list = Array.isArray(tips) ? tips : [tips];
  if (list.length === 1) {
    return `<p class="tip__tips"><span class="tip__tips-label">実用Tips</span>${inline(list[0])}</p>`;
  }
  return `<div class="tip__tips"><p class="tip__tips-label">実用Tips</p><ul class="tip__tips-list">${list
    .map((t) => `<li>${inline(t)}</li>`)
    .join("")}</ul></div>`;
}

function sourceHtml(item) {
  if (!item.url) return `<p class="tip__links tip__links--none">引用元：サンプルのため省略</p>`;
  const extra = (item.links ?? [])
    .map(
      (l) =>
        `<a class="tip__source" href="${esc(l.url)}" rel="noopener noreferrer" target="_blank">${esc(l.label)}<span aria-hidden="true"> ↗</span><span class="visually-hidden">（新しいタブで開く）</span></a>`
    )
    .join("");
  const shown = item.url.replace(/^https:\/\//, "");
  const related = item.related?.length
    ? `<span class="tip__related"><span class="tip__related-label">関連</span>${item.related
        .map(
          (r) =>
            `<a class="tip__source" href="${esc(r.url)}" rel="noopener noreferrer" target="_blank">${esc(r.author)}<span class="visually-hidden">の投稿（新しいタブで開く）</span></a>`
        )
        .join("")}</span>`
    : "";
  return `<p class="tip__links">
      <a class="tip__source" href="${esc(item.url)}" rel="noopener noreferrer" target="_blank">${esc(item.author)}<span class="visually-hidden">の投稿（${LANG_LABEL[item.lang] ? `${LANG_LABEL[item.lang]}・` : ""}新しいタブで開く）</span></a>
      <span class="tip__url" translate="no">${esc(shown)}</span>
      ${related}
      ${extra}
    </p>`;
}

function langBadge(item) {
  return item.lang && LANG_LABEL[item.lang] ? `<span class="badge">${esc(LANG_LABEL[item.lang])}</span>` : "";
}

/**
 * 本文は各セクションに1回だけ。トップ3は URL（無ければ見出し）で同じ記事へ紐づける。
 * 通し番号はセクション側の件数。トップ3の再掲では番号を増やさない。
 */
function indexIssue(issue) {
  const entries = [];
  const byUrl = new Map();
  const byHeadline = new Map();
  issue.sections.forEach((sec, si) => {
    sec.items.forEach((it, ii) => {
      const entry = {
        it,
        id: `item-${si + 1}-${ii + 1}`,
        si,
        no: pad2(entries.length + 1),
        featured: false,
      };
      entries.push(entry);
      if (it.url && !byUrl.has(it.url)) byUrl.set(it.url, entry);
      if (it.headline && !byHeadline.has(it.headline)) byHeadline.set(it.headline, entry);
    });
  });
  const featured = (issue.top3 ?? []).map((it, i) => {
    const match = (it.url && byUrl.get(it.url)) || byHeadline.get(it.headline) || null;
    if (match) match.featured = true;
    return { it, rank: i + 1, match };
  });
  return { entries, featured };
}

function renderItem(entry) {
  const { it: item, id, no, featured } = entry;
  const code = item.code
    ? `<figure class="code">
         <figcaption class="code__lang">${esc(item.code.lang ?? "code")}</figcaption>
         <pre class="code__pre" tabindex="0"><code>${esc(item.code.content.replace(/\n$/, ""))}</code></pre>
       </figure>`
    : "";
  const badges = [featured ? `<span class="badge badge--featured">注目</span>` : "", langBadge(item)].join("");
  const kickerNo = no ? `<span class="tip__no">${esc(no)}</span>` : "";
  return `<article class="tip" id="${id}" aria-labelledby="${id}-title">
      <h3 class="tip__title" id="${id}-title"><span class="tip__kicker">${kickerNo}${badges}</span><span class="tip__title-text">${inline(item.headline)}</span></h3>
      <p class="tip__summary">${inline(item.summary)}</p>
      ${tipsHtml(item.tips)}
      ${code}
      ${sourceHtml(item)}
    </article>`;
}

function spotlightHeading(count) {
  return `今日の注目${count}本`;
}

function renderSpotlight(featured) {
  if (!featured.length) return "";
  const heading = spotlightHeading(featured.length);
  const links = featured
    .map(({ it, rank, match }) => {
      const href = match ? `#${match.id}` : `#spotlight-${rank}`;
      return `<li><a href="${href}"><span class="spotlight__rank">${rank}</span><span class="spotlight__headline">${inline(it.headline)}</span></a></li>`;
    })
    .join("");
  const unmatched = featured
    .filter((f) => !f.match)
    .map((f) => renderItem({ it: f.it, id: `spotlight-${f.rank}`, no: "", featured: true }))
    .join("\n");
  return `<section class="category spotlight" aria-labelledby="spotlight-title">
      <h2 class="category__title" id="spotlight-title">${esc(heading)}</h2>
      <ol class="spotlight__list">${links}</ol>
      ${unmatched}
    </section>`;
}

function renderBody(issue, entries) {
  const sections = issue.sections
    .map((sec, si) => {
      const items = entries.filter((e) => e.si === si);
      return `<section class="category" aria-labelledby="sec-${si}">
        <h2 class="category__title" id="sec-${si}">${esc(sec.name)}</h2>
        ${items.map(renderItem).join("\n")}
      </section>`;
    })
    .join("\n");
  return `<div class="issue-body">
      ${sections}
    </div>`;
}

function renderContents(issue, entries) {
  const wide = window.matchMedia(CONTENTS_WIDE).matches;
  const cats = issue.sections.map((s, si) => ({ id: `sec-${si}`, name: s.name }));
  const catList = cats
    .map((c) => `<li><a href="#${c.id}">${esc(c.name)}</a></li>`)
    .join("");
  const groups = issue.sections
    .map((sec, si) => {
      const items = entries.filter((e) => e.si === si);
      return `<div class="contents__group"><a class="contents__name" href="#sec-${si}">${esc(sec.name)}</a>
        <ol class="contents__list">${items
          .map(
            (e) =>
              `<li><a href="#${e.id}"><span class="contents__no">${esc(e.no)}</span><span class="contents__text">${inline(e.it.headline)}</span></a></li>`
          )
          .join("")}</ol></div>`;
    })
    .join("");
  return `<nav class="contents${wide ? " contents--wide" : ""}" aria-labelledby="contents-title">
      <h2 class="contents__title" id="contents-title">本日の目次</h2>
      <ol class="contents__cats">${catList}</ol>
      <details class="contents__fold"${wide ? " open" : ""}>
        <summary>記事ごとの見出し</summary>
        <div class="contents__groups">${groups}</div>
      </details>
    </nav>`;
}

function bindContentsLayout() {
  const nav = document.querySelector("#issue .contents");
  const fold = nav?.querySelector(".contents__fold");
  if (!nav || !fold || nav.dataset.bound === "1") return;
  nav.dataset.bound = "1";
  const mq = window.matchMedia(CONTENTS_WIDE);
  const apply = () => {
    const wide = mq.matches;
    nav.classList.toggle("contents--wide", wide);
    fold.open = wide;
  };
  mq.addEventListener("change", apply);
}

function renderPager(issues, prev, next) {
  const label = (i) => `${formatDateShort(i.date)}　第${issueNumber(issues, i.date)}号`;
  const prevHtml = prev
    ? `<a class="pager__link pager__link--prev" href="${issueHref(prev.date)}" rel="prev"><span class="pager__dir">◀ 前号</span><span class="pager__date">${label(prev)}</span></a>`
    : `<span class="pager__link pager__link--prev pager__link--disabled" aria-disabled="true"><span class="pager__dir">◀ 前号</span><span class="pager__date">（創刊号です）</span></span>`;
  const nextHtml = next
    ? `<a class="pager__link pager__link--next" href="${issueHref(next.date)}" rel="next"><span class="pager__dir">次号 ▶</span><span class="pager__date">${label(next)}</span></a>`
    : `<span class="pager__link pager__link--next pager__link--disabled" aria-disabled="true"><span class="pager__dir">次号 ▶</span><span class="pager__date">（最新号です）</span></span>`;
  return `<nav class="pager" aria-label="前後の号への移動">
      ${prevHtml}
      <a class="pager__archive" href="#archive">バックナンバー <span aria-hidden="true">↓</span></a>
      ${nextHtml}
    </nav>`;
}

function renderArchive(issues, currentDate) {
  $("archive-list").innerHTML = issues
    .slice(0, HOME_LIMIT)
    .map((iss) => {
      const current = iss.date === currentDate;
      const headline = iss.top || iss.title || iss.date;
      return `<li class="archive__item${current ? " archive__item--current" : ""}">
          <a href="${issueHref(iss.date)}"${current ? ' aria-current="page"' : ""}>
            <time class="archive__date" datetime="${esc(iss.date)}">${formatDateShort(iss.date)}</time>
            <span class="archive__lead"><span class="archive__headline">${protectHyphens(esc(headline))}</span></span>
            <span class="archive__count">${esc(iss.count ?? 0)}件</span>
          </a>
        </li>`;
    })
    .join("");
  $("archive").hidden = false;
}

function renderIssue(issue, meta, issues) {
  const idx = issues.findIndex((i) => i.date === meta.date);
  const next = idx > 0 ? issues[idx - 1] : null;
  const prev = idx < issues.length - 1 ? issues[idx + 1] : null;
  const count = issue.sections.reduce((n, s) => n + s.items.length, 0);
  const { entries, featured } = indexIssue(issue);
  const no = issueNumber(issues, issue.date, issue.issue);
  const periodLabel = formatPeriodLabel(issue.period, issue.date);

  $("issue-date").innerHTML = `<time datetime="${esc(issue.date)}">${formatDateJa(issue.date)}</time>`;
  $("issue-no").textContent = `第${no}号`;
  $("issue-count").textContent = `${count}件（うちトップ${featured.length}）`;
  document.title = `${SITE_NAME} ${formatDateShort(issue.date)} 第${no}号`;

  $("issue").innerHTML = `
    ${issue.sample ? `<p class="sample-banner" role="note"><strong>サンプル</strong>この号は表示確認用の見本です。実際のX投稿ではありません。</p>` : ""}
    ${periodLabel ? `<p class="issue-meta">${esc(periodLabel)}</p>` : ""}
    ${issue.intro ? `<p class="lead">${inline(issue.intro)}</p>` : ""}
    ${renderSpotlight(featured)}
    ${renderContents(issue, entries)}
    ${renderBody(issue, entries)}
    ${renderPager(issues, prev, next)}
  `;
  bindContentsLayout();
  renderArchive(issues, meta.date);
}

/* ---------- 起動 ---------- */

async function main() {
  try {
    const index = await fetchJson("data/index.json");
    const issues = index.issues ?? [];
    if (issues.length === 0) return showStatus("まだ号がありません。");

    const requested = new URLSearchParams(location.search).get("date");
    let meta = issues[0];
    if (requested) {
      const found = issues.find((i) => i.date === requested);
      if (found) meta = found;
      else showStatus(`${requested} の号は見つからなかったため、最新号（${issues[0].date}）を表示しています。`, true);
    }
    const issue = await fetchJson(`data/${meta.date}.json`);
    renderIssue(issue, meta, issues);
  } catch (e) {
    console.error(e);
    showStatus(`読み込みに失敗しました：${e.message}`, true);
  }
}

main();

/**
 * Web開発＆AIコーディング デイリーレポート：クライアント側レンダリング
 *
 * - data/index.json（号一覧）を読み、URL の ?date=YYYY-MM-DD で指定された号を表示する。
 *   指定がなければ最新号。
 * - 毎朝 data/YYYY-MM-DD.json を足して `node scripts/build.mjs` を実行すれば index.json が
 *   更新され、サイトに反映される（HTML の再生成は不要）。
 * - 参照はすべて相対パス。解析は使わない。
 */

const SITE_NAME = "Web開発＆AIコーディング デイリーレポート";
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const LANG_LABEL = { en: "EN", ja: "JA" };
const LANG_NAME = { en: "英語の投稿", ja: "日本語の投稿" };

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** `code` と [label](https://…) だけを HTML にする。それ以外はすべてエスケープ */
function inline(text) {
  const s = String(text);
  const re = /`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let out = "";
  let last = 0;
  for (const m of s.matchAll(re)) {
    out += esc(s.slice(last, m.index));
    out +=
      m[1] !== undefined
        ? `<code>${esc(m[1])}</code>`
        : `<a href="${esc(m[3])}" rel="noopener noreferrer" target="_blank">${esc(m[2])}<span class="visually-hidden">（新しいタブで開く）</span></a>`;
    last = m.index + m[0].length;
  }
  return out + esc(s.slice(last));
}

const weekday = (dateStr) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};
function formatDateJa(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${y}年${m}月${d}日（${weekday(dateStr)}曜日）`;
}
function formatDateShort(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${y}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")}（${weekday(dateStr)}）`;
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
      <a class="tip__source" href="${esc(item.url)}" rel="noopener noreferrer" target="_blank">${esc(item.author)}<span class="visually-hidden">の投稿（${LANG_NAME[item.lang] ?? "X"}・新しいタブで開く）</span></a>
      <span class="tip__url" translate="no">${esc(shown)}</span>
      ${related}
      ${extra}
    </p>`;
}

function langBadge(item) {
  return item.lang && LANG_LABEL[item.lang]
    ? `<span class="badge" lang="en"><span aria-hidden="true">${LANG_LABEL[item.lang]}</span><span class="visually-hidden">${LANG_NAME[item.lang]}</span></span>`
    : "";
}

/** トップ3 → 各セクションの順に通し番号を振る。本文の構成（トップ3とセクション）はそのまま */
function enumerate(issue) {
  const entries = [];
  issue.top3.forEach((it, i) => {
    entries.push({ it, id: `top-${i + 1}`, group: "top", rank: 0 });
  });
  const topUrls = new Map(issue.top3.filter((t) => t.url).map((t, i) => [t.url, i + 1]));
  issue.sections.forEach((sec, si) => {
    sec.items.forEach((it, ii) => {
      entries.push({
        it,
        id: `item-${si + 1}-${ii + 1}`,
        group: si,
        rank: (it.url && topUrls.get(it.url)) || 0,
      });
    });
  });
  entries.forEach((e, i) => {
    e.no = pad2(i + 1);
  });
  return entries;
}

function renderItem(entry) {
  const { it: item, id, no, rank } = entry;
  const code = item.code
    ? `<figure class="code">
         <figcaption class="code__lang">${esc(item.code.lang ?? "code")}</figcaption>
         <pre class="code__pre" tabindex="0"><code>${esc(item.code.content.replace(/\n$/, ""))}</code></pre>
       </figure>`
    : "";
  const badges = [
    rank ? `<span class="badge badge--top"><span class="visually-hidden">トップ3の</span>TOP${rank}</span>` : "",
    langBadge(item),
  ].join("");
  return `<article class="tip" id="${id}" aria-labelledby="${id}-title">
      <h3 class="tip__title" id="${id}-title"><span class="tip__kicker"><span class="tip__no"><span class="tip__no-prefix" aria-hidden="true">T/</span>${esc(no)}</span>${badges}</span><span class="tip__title-text">${inline(item.headline)}</span></h3>
      ${item.reason ? `<p class="tip__reason"><span class="tip__reason-label label">選定理由</span>${inline(item.reason)}</p>` : ""}
      <p class="tip__summary">${inline(item.summary)}</p>
      ${tipsHtml(item.tips)}
      ${code}
      ${sourceHtml(item)}
    </article>`;
}

function renderColumns(issue, entries) {
  const top = entries.filter((e) => e.group === "top");
  const sections = issue.sections.map((sec, si) => ({
    sec,
    si,
    items: entries.filter((e) => e.group === si),
  }));
  return `<div class="columns">
      <section class="category" aria-labelledby="top3-title">
        <h2 class="category__title" id="top3-title"><span class="label category__label" aria-hidden="true">Top</span><span class="category__name">今日のトップ3</span></h2>
        ${top.map(renderItem).join("\n")}
      </section>
      ${sections
        .map(
          ({ sec, si, items }) => `<section class="category" aria-labelledby="sec-${si}">
        <h2 class="category__title" id="sec-${si}"><span class="label category__label" aria-hidden="true">${esc(pad2(si + 1))}</span><span class="category__name">${esc(sec.name).replaceAll("・", "・<wbr />")}</span></h2>
        ${items.map(renderItem).join("\n")}
      </section>`
        )
        .join("\n")}
    </div>`;
}

function renderContents(issue, entries) {
  const groups = [
    { id: "top3-title", name: "今日のトップ3", items: entries.filter((e) => e.group === "top") },
    ...issue.sections.map((s, si) => ({
      id: `sec-${si}`,
      name: s.name,
      items: entries.filter((e) => e.group === si),
    })),
  ];
  return `<nav class="contents" aria-labelledby="contents-title">
      <p class="label section-label" aria-hidden="true">Contents</p>
      <h2 class="contents__title" id="contents-title">本日の目次</h2>
      <div class="contents__groups">
        ${groups
          .map(
            (g) => `<div class="contents__group"><a class="contents__name" href="#${g.id}">${esc(g.name)}</a>
              <ol class="contents__list">${g.items
                .map(
                  (e) =>
                    `<li><a href="#${e.id}"><span class="contents__no">${esc(e.no)}</span><span class="contents__text">${inline(e.it.headline)}</span></a></li>`
                )
                .join("")}</ol></div>`
          )
          .join("")}
      </div>
    </nav>`;
}

function renderPager(prev, next) {
  const label = (i) => `${formatDateShort(i.date)}　第${i.issue}号`;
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
    .map((iss) => {
      const current = iss.date === currentDate;
      const cats = (iss.sections ?? [])
        .map((c) => `<span class="archive__cat">${esc(c)}</span>`)
        .join('<span class="archive__sep" aria-hidden="true">／</span>');
      return `<li class="archive__item${current ? " archive__item--current" : ""}">
          <a href="${issueHref(iss.date)}"${current ? ' aria-current="page"' : ""}>
            <span class="archive__no"><span class="archive__no-prefix" aria-hidden="true">No.</span>${esc(pad2(iss.issue))}<span class="visually-hidden">（第${iss.issue}号）</span></span>
            <time class="archive__date" datetime="${esc(iss.date)}">${formatDateShort(iss.date)}</time>
            <span class="archive__count">${iss.item_count}件${iss.sample ? '<span class="archive__sample">サンプル</span>' : ""}</span>
            ${cats ? `<span class="archive__cats">${cats}</span>` : ""}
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
  const entries = enumerate(issue);

  $("issue-date").innerHTML = `<time datetime="${esc(issue.date)}">${formatDateJa(issue.date)}</time>`;
  $("issue-no").textContent = `第${meta.issue}号`;
  $("issue-count").textContent = `トップ3＋${count}本`;
  document.title = `${SITE_NAME} ${formatDateShort(issue.date)} 第${meta.issue}号`;

  const notes = issue.notes?.length
    ? `<section class="notes category" aria-labelledby="notes-title">
        <h2 class="category__title" id="notes-title"><span class="label category__label" aria-hidden="true">Note</span><span class="category__name">収集メモ</span></h2>
        <ul class="notes__list">${issue.notes.map((n) => `<li>${inline(n)}</li>`).join("")}</ul>
      </section>`
    : "";

  const metaLine =
    issue.title || issue.period
      ? `<p class="issue-meta">${esc(issue.title ?? "")}${issue.period ? `<span class="issue-period">${esc(issue.period)}</span>` : ""}</p>`
      : "";

  $("issue").innerHTML = `
    ${issue.sample ? `<p class="sample-banner" role="note"><strong>サンプル</strong>この号は表示確認用の見本です。実際のX投稿ではありません。</p>` : ""}
    ${metaLine}
    ${issue.intro ? `<p class="lead">${inline(issue.intro)}</p>` : ""}
    ${renderContents(issue, entries)}
    ${renderColumns(issue, entries)}
    ${notes}
    ${renderPager(prev, next)}
  `;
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
    const issue = await fetchJson(`data/${meta.file}`);
    renderIssue(issue, meta, issues);
  } catch (e) {
    console.error(e);
    showStatus(`読み込みに失敗しました：${e.message}`, true);
  }
}

main();

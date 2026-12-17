/**
 * バックナンバー一覧。data/index.json だけを読む（各号の JSON は読まない）。
 * ?page=N で 30 件ずつ。1 件でも 100 件超でも同じ。
 */

import { archiveHref, formatDateShort, groupByMonth, pageItems, pageSlice } from "./list.js";

const SITE_NAME = "Web開発＆AIコーディング デイリーレポート";
const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const HYPHEN_TOKEN = /(?:-{1,2})?[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+|-{1,2}[A-Za-z0-9]+(?![A-Za-z0-9-])/g;

function protectHyphens(escaped) {
  return escaped.replace(HYPHEN_TOKEN, (token) => `<span class="token-nowrap">${token}</span>`);
}

function showStatus(message, isError = false) {
  const el = $("status");
  el.hidden = false;
  el.textContent = message;
  el.classList.toggle("status--error", isError);
}

function rowHtml(iss) {
  const headline = iss.top || iss.title || iss.date;
  return `<li class="archive__item">
      <a href="./?date=${encodeURIComponent(iss.date)}">
        <time class="archive__date" datetime="${esc(iss.date)}">${formatDateShort(iss.date)}</time>
        <span class="archive__lead"><span class="archive__headline">${protectHyphens(esc(headline))}</span></span>
        <span class="archive__count">${esc(iss.count ?? 0)}件</span>
      </a>
    </li>`;
}

function listHtml(items) {
  return groupByMonth(items)
    .map(
      (g) => `<section class="archive-month" aria-labelledby="month-${g.key}">
        <h3 class="archive__month" id="month-${g.key}">${esc(g.label)}</h3>
        <ol class="archive__list">
          ${g.items.map(rowHtml).join("")}
        </ol>
      </section>`
    )
    .join("");
}

function pagerHtml(current, pages) {
  const prev =
    current > 1
      ? `<a class="pages__link" href="${archiveHref(current - 1)}" rel="prev">前へ</a>`
      : `<span class="pages__link pages__link--disabled" aria-disabled="true">前へ</span>`;
  const next =
    current < pages
      ? `<a class="pages__link" href="${archiveHref(current + 1)}" rel="next">次へ</a>`
      : `<span class="pages__link pages__link--disabled" aria-disabled="true">次へ</span>`;
  const nums = pageItems(current, pages)
    .map((item) => {
      if (item === "gap") return `<li class="pages__gap" aria-hidden="true">…</li>`;
      const currentAttr = item === current ? ' aria-current="page"' : "";
      return `<li><a class="pages__link" href="${archiveHref(item)}"${currentAttr}>${item}</a></li>`;
    })
    .join("");
  return `${prev}<ol class="pages__list">${nums}</ol>${next}`;
}

function render(issues, requestedPage) {
  const { pages, current, items } = pageSlice(issues, requestedPage);
  const canonical = archiveHref(current);
  const here = `${location.pathname.split("/").pop() || "archive.html"}${location.search}`;
  if (here !== canonical) history.replaceState(null, "", canonical);

  $("archive-total").textContent = `全${issues.length}号`;
  $("archive-page").textContent = `${current} / ${pages}ページ`;
  $("archive-latest").textContent = issues[0] ? formatDateShort(issues[0].date) : "";
  document.title =
    current > 1 ? `バックナンバー ${current}ページ｜${SITE_NAME}` : `バックナンバー｜${SITE_NAME}`;

  $("archive-root").innerHTML = listHtml(items);
  const html = pagerHtml(current, pages);
  for (const id of ["pages-top", "pages-bottom"]) {
    const el = $(id);
    el.hidden = false;
    el.innerHTML = html;
  }
}

async function main() {
  try {
    const res = await fetch("data/index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`data/index.json を読み込めませんでした（HTTP ${res.status}）`);
    const index = await res.json();
    const issues = index.issues ?? [];
    if (issues.length === 0) return showStatus("まだ号がありません。");
    const requested = new URLSearchParams(location.search).get("page");
    render(issues, requested ?? 1);
  } catch (e) {
    console.error(e);
    showStatus(`読み込みに失敗しました：${e.message}`, true);
  }
}

main();

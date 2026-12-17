/**
 * 号一覧の純粋な処理。index.json は新しい順の軽いメタデータだけを持つ。
 * ブラウザ（app.js / archive.js）と、ローカル確認用の node から同じ関数を使う。
 */

export const PAGE_SIZE = 30;
export const HOME_LIMIT = 7;

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

export function weekday(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function formatDateJa(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${y}年${m}月${d}日（${weekday(dateStr)}曜日）`;
}

export function formatDateShort(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${y}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")}（${weekday(dateStr)}）`;
}

/** 2026-12-10 → 「2026年12月」 */
export function monthLabel(dateStr) {
  const [y, m] = dateStr.split("-");
  return `${y}年${Number(m)}月`;
}

/**
 * 号番号。JSON に issue があればそれを使い、なければ一覧の位置から求める。
 * 一覧は新しい順なので、先頭が最大番号になる。
 */
export function issueNumber(issues, date, explicit) {
  if (Number.isInteger(explicit) && explicit > 0) return explicit;
  const idx = issues.findIndex((i) => i.date === date);
  if (idx < 0) return null;
  return issues.length - idx;
}

export function pageCount(total, pageSize = PAGE_SIZE) {
  if (total <= 0) return 1;
  return Math.ceil(total / pageSize);
}

/** 不正・範囲外の page は 1..pages に収める */
export function clampPage(page, pages) {
  const n = Number(page);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(pages, Math.floor(n));
}

export function pageSlice(issues, page, pageSize = PAGE_SIZE) {
  const pages = pageCount(issues.length, pageSize);
  const current = clampPage(page, pages);
  const start = (current - 1) * pageSize;
  return {
    pages,
    current,
    start,
    items: issues.slice(start, start + pageSize),
  };
}

/** 連続する同じ月をまとめる。ページをまたいでも、そのページの先頭に月見出しを出す */
export function groupByMonth(issues) {
  const groups = [];
  for (const iss of issues) {
    const key = String(iss.date).slice(0, 7);
    const last = groups[groups.length - 1];
    if (!last || last.key !== key) {
      groups.push({ key, label: monthLabel(iss.date), items: [iss] });
    } else {
      last.items.push(iss);
    }
  }
  return groups;
}

/** ページ番号。多いときは先頭・末尾・現在ページの前後だけを残し、間は "gap" */
export function pageItems(current, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const wanted = [1, pages, current - 1, current, current + 1].filter((n) => n >= 1 && n <= pages);
  const nums = [...new Set(wanted)].sort((a, b) => a - b);
  const out = [];
  let prev = 0;
  for (const n of nums) {
    if (prev && n - prev > 1) out.push("gap");
    out.push(n);
    prev = n;
  }
  return out;
}

export function archiveHref(page) {
  return page <= 1 ? "archive.html" : `archive.html?page=${page}`;
}

const clock = (h, min) => `${h}:${String(min).padStart(2, "0")}`;

/**
 * 号の period 文字列から「対象：12月16日7:30〜17日7:30（日本時間）」を作る。
 * JST より前だけを見る（UTC 併記は使わない）。読めないときは date の前日7:30〜当日7:30。
 */
export function formatPeriodLabel(period, date) {
  const range = parsePeriodRange(period) ?? rangeFromIssueDate(date);
  if (!range) return "";
  const start = `${range.sm}月${range.sd}日${clock(range.sh, range.smin)}`;
  const end =
    range.sm === range.em
      ? `${range.ed}日${clock(range.eh, range.emin)}`
      : `${range.em}月${range.ed}日${clock(range.eh, range.emin)}`;
  return `対象：${start}〜${end}（日本時間）`;
}

function parsePeriodRange(period) {
  if (typeof period !== "string" || period.trim() === "") return null;
  const source = period.split(/UTC|JST/i)[0];
  const m = source.match(
    /(\d{1,2})\s*\/\s*(\d{1,2})\s+(\d{1,2})\s*:\s*(\d{2})\s*[〜～~\-－–—]+\s*(\d{1,2})\s*\/\s*(\d{1,2})\s+(\d{1,2})\s*:\s*(\d{2})/
  );
  if (!m) return null;
  const [sm, sd, sh, smin, em, ed, eh, emin] = m.slice(1).map(Number);
  if (sm < 1 || sm > 12 || em < 1 || em > 12) return null;
  if (sd < 1 || sd > 31 || ed < 1 || ed > 31) return null;
  if (sh > 23 || eh > 23 || smin > 59 || emin > 59) return null;
  return { sm, sd, sh, smin, em, ed, eh, emin };
}

function rangeFromIssueDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== date) return null;
  start.setUTCDate(start.getUTCDate() - 1);
  return {
    sm: start.getUTCMonth() + 1,
    sd: start.getUTCDate(),
    sh: 7,
    smin: 30,
    em: m,
    ed: d,
    eh: 7,
    emin: 30,
  };
}

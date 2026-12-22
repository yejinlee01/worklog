import { shiftDate } from "./habit";
import { parseDate, ymd } from "./model";
import { cleanTag } from "./tags";

/** 한 줄에서 알아낸 것. date는 할 날짜, due는 마감, on은 반복할 요일. */
export type Line = { text: string; date?: string; due?: string; on?: number[]; tags: string[] };

const WEEK = "일월화수목금토";
const DATE = String.raw`(?:오늘|내일|모레|(?:(?:이번|다음)\s?주\s?)?[${WEEK}]요일|\d{1,2}월\s?\d{1,2}일|\d{1,2}/\d{1,2})`;
// 앞뒤가 띄어쓰기로 끊긴 말만 날짜로 본다. ‘내일배움카드’는 그대로 둔다.
const word = (body: string) => new RegExp(String.raw`(^|\s)${body}(?=\s|$)`);
const DUE = word(`(?:~\\s?(${DATE})(?:까지)?|(${DATE})\\s?까지|마감\\s?(${DATE})|(${DATE})\\s?마감)`);
const ON = word(`(${DATE})에?`);
const EVERY = word(`(?:(매일)|(평일)마다|(주말)마다|매주\\s?((?:[${WEEK}]요일[,·\\s]*)+|[${WEEK}](?:[,·]?[${WEEK}])+)(?:마다|에)?|([${WEEK}])요일마다)`);

const toDate = (s: string, today: string): string | undefined => {
  const t = s.replace(/\s/g, "");
  if (t === "오늘") return today;
  if (t === "내일") return shiftDate(today, 1);
  if (t === "모레") return shiftDate(today, 2);
  const w = t.match(/^(이번주|다음주)?(.)요일$/);
  if (w) {
    const want = WEEK.indexOf(w[2]), now = parseDate(today).getDay();
    if (!w[1]) return shiftDate(today, (want - now + 7) % 7); // 오늘이거나 다가오는 요일
    const monday = shiftDate(today, -((now + 6) % 7));
    return shiftDate(monday, ((want + 6) % 7) + (w[1] === "다음주" ? 7 : 0));
  }
  const [m, d] = t.match(/\d+/g)!.map(Number), y = Number(today.slice(0, 4));
  const make = (year: number) => { const x = new Date(year, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? ymd(x) : undefined; };
  const here = make(y);
  return here && here >= today ? here : make(y + 1); // 지난 날짜면 내년
};

/** ‘내일 자소서 초안 #자소서’에서 날짜와 태그를 떼어 낸다. 남는 글이 없으면 적은 그대로 둔다. */
export const parseLine = (raw: string, today: string): Line => {
  const out: Line = { text: "", tags: [] };
  let s = raw.trim().replace(/(^|\s)#(\S+)/g, (_, gap: string, tag: string) => {
    const t = cleanTag(tag).slice(0, 20);
    if (t && !out.tags.includes(t)) out.tags.push(t);
    return gap;
  });
  const take = (re: RegExp, use: (m: RegExpMatchArray) => boolean) => {
    const m = s.match(re);
    if (m && use(m)) s = s.replace(re, "$1");
  };
  take(EVERY, (m) => {
    const [, , daily, weekday, weekend, many, one] = m;
    const names = (many ?? one ?? "").replaceAll("요일", "");
    out.on = daily ? [0, 1, 2, 3, 4, 5, 6] : weekday ? [1, 2, 3, 4, 5] : weekend ? [0, 6]
      : [...new Set([...names].map((c) => WEEK.indexOf(c)).filter((n) => n >= 0))].sort();
    return true;
  });
  if (!out.on) {
    take(DUE, (m) => !!(out.due = toDate(m[2] ?? m[3] ?? m[4] ?? m[5], today)));
    take(ON, (m) => !!(out.date = toDate(m[2], today)));
  }
  out.text = s.replace(/\s+/g, " ").trim();
  return out.text ? out : { text: raw.trim(), tags: [] };
};

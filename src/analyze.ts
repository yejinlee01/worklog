import { doneTags } from "./tags";
import { dayTotal, isStale, monthCells, parseDate, shiftMonth, ymd, type Days } from "./model";

export type Row = { label: string; value: number; days: number };
const HOUR = 3600e3;

export const analyze = (days: Days, month: string, now: number, axis = 3) => {
  const today = ymd(now);
  const dates = monthCells(month).filter((d): d is string => !!d);
  const daily = dates.map((date) => ({ date, value: dayTotal(days[date], now), worked: !!days[date]?.sessions.length }));
  const worked = daily.filter((d) => d.worked);
  const timed = daily.filter((d) => d.value > 0);
  const total = daily.reduce((s, d) => s + d.value, 0);

  // 진행 중인 달은 지난달의 같은 날짜까지만 견준다.
  const prevMonth = shiftMonth(month, -1);
  const upto = month === today.slice(0, 7) ? today.slice(8) : "31";
  const prev = Object.values(days)
    .filter((d) => d.date.startsWith(prevMonth) && d.date.slice(8) <= upto)
    .reduce((s, d) => s + dayTotal(d, now), 0);

  let run = 0, streak = 0;
  for (const d of daily) streak = Math.max(streak, (run = d.worked ? run + 1 : 0));

  const sum = (label: string, list: typeof daily): Row =>
    ({ label, value: list.reduce((s, d) => s + d.value, 0), days: list.filter((d) => d.value > 0).length });

  const weeks: Row[] = [];
  for (let i = 0; i < daily.length;) {
    const len = 7 - parseDate(daily[i].date).getDay();
    const list = daily.slice(i, i + len);
    weeks.push(sum(`${i + 1}~${i + list.length}일`, list));
    i += len;
  }

  const weekdays = [1, 2, 3, 4, 5, 6, 0].map((w) => {
    const r = sum("일월화수목금토"[w], daily.filter((d) => parseDate(d.date).getDay() === w));
    return { ...r, value: r.days ? r.value / r.days : 0 };
  });

  const bands = ["새벽 0~6시", "오전 6~12시", "오후 12~18시", "저녁 18~24시"].map((label) => ({ label, value: 0, days: 0 }));
  const starts: number[] = [];
  let auto = 0, stamps = 0, todos = 0, done = 0;
  const tags = new Map<string, number>();
  for (const date of dates) {
    const day = days[date];
    if (!day) continue;
    doneTags(day).forEach((t) => tags.set(t, (tags.get(t) ?? 0) + 1));
    todos += day.todos.length;
    done += day.todos.filter((t) => t.done).length;
    if (day.sessions.length)
      starts.push(Math.min(...day.sessions.map((s) => s.in)) - parseDate(date).getTime());
    for (const s of day.sessions) {
      stamps += s.out === null ? 1 : 2;
      auto += (s.inManual ? 0 : 1) + (s.out !== null && !s.outManual ? 1 : 0);
      if (isStale(s, now)) continue;
      const end = s.out ?? now;
      for (let t = s.in; t < end;) {
        const d = new Date(t);
        const band = Math.floor(d.getHours() / 6);
        const next = Math.min(end, new Date(d.getFullYear(), d.getMonth(), d.getDate(), (band + 1) * 6).getTime());
        bands[band].value += next - t;
        t = next;
      }
    }
  }

  return {
    daily, total, weeks, weekdays, bands, streak, stamps, auto, todos, done,
    count: worked.length,
    avg: timed.length ? total / timed.length : 0,
    diff: prev > 0 ? total - prev : null,
    samePeriod: upto !== "31",
    start: starts.length ? starts.reduce((a, b) => a + b, 0) / starts.length : null,
    tags: [...tags].map(([label, n]) => ({ label, value: n, days: n })).sort((a, b) => b.value - a.value),
    scale: Math.max(axis, Math.ceil(Math.max(...daily.map((d) => d.value)) / HOUR / axis) * axis),
  };
};

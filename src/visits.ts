import { ymd } from "./model";

export type Visit = { date: string; visitor: string; mobile: boolean; first: boolean; member: boolean };

/** 오늘까지 n일의 날짜, 오래된 날부터 */
export const lastDays = (now: number, n: number) => {
  const d = new Date(now);
  return Array.from({ length: n }, (_, i) => ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (n - 1 - i))));
};

/** 같은 사람이 여러 날 와도 기간 안에서는 한 명으로 센다. */
export const summarize = (visits: Visit[], now: number) => {
  const dates = lastDays(now, 30);
  const within = visits.filter((v) => v.date >= dates[0] && v.date <= dates[29]);
  const people = (list: Visit[]) => new Set(list.map((v) => v.visitor)).size;
  const total = people(within);
  const fresh = people(within.filter((v) => v.first));
  const mobile = people(within.filter((v) => v.mobile));
  return {
    today: people(within.filter((v) => v.date === dates[29])),
    week: people(within.filter((v) => v.date >= dates[23])),
    total, fresh, back: total - fresh, mobile, pc: total - mobile,
    members: people(within.filter((v) => v.member)),
    daily: dates.map((date) => ({ date, value: people(within.filter((v) => v.date === date)) })),
  };
};

import { WORK, type Mode } from "./mode";
import { dayTotal, isStale, parseDate, ymd, type Day, type Days } from "./model";

export const shiftDate = (date: string, n: number) => {
  const d = parseDate(date);
  return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};
export const nextDay = (date: string) => shiftDate(date, 1);
export const weekOf = (date: string) => shiftDate(date, -parseDate(date).getDay());
const attended = (d?: Day) => !!d?.sessions.length;
export const weekDates = (week: string) => Array.from({ length: 7 }, (_, i) => shiftDate(week, i));
/** 줄어들지 않는 누적 기록 */
export const lifetime = (days: Days, now: number) => {
  const list = Object.values(days).filter(attended);
  return { days: list.length, ms: list.reduce((s, d) => s + dayTotal(d, now), 0) };
};

const HOUR = 3600e3;
const STEPS = [10, 30, 50, 100, 150, 200, 300];
const lastStep = (n: number) => (n >= 300 ? Math.floor(n / 100) * 100 : STEPS.filter((s) => s <= n).at(-1) ?? 0);

/** 이번 출근으로 새로 도달한 누적 날수. 없으면 빈 문자열. */
export const reachedDays = (before: number, after: number, mode: Mode = WORK) =>
  lastStep(after) > lastStep(before) ? `지금까지 ${lastStep(after)}일 ${mode.key === "work" ? "출근했어요" : "운동했어요"}` : "";
/** 퇴근할 때는 이번 작업으로 넘어선 누적 시간을 알린다. */
export const reachedHours = (days: Days, sessionMs: number, now: number) => {
  const total = lifetime(days, now).ms;
  const step = lastStep(Math.floor(total / HOUR));
  return step > lastStep(Math.floor((total - sessionMs) / HOUR)) ? `누적 ${step}시간을 넘었어요` : "";
};

/** 마지막 출근 뒤 며칠 만인지. 오늘 이미 출근했거나 작업 중이면 0. */
export const gapDays = (days: Days, today: string, now: number) => {
  const last = Object.values(days).filter((d) => attended(d) && d.date <= today).map((d) => d.date).sort().at(-1);
  if (!last || last === today || days[last].sessions.some((s) => s.out === null && !isStale(s, now))) return 0;
  return Math.round((parseDate(today).getTime() - parseDate(last).getTime()) / 86400e3);
};

export const nextPlan = (days: Days, today: string) =>
  Object.values(days).filter((d) => d.plan && d.date > today).sort((a, b) => a.date.localeCompare(b.date))[0];

/** 최근 출근 시각을 10분 단위로. 다음 출근 시간의 기본값으로 쓴다. */
export const usualStart = (days: Days) => {
  const last = Object.values(days).filter(attended).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!last) return "10:00";
  const d = new Date(Math.min(...last.sessions.map((s) => s.in)));
  return `${String(d.getHours()).padStart(2, "0")}:${String(Math.floor(d.getMinutes() / 10) * 10).padStart(2, "0")}`;
};

/** 알림을 받을 수 있게 구글 캘린더의 일정 추가 화면을 연다. 날짜와 시간 말고는 담지 않는다. */
export const calendarLink = (date: string, time: string, text = WORK.event) => {
  const day = date.replaceAll("-", ""), [h, m] = time.split(":");
  const end = h === "23" ? "2359" : `${String(Number(h) + 1).padStart(2, "0")}${m}`;
  return "https://calendar.google.com/calendar/render?" + new URLSearchParams({
    action: "TEMPLATE", text, dates: `${day}T${h}${m}00/${day}T${end}00`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
};

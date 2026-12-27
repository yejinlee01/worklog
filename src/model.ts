import { WORK, type Mode } from "./mode";

export type Session = {
  id: string;
  in: number;
  out: number | null;
  /** 버튼으로 찍지 않고 직접 입력하거나 고친 시간 */
  inManual: boolean;
  outManual: boolean;
  /** 깜빡한 것으로 보는 시간(ms). 없으면 STALE */
  stale?: number;
};
/** 체크하면 그날의 작업 내용이 된다. */
export type Todo = {
  id: string; text: string; done: boolean; tags?: string[];
  /** 못 끝내고 넘어온 일이면 넘어오기 전 날짜 */
  carried?: string;
  /** 마감 날짜 YYYY-MM-DD. 할 날짜(적힌 날)와 따로 둔다. */
  due?: string;
  /** 반복 규칙이 만든 것이면 그 규칙의 id */
  rule?: string;
  /** 태그 안에서 나눈 프로젝트의 id */
  project?: string;
};
export type Day = {
  date: string; // 출근한 날짜, YYYY-MM-DD (현지 시간)
  sessions: Session[];
  todos: Todo[];
  /** 출근 예정 시각 HH:MM. 없으면 빈 문자열 */
  plan: string;
  /** 이날 것을 이미 만든 반복 규칙. 지운 뒤에 다시 생기지 않게 한다. */
  planted?: string[];
  /** 예전에 하루 전체에 달던 태그. 새 태그는 할 일마다 붙는다. */
  tags: string[];
};
export type Days = Record<string, Day>;

const MIN = 60_000;
const HOUR = 60 * MIN;
/** 이보다 오래 열려 있으면 퇴근을 깜빡한 것으로 보고 직접 묻는다. */
export const STALE = 16 * HOUR;

const p2 = (n: number) => String(n).padStart(2, "0");
export const ymd = (t: number | Date) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
export const hm = (t: number) => {
  const d = new Date(t);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const parseDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const at = (date: string, time: string, plusDays = 0) => {
  const d = parseDate(date);
  const [h, m] = time.split(":").map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plusDays, h, m).getTime();
};

export const emptyDay = (date: string): Day => ({ date, sessions: [], todos: [], plan: "", tags: [] });

/** 체크를 바꾸고, 체크한 차례대로 쌓이도록 맨 뒤로 보낸다. */
export const toggleTodo = (d: Day, id: string): Day => {
  const t = d.todos.find((x) => x.id === id);
  return t ? { ...d, todos: [...d.todos.filter((x) => x.id !== id), { ...t, done: !t.done }] } : d;
};

export const isStale = (s: Session, now: number) => s.out === null && now - s.in >= (s.stale ?? STALE);

/** 깜빡한 기록은 시간을 지어내지 않고 0으로 센다. */
export const duration = (s: Session, now: number) =>
  s.out !== null ? s.out - s.in : isStale(s, now) ? 0 : Math.max(0, now - s.in);

export const dayTotal = (d: Day | undefined, now: number) =>
  d ? d.sessions.reduce((sum, s) => sum + duration(s, now), 0) : 0;

export const fmtDur = (ms: number) => {
  const m = Math.floor(ms / MIN);
  const h = Math.floor(m / 60);
  return h === 0 ? `${m}분` : m % 60 === 0 ? `${h}시간` : `${h}시간 ${m % 60}분`;
};

export const findOpen = (days: Days) => {
  let found: { date: string; session: Session } | null = null;
  for (const d of Object.values(days))
    for (const s of d.sessions)
      if (s.out === null && (!found || s.in > found.session.in)) found = { date: d.date, session: s };
  return found;
};

export const monthStats = (days: Days, month: string, now: number) => {
  const list = Object.values(days).filter((d) => d.date.startsWith(month) && d.sessions.length > 0);
  const total = list.reduce((sum, d) => sum + dayTotal(d, now), 0);
  const timed = list.filter((d) => dayTotal(d, now) > 0).length;
  return { count: list.length, total, avg: timed ? total / timed : 0 };
};

export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  return ymd(new Date(y, m - 1 + by, 1)).slice(0, 7);
};

/** 일요일부터 시작하는 달력 칸. 앞뒤 빈칸은 null. */
export const monthCells = (month: string): (string | null)[] => {
  const [y, m] = month.split("-").map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const n = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: n }, (_, i) => `${month}-${p2(i + 1)}`),
  ];
  while (cells.length % 7) cells.push(null);
  return cells;
};

/** 직접 입력한 시각을 검사해 세션으로 만든다. 문제가 있으면 안내 문구를 돌려준다. */
export const buildSession = (
  days: Days, date: string, inTime: string, outTime: string, prev: Session | null, now: number, mode: Mode = WORK,
): Session | string => {
  const needOut = `${mode.out} 시간을 입력해 주세요.`;
  const stale = mode.staleHours * HOUR;
  if (!inTime) return `${mode.in} 시간을 입력해 주세요.`;
  const keepIn = !!prev && hm(prev.in) === inTime;
  const start = keepIn ? prev.in : at(date, inTime);
  if (start > now) return "아직 오지 않은 시간은 입력할 수 없어요.";

  let end: number | null = null;
  let keepOut = false;
  if (outTime) {
    keepOut = !!prev && prev.out !== null && hm(prev.out) === outTime && prev.out > start && prev.out - start < 24 * HOUR;
    if (keepOut) end = prev!.out;
    else {
      if (outTime === inTime) return `${mode.in}과 ${mode.out} 시간이 같아요.`;
      end = at(date, outTime, outTime < inTime ? 1 : 0); // 자정을 넘긴 퇴근
    }
    if (end! > now) return `${mode.out} 시간이 지금보다 늦어요.`;
  } else {
    if (prev?.out !== null && prev !== null) return needOut;
    if (now - start >= stale) return needOut;
    const open = findOpen(days);
    if (open && open.session.id !== prev?.id) return `이미 ${mode.doing}인 기록이 있어요. ${needOut}`;
  }

  for (const d of Object.values(days))
    for (const s of d.sessions)
      if (s.id !== prev?.id && start < (s.out ?? Infinity) && s.in < (end ?? Infinity))
        return end === null && s.in > start ? needOut : `${hm(s.in)}에 시작한 다른 기록과 시간이 겹쳐요.`;

  return {
    id: prev?.id ?? crypto.randomUUID(),
    in: start,
    out: end,
    inManual: keepIn ? prev.inManual : true,
    outManual: end === null ? false : keepOut ? prev!.outManual : true,
    ...(stale !== STALE && { stale }),
  };
};

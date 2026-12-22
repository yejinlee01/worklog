import { WORK, WORKOUT, type Mode } from "./mode";
import { parseDate, type Days } from "./model";

/** 이 앱이 만든 캘린더만 다룰 수 있는 가장 좁은 권한. 원래 있던 일정은 볼 수 없다. */
export const SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const API = "https://www.googleapis.com/calendar/v3/calendars";
const HOUR = 3600e3;

export type Books = Record<Mode["key"], Days>;
/** 구글 캘린더에 있어야 할 일정. 제목과 시간만 담고 작업 내용은 담지 않는다. */
export type Entry = { id: string; title: string; start: number; end: number; remind: boolean };
export type Link = { id: string; on: boolean };
/** 로그인한 계정의 캘린더 연결. firebase.ts에서 만든다. */
export type Calendars = {
  uid: string;
  /** 구글 허용 창을 띄우고 약 한 시간 쓸 수 있는 토큰을 받는다. */
  authorize(): Promise<string>;
  watchLink(cb: (link: Link | null) => void): () => void;
  setLink(link: Link): Promise<void>;
};

export class CalendarError extends Error {
  constructor(readonly status: number, readonly reason = "") { super(`calendar ${status} ${reason}`); }
}

/** 구글 일정 id에는 0-9와 a-v만 쓸 수 있다. 늘 같은 id를 써서 두 번 보내도 겹치지 않는다. */
export const eventId = (id: string) => {
  const hex = id.replaceAll("-", "").toLowerCase();
  return "s" + (/^[0-9a-f]{32}$/.test(hex) ? hex : Array.from(new TextEncoder().encode(id), (b) => b.toString(16).padStart(2, "0")).join(""));
};

/** 끝까지 찍힌 시간과 앞으로의 예정을 일정으로 바꾼다. 진행 중인 시간은 끝낸 뒤에 보낸다. */
export const entriesOf = (books: Books, today: string): Entry[] =>
  [WORK, WORKOUT].flatMap((m) => Object.values(books[m.key]).flatMap((d) => {
    const list: Entry[] = d.sessions.flatMap((s) =>
      s.out === null || s.out - s.in < 60_000 ? [] : [{ id: eventId(s.id), title: m.tab, start: s.in, end: s.out, remind: false }]);
    if (d.plan && d.date >= today && !d.sessions.length) {
      const [h, min] = d.plan.split(":").map(Number), day = parseDate(d.date);
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, min).getTime();
      list.push({ id: `plan${m.key === "work" ? 0 : 1}${d.date.replaceAll("-", "")}`, title: m.planned, start, end: start + HOUR, remind: true });
    }
    return list;
  })).sort((a, b) => a.start - b.start);

/** 마지막으로 보낸 뒤 바뀐 것이 있는지 견줄 때 쓴다. */
export const signature = (list: Entry[]) => {
  let h = 5381;
  for (const c of JSON.stringify(list)) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return `${list.length}-${h}`;
};

type Event = { id: string; summary?: string; start?: { dateTime?: string }; end?: { dateTime?: string } };
type Fetch = typeof fetch;

const client = (token: string, get: Fetch) => async (method: string, path: string, body?: unknown) => {
  const res = await get(API + path, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const reason = await res.json().then((j) => j?.error?.errors?.[0]?.reason ?? "").catch(() => "");
    throw new CalendarError(res.status, reason);
  }
  return res.status === 204 ? undefined : res.json();
};
const isGone = (e: unknown) => e instanceof CalendarError && (e.status === 404 || e.status === 410);

/** 쓰던 캘린더가 있으면 그대로 쓰고, 없거나 구글에서 지웠으면 새로 만든다. */
export const ensureCalendar = async (token: string, known: string | undefined, get: Fetch = fetch): Promise<string> => {
  const call = client(token, get);
  if (known) {
    try { await call("GET", `/${encodeURIComponent(known)}`); return known; } catch (e) { if (!isGone(e)) throw e; }
  }
  const made = await call("POST", "", { summary: "작업일지", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  return made.id;
};

const sec = (t: number) => Math.floor(t / 1000);
const bodyOf = (e: Entry) => ({
  id: e.id, summary: e.title, status: "confirmed",
  start: { dateTime: new Date(sec(e.start) * 1000).toISOString() },
  end: { dateTime: new Date(sec(e.end) * 1000).toISOString() },
  reminders: { useDefault: false, overrides: e.remind ? [{ method: "popup", minutes: 30 }] : [] },
  extendedProperties: { private: { worklog: "1" } },
});
const same = (a: Event, b: Entry) =>
  a.summary === b.title && sec(Date.parse(a.start?.dateTime ?? "")) === sec(b.start) && sec(Date.parse(a.end?.dateTime ?? "")) === sec(b.end);

/** 구글에 있는 것과 견주어 다른 것만 고친다. 이 앱이 넣지 않은 일정은 건드리지 않는다. */
export const syncEvents = async (token: string, calendar: string, want: Entry[], get: Fetch = fetch) => {
  const call = client(token, get), base = `/${encodeURIComponent(calendar)}/events`;
  const have = new Map<string, Event>();
  let page = "";
  do {
    const q = new URLSearchParams({ maxResults: "2500", privateExtendedProperty: "worklog=1", ...(page && { pageToken: page }) });
    const res = await call("GET", `${base}?${q}`);
    for (const e of (res.items ?? []) as Event[]) have.set(e.id, e);
    page = res.nextPageToken ?? "";
  } while (page);

  let changed = 0;
  for (const e of want) {
    const old = have.get(e.id);
    have.delete(e.id);
    if (old && same(old, e)) continue;
    changed++;
    if (old) { await call("PUT", `${base}/${e.id}`, bodyOf(e)); continue; }
    try { await call("POST", base, bodyOf(e)); } catch (err) {
      // 지웠다가 되살린 기록은 구글에 같은 id가 남아 있다
      if (!(err instanceof CalendarError && err.status === 409)) throw err;
      await call("PUT", `${base}/${e.id}`, bodyOf(e));
    }
  }
  for (const id of have.keys()) {
    changed++;
    try { await call("DELETE", `${base}/${id}`); } catch (e) { if (!isGone(e)) throw e; }
  }
  return changed;
};

/* 이 기기에 남기는 것: 한 시간짜리 토큰, 마지막으로 보낸 상태 */
const TOKEN = "worklog.gcal.token", SENT = "worklog.gcal.sent";
const read = (key: string) => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
const write = (key: string, v: string) => { try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* 다음에 다시 연결한다 */ } };

export const keepToken = (uid: string, token: string) => write(TOKEN, JSON.stringify({ uid, token, until: Date.now() + 55 * 60_000 }));
export const savedToken = (uid: string): string | null => {
  try {
    const t = JSON.parse(read(TOKEN) || "{}");
    return t.uid === uid && t.until > Date.now() ? t.token : null;
  } catch { return null; }
};
export const forgetToken = () => write(TOKEN, "");
export const sentMark = (uid: string, calendar: string) => { const v = read(SENT), p = `${uid}|${calendar}|`; return v.startsWith(p) ? v.slice(p.length) : ""; };
export const markSent = (uid: string, calendar: string, sig: string) => write(SENT, `${uid}|${calendar}|${sig}`);

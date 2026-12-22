import { expect, it } from "vitest";
import { ensureCalendar, entriesOf, eventId, signature, syncEvents, type Entry } from "./gcal";
import { at, emptyDay, type Day, type Session } from "./model";

const ses = (id: string, a: number, b: number | null): Session => ({ id, in: a, out: b, inManual: false, outManual: false });
const T = Date.UTC(2026, 11, 22, 1), H = 3600e3;
const day = (date: string, more: Partial<Day>): Day => ({ ...emptyDay(date), ...more });

/** 구글 캘린더 흉내. 지운 일정의 id는 실제처럼 다시 만들 수 없다. */
const google = () => {
  const events = new Map<string, any>(), cals = new Set<string>(), log: string[] = [];
  const get = (async (url: string, init: any) => {
    const u = new URL(url), [, , , , cal, , id] = u.pathname.split("/"), body = init.body && JSON.parse(init.body);
    const res = (status: number, json?: unknown) => ({ ok: status < 300, status, json: async () => json }) as Response;
    log.push(init.method);
    if (!cal) { cals.add("c1"); return res(200, { id: "c1" }); }
    if (!cals.has(cal)) return res(404, {});
    if (!u.pathname.includes("/events")) return res(200, {});
    if (init.method === "GET") {
      const all = [...events.values()].filter((e) => e.status !== "cancelled" && e.extendedProperties?.private.worklog);
      const from = Number(u.searchParams.get("pageToken") ?? 0);
      return res(200, { items: all.slice(from, from + 2), nextPageToken: from + 2 < all.length ? String(from + 2) : undefined });
    }
    if (init.method === "POST") { if (events.has(body.id)) return res(409, {}); events.set(body.id, body); return res(200, body); }
    if (init.method === "PUT") { events.set(id, body); return res(200, body); }
    events.get(id).status = "cancelled";
    return res(204);
  }) as unknown as typeof fetch;
  return { get, events, cals, log, live: () => [...events.values()].filter((e) => e.status !== "cancelled").map((e) => e.id).sort() };
};
const entry = (id: string, start = T): Entry => ({ id, title: "작업", start, end: start + H, remind: false });

it("끝난 시간과 앞으로의 예정만 보내고, 작업 내용은 담지 않는다", () => {
  const books = {
    work: {
      "2026-12-22": day("2026-12-22", { sessions: [ses("a", T, T + H), ses("b", T + 2 * H, null), ses("c", T, T + 1000)], todos: [{ id: "t", text: "비밀", done: true }] }),
      "2026-12-20": day("2026-12-20", { plan: "09:00" }), "2026-12-24": day("2026-12-24", { plan: "23:30" }),
    },
    workout: { "2026-12-22": day("2026-12-22", { sessions: [ses("d", T + 5 * H, T + 6 * H)] }) },
  };
  const list = entriesOf(books, "2026-12-22");
  expect(list.map((e) => e.title)).toEqual(["작업", "운동", "출근 예정"]);
  expect(list[2]).toMatchObject({ start: at("2026-12-24", "23:30"), remind: true });
  expect(JSON.stringify(list)).not.toContain("비밀");
  expect(signature(list)).not.toBe(signature(list.slice(1)));
});
it("일정 id는 구글이 받는 글자로만 만든다", () => {
  for (const id of ["3F2504E0-4F89-41D3-9A0C-0305E82C3301", "old-1", "한글"]) expect(eventId(id)).toMatch(/^[0-9a-v]{5,}$/);
});
it("두 번 보내도 겹치지 않고, 바뀐 것만 고치고, 직접 넣은 일정은 두고, 지웠다 되살릴 수 있다", async () => {
  const g = google(), id = await ensureCalendar("t", undefined, g.get);
  g.events.set("mine", { id: "mine", summary: "내가 넣은 일정" });
  const want = ["saaaa", "sbbbb", "scccc"].map((x, i) => entry(x, T + i * H));
  expect(await syncEvents("t", id, want, g.get)).toBe(3);
  expect(await syncEvents("t", id, want, g.get)).toBe(0);
  expect(await syncEvents("t", id, [{ ...want[0], end: T + 2 * H }, want[1]], g.get)).toBe(2);
  expect(g.live()).toEqual(["mine", "saaaa", "sbbbb"]);
  expect(await syncEvents("t", id, want, g.get)).toBe(2);
  expect(g.live()).toEqual(["mine", "saaaa", "sbbbb", "scccc"]);
});
it("구글에서 캘린더를 지웠으면 새로 만들고, 있으면 그대로 쓴다", async () => {
  const g = google();
  expect(await ensureCalendar("t", "지운 것", g.get)).toBe("c1");
  g.log.length = 0;
  expect(await ensureCalendar("t", "c1", g.get)).toBe("c1");
  expect(g.log).toEqual(["GET"]);
});

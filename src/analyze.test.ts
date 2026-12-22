import { expect, it } from "vitest";
import { analyze } from "./analyze";
import { at, emptyDay, type Days } from "./model";

const H = 3600e3;
const day = (date: string, a: string, b: string, plus = 0, tags: string[] = []): Days => ({
  [date]: { ...emptyDay(date), tags, todos: [{ id: "1", text: "x", done: plus > 0 }], sessions: [{ id: date, in: at(date, a), out: at(date, b, plus), inManual: false, outManual: plus > 0 }] },
});
const now = at("2026-12-10", "12:00");
const days: Days = {
  ...day("2026-11-05", "09:00", "11:00"), ...day("2026-11-20", "09:00", "19:00"),
  ...day("2026-12-01", "10:00", "16:00", 0, ["공부"]), ...day("2026-12-02", "22:00", "02:00", 1, ["공부"]),
};

it("한 달 작업 시간을 나눈 합이 전체와 같다", () => {
  const a = analyze(days, "2026-12", now);
  expect(a.total).toBe(10 * H);
  for (const rows of [a.weeks, a.bands]) expect(rows.reduce((s, r) => s + r.value, 0)).toBe(a.total);
  expect(a.bands.map((b) => b.value / H)).toEqual([2, 2, 4, 2]);
  expect(a.weeks.map((w) => w.label)).toEqual(["1~5일", "6~12일", "13~19일", "20~26일", "27~31일"]);
});
it("진행 중인 달은 지난달 같은 기간과, 끝난 달은 전체와 견준다", () => {
  expect(analyze(days, "2026-12", now).diff).toBe(8 * H);
  expect(analyze(days, "2026-12", at("2027-01-03", "12:00")).diff).toBe(-2 * H);
  expect(analyze(days, "2026-11", now).diff).toBeNull();
});
it("연속 출근, 출근 시각, 버튼 기록, 할 일을 센다", () => {
  expect(analyze(days, "2026-12", now)).toMatchObject({ streak: 2, start: 16 * H, stamps: 4, auto: 3, todos: 2, done: 1, tags: [{ label: "공부", value: 2 }] });
});

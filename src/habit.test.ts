import { expect, it } from "vitest";
import { calendarLink, gapDays, reachedDays, reachedHours, weekDates, weekOf } from "./habit";
import { at, emptyDay, type Days } from "./model";

const make = (...dates: string[]): Days => Object.fromEntries(dates.map((d) => [d, {
  ...emptyDay(d), sessions: [{ id: d, in: at(d, "09:00"), out: at(d, "14:00"), inManual: false, outManual: false }],
}]));
const T = "2026-12-22"; // 화요일
const W = [["2026-12-20", "2026-12-21"]];

it("한 주는 일요일부터 토요일까지다", () => {
  expect(weekOf("2027-01-01")).toBe("2026-12-27");
  expect(weekDates("2026-12-27").at(-1)).toBe("2027-01-02");
});
it("새로 도달한 것만 알린다", () => {
  const now = at(T, "15:00");
  expect(reachedHours(make(...W[0]), 5 * 3600e3, now)).toBe("누적 10시간을 넘었어요");
  expect(reachedHours(make(...W[0], T), 5 * 3600e3, now)).toBe("");
  expect([reachedDays(9, 10), reachedDays(10, 11), reachedDays(299, 300)]).toEqual(["지금까지 10일 출근했어요", "", "지금까지 300일 출근했어요"]);
});
it("며칠 만인지, 캘린더 링크", () => {
  expect(gapDays(make("2026-12-15"), T, at(T, "09:00"))).toBe(7);
  expect(gapDays(make(T), T, at(T, "15:00"))).toBe(0);
  expect(calendarLink("2026-12-23", "23:30")).toContain("20261223T233000%2F20261223T235900");
});

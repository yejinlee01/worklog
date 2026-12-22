import { expect, it } from "vitest";
import { analyze } from "./analyze";
import { WORKOUT } from "./mode";
import { at, buildSession, dayTotal, emptyDay, isStale, type Session } from "./model";

const D = "2026-12-22", now = at(D, "20:00");
const make = (a: string, b: string) => buildSession({}, D, a, b, null, now, WORKOUT) as Session;

it("운동은 5시간이 지나면 끝내기를 깜빡한 것으로 본다", () => {
  const s = make("16:00", "");
  expect(isStale(s, now)).toBe(false);
  expect(isStale(s, at(D, "21:00"))).toBe(true);
  expect(dayTotal({ ...emptyDay(D), sessions: [s] }, at(D, "21:00"))).toBe(0);
  expect(buildSession({}, D, "14:00", "", null, now, WORKOUT)).toBe("종료 시간을 입력해 주세요.");
});
it("분석 눈금은 30분 단위다", () => {
  expect(analyze({ [D]: { ...emptyDay(D), sessions: [make("10:00", "11:10")] } }, "2026-12", now, WORKOUT.axis).scale).toBe(1.5);
});

import { expect, it } from "vitest";
import { WORK, WORKOUT } from "./mode";
import { monthsNeeded, parseCode, runningSince, sharedMinutes, slotOf, startedToday, sums } from "./social";
import { at, emptyDay } from "./model";

it("친구에게는 퇴근까지 찍힌 분만 나간다", () => {
  const D = "2026-12-22";
  const s = { id: "a", in: at(D, "09:00"), out: at(D, "10:30"), inManual: false, outManual: false };
  expect(sharedMinutes({ ...emptyDay(D), todos: [{ id: "t", text: "비밀", done: true }], sessions: [s, { ...s, id: "b", in: at(D, "11:00"), out: null }] })).toBe(90);
});
it("오늘, 이번 주, 이번 달 합계는 달이 바뀌는 주에도 맞다", () => {
  const now = at("2026-12-02", "12:00"); // 수요일, 주 시작은 11월 29일
  expect(monthsNeeded(now)).toEqual(["2026-11", "2026-12"]);
  expect(sums({ "2026-11-28": 999, "2026-11-30": 60, "2026-12-01": 30, "2026-12-02": 10 }, now))
    .toEqual({ today: 10 * 60e3, week: 100 * 60e3, month: 40 * 60e3 });
});
it("초대 링크와 코드를 모두 읽는다", () => {
  expect(parseCode(" ABCdef2345 ")).toBe("abcdef2345");
  expect(parseCode("https://x.web.app/#invite-abcdef2345")).toBe("abcdef2345");
});
it("친구에게 진행 상태와 오늘 시작한 시각만 알린다", () => {
  const D = "2026-12-22", start = at(D, "09:00"), again = at(D, "13:00");
  const s = { id: "a", in: start, out: at(D, "10:00"), inManual: false, outManual: false };
  const slot = slotOf({ [D]: { ...emptyDay(D), sessions: [s, { ...s, id: "b", in: again, out: null }] } });
  expect(slot).toEqual({ open: again, first: start });
  expect(slotOf({ [D]: emptyDay(D) })).toEqual({ open: null, first: null });
  expect(startedToday(slot, at(D, "14:00"))).toBe(start);
  expect(startedToday(slot, at("2026-12-23", "00:10"))).toBe(null);
  expect(runningSince(slot, WORK, at(D, "19:00"))).toBe(again);
  expect(runningSince(slot, WORKOUT, at(D, "19:00"))).toBe(null); // 끝내기를 깜빡한 운동
});

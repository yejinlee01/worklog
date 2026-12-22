import { describe, expect, it } from "vitest";
import { at, buildSession, dayTotal, emptyDay, findOpen, monthCells, monthStats, shiftMonth, type Days, type Session } from "./model";

const D = "2026-12-21";
const now = at("2026-12-22", "15:00");
const s = (a: number, b: number | null, id = "a"): Session => ({ id, in: a, out: b, inManual: false, outManual: false });
const days = (...x: Session[]): Days => ({ [D]: { ...emptyDay(D), sessions: x } });

describe("직접 입력", () => {
  it("자정을 넘긴 퇴근은 다음 날로 계산한다", () => {
    const r = buildSession({}, D, "22:00", "01:30", null, now) as Session;
    expect(r.out! - r.in).toBe(3.5 * 3600e3);
    expect(r.inManual && r.outManual).toBe(true);
  });
  it("바꾸지 않은 시간은 버튼 기록으로 남는다", () => {
    const prev = s(at(D, "09:12") + 34_000, at(D, "18:00"));
    const r = buildSession(days(prev), D, "09:12", "17:00", prev, now) as Session;
    expect(r).toMatchObject({ in: prev.in, inManual: false, outManual: true });
  });
  it("겹치는 시간, 미래 시간, 빈 퇴근을 막는다", () => {
    const d = days(s(at(D, "09:00"), at(D, "12:00")));
    expect(buildSession(d, D, "11:00", "13:00", null, now)).toMatch("겹쳐요");
    expect(buildSession({}, "2026-12-22", "14:00", "16:00", null, now)).toMatch("늦어요");
    expect(buildSession({}, "2026-12-22", "16:00", "", null, now)).toMatch("오지 않은");
    expect(buildSession({}, D, "09:00", "", null, now)).toMatch("퇴근 시간을 입력");
    expect(buildSession(d, D, "12:00", "13:00", null, now)).toBeTypeOf("object");
  });
});

it("여러 번 출근하면 합산하고, 깜빡한 퇴근은 시간을 지어내지 않는다", () => {
  const d = days(s(at(D, "09:00"), at(D, "12:00")), s(at(D, "14:00"), at(D, "18:00"), "b"));
  expect(dayTotal(d[D], now)).toBe(7 * 3600e3);
  const stale = days(s(at(D, "09:00"), null));
  expect(dayTotal(stale[D], now)).toBe(0);
  expect(findOpen(stale)?.date).toBe(D);
  expect(monthStats(d, "2026-12", now)).toEqual({ count: 1, total: 7 * 3600e3, avg: 7 * 3600e3 });
});

it("달력 칸", () => {
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(monthCells("2026-12").indexOf("2026-12-01")).toBe(2); // 화요일
  expect(monthCells("2026-12").filter(Boolean)).toHaveLength(31);
});

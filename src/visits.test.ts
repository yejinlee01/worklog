import { expect, it } from "vitest";
import { at } from "./model";
import { summarize, type Visit } from "./visits";

const v = (date: string, visitor: string, x: Partial<Visit> = {}): Visit => ({ date, visitor, mobile: false, first: false, member: false, ...x });

it("같은 사람은 한 번만 세고 기간 밖 방문은 뺀다", () => {
  const s = summarize([
    v("2026-12-22", "a", { member: true }), v("2026-12-21", "a", { first: true }), v("2026-12-22", "b", { mobile: true }),
    v("2026-12-01", "c", { first: true }), v("2026-11-22", "old"),
  ], at("2026-12-22", "10:00"));
  expect(s).toMatchObject({ today: 2, week: 2, total: 3, fresh: 2, back: 1, mobile: 1, pc: 2, members: 1 });
  expect(s.daily).toHaveLength(30);
  expect(s.daily.at(-2)).toEqual({ date: "2026-12-21", value: 1 });
});

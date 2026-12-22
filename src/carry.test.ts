import { expect, it } from "vitest";
import { arriving, leaving, moveTodos } from "./carry";
import { emptyDay, type Day, type Days, type Todo } from "./model";

const todo = (id: string, done = false, more: Partial<Todo> = {}): Todo => ({ id, text: id, done, ...more });
const book = (init: Record<string, Todo[]>) => {
  const days: Days = Object.fromEntries(Object.entries(init).map(([date, todos]) => [date, { ...emptyDay(date), todos }]));
  const update = (date: string, fn: (d: Day) => Day) => { days[date] = fn(days[date] ?? emptyDay(date)); };
  return { days, update, ids: (date: string) => (days[date]?.todos ?? []).map((t) => t.id) };
};

it("퇴근하면 못 끝낸 할 일만 태그째 다음날로 가고, 취소하면 돌아온다", () => {
  const b = book({ "2026-12-31": [todo("끝", true), todo("남음", false, { tags: ["과제"] })], "2027-01-01": [todo("원래 있던 일")] });
  const undo = moveTodos(leaving(b.days, "2026-12-31", "2026-12-31"), b.update);
  expect(b.ids("2026-12-31")).toEqual(["끝"]);
  expect(b.days["2027-01-01"].todos).toEqual([todo("원래 있던 일"), todo("남음", false, { tags: ["과제"], carried: "2026-12-31" })]);
  undo();
  expect(b.days["2026-12-31"].todos).toEqual([todo("끝", true), todo("남음", false, { tags: ["과제"] })]);
  expect(b.ids("2027-01-01")).toEqual(["원래 있던 일"]);
});
it("자정을 넘겨 퇴근하면 오늘로, 며칠 뒤에 퇴근을 적어도 오늘로 온다", () => {
  const b = book({ "2026-12-18": [todo("a")] });
  expect(leaving(b.days, "2026-12-18", "2026-12-19")[0].to).toBe("2026-12-19");
  expect(leaving(b.days, "2026-12-18", "2026-12-22")[0].to).toBe("2026-12-22");
  expect(leaving(b.days, "2026-12-01", "2026-12-22")).toEqual([]);
});
it("쉬는 날에 남은 넘어온 일은 다음 출근한 날로 따라오고, 직접 적은 일은 그대로 있다", () => {
  const b = book({ "2026-12-19": [todo("넘어온 일", false, { carried: "2026-12-18" }), todo("직접 적은 일")], "2026-12-23": [todo("미리 적은 일")] });
  moveTodos(arriving(b.days, "2026-12-21"), b.update);
  expect(b.days["2026-12-21"].todos).toEqual([todo("넘어온 일", false, { carried: "2026-12-18" })]);
  expect(b.ids("2026-12-19")).toEqual(["직접 적은 일"]);
  expect(b.ids("2026-12-23")).toEqual(["미리 적은 일"]);
});
it("같은 날 다시 출근하면 내일로 넘긴 일을 도로 가져온다", () => {
  const b = book({ "2026-12-22": [todo("a"), todo("b")] });
  moveTodos(leaving(b.days, "2026-12-22", "2026-12-22"), b.update);
  b.update("2026-12-23", (d) => ({ ...d, todos: d.todos.map((t) => (t.id === "b" ? { ...t, done: true } : t)) }));
  moveTodos(arriving(b.days, "2026-12-22"), b.update);
  expect(b.days["2026-12-22"].todos).toEqual([todo("a")]);
  expect(b.ids("2026-12-23")).toEqual(["b"]);
});
it("매일 반복하는 일은 다음날 것이 이미 있으면 넘기지 않는다", () => {
  const b = book({ "2026-12-22": [todo("a", false, { rule: "x" }), todo("b", false, { rule: "y" })], "2026-12-23": [todo("c", false, { rule: "x" })] });
  expect(leaving(b.days, "2026-12-22", "2026-12-22").map((m) => m.before.id)).toEqual(["b"]);
});

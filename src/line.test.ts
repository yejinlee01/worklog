import { expect, it } from "vitest";
import { dday, dueSoon } from "./due";
import { parseLine } from "./line";
import { emptyDay, type Day, type Days, type Todo } from "./model";
import { addTodos, dropTodos, fill, fillDays, plant, ruleText, upcoming, type Rule } from "./repeat";

const W = "2026-12-23"; // 수요일
const p = (s: string, today = W) => parseLine(s, today);

it("한 줄에서 날짜와 태그를 떼어 낸다", () => {
  expect(p("내일 자소서 초안 #자소서")).toEqual({ text: "자소서 초안", date: "2026-12-24", tags: ["자소서"] });
  expect(p("표지 고치기 #포트폴리오 #과제 모레").date).toBe("2026-12-25");
  expect(p("금요일 회의").date).toBe("2026-12-25");
  expect(p("수요일 회의").date).toBe(W);
  expect(p("다음 주 월요일 발표").date).toBe("2026-12-28");
  expect(p("다음주 일요일 발표").date).toBe("2027-01-03");
  expect(p("이번 주 일요일 발표", "2026-12-27").date).toBe("2026-12-27");
  expect(p("12월 30일에 발표").date).toBe("2026-12-30");
  expect(p("1/5 발표").date).toBe("2027-01-05");
});
it("‘까지’와 ‘~’는 마감으로, 나머지는 할 날짜로 본다", () => {
  expect(p("오늘 과제 쓰기 12월 30일까지")).toEqual({ text: "과제 쓰기", date: W, due: "2026-12-30", tags: [] });
  expect(p("과제 쓰기 ~금요일")).toEqual({ text: "과제 쓰기", due: "2026-12-25", tags: [] });
  expect(p("과제 마감 1/3").due).toBe("2027-01-03");
  expect(p("다음 주 금요일 까지 과제").due).toBe("2027-01-01");
});
it("반복할 요일을 알아낸다", () => {
  expect(p("매주 월요일 포트폴리오 정리")).toEqual({ text: "포트폴리오 정리", on: [1], tags: [] });
  for (const s of ["매주 월수금 스쿼트", "매주 월·수·금 스쿼트", "매주 월요일, 수요일, 금요일 스쿼트"]) expect(p(s)).toEqual({ text: "스쿼트", on: [1, 3, 5], tags: [] });
  expect(p("매일 스트레칭").on).toHaveLength(7);
  expect(p("평일마다 영어").on).toEqual([1, 2, 3, 4, 5]);
  expect(p("주말마다 달리기").on).toEqual([0, 6]);
  expect(p("토요일마다 달리기").on).toEqual([6]);
});
it("날짜가 아닌 말은 건드리지 않고, 남는 글이 없으면 그대로 둔다", () => {
  for (const s of ["내일배움카드 신청", "월요일의 책 읽기", "13/40 정도 읽기", "2월 30일 발표", "매주 일 정리", "내일", "#과제", "C# 공부"])
    expect(p(s)).toEqual({ text: s, tags: [] });
});

const todo = (id: string, more: Partial<Todo> = {}): Todo => ({ id, text: id, done: false, ...more });
it("마감까지 남은 날을 세고, 일주일 안의 것만 급한 순서로 모은다", () => {
  expect([dday("2026-12-26", W), dday(W, W), dday("2026-12-21", W), dday("2027-01-02", W)]).toEqual(["D-3", "D-day", "D+2", "D-10"]);
  const days: Days = { [W]: { ...emptyDay(W), todos: [todo("a", { due: "2026-12-30" }), todo("b", { due: "2026-12-20" }), todo("c", { due: "2026-12-31" }), todo("d", { due: W, done: true }), todo("e")] } };
  expect(dueSoon(days, W).map((x) => x.todo.id)).toEqual(["b", "a"]);
});
it("반복은 일주일 치만 한 번씩 만들고, 지운 것은 되살리지 않으며, 그만두면 앞으로의 것만 없앤다", () => {
  const days: Days = {}, update = (date: string, fn: (d: Day) => Day) => { days[date] = fn(days[date] ?? emptyDay(date)); };
  const rule: Rule = { id: "x", text: "스쿼트", tags: ["근력"], on: [1, 3], made: "2026-12-22" };
  const a = plant(rule, W);
  addTodos(a.add, update); addTodos(a.add, update);
  expect(Object.entries(days).map(([d, v]) => [d, v.todos.length])).toEqual([[W, 1], ["2026-12-28", 1]]);
  expect(days[W].todos[0]).toMatchObject({ text: "스쿼트", tags: ["근력"], rule: "x" });
  expect(plant({ ...rule, made: a.made }, W).add).toEqual([]);
  expect(plant({ ...rule, made: a.made }, "2026-12-24").add.map((x) => x.date)).toEqual(["2026-12-30"]);
  expect(plant({ ...rule, made: a.made }, "2027-01-20").add.map((x) => x.date)).toEqual(["2027-01-20", "2027-01-25"]);
  dropTodos(upcoming(days, "x", W), update);
  expect([days[W].todos.length, days["2026-12-28"].todos.length]).toEqual([1, 0]);
  expect([ruleText([1, 3]), ruleText([1]), ruleText([0, 1]), ruleText([0, 1, 2, 3, 4, 5, 6])]).toEqual(["매주 월·수", "매주 월요일", "매주 월·일", "매일"]);
});
it("몇 달 뒤에도 반복이 보이고, 고친 날만 저장되며, 지운 날에는 다시 생기지 않는다", () => {
  const days: Days = {}, update = (date: string, fn: (d: Day) => Day) => { days[date] = fn(days[date] ?? emptyDay(date)); };
  const rule: Rule = { id: "x", text: "포트폴리오 정리", tags: [], on: [1], made: "2026-12-29" };
  const feb = Array.from({ length: 28 }, (_, i) => `2027-02-${String(i + 1).padStart(2, "0")}`);
  const seen = () => Object.values(fillDays(days, [rule], feb, W)).filter((d) => d.todos.length).map((d) => d.date).sort();
  expect(seen()).toEqual(["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"]);
  expect(days).toEqual({});
  const edit = (date: string, fn: (d: Day) => Day) => update(date, (d) => fn(fill(d, [rule])));
  edit("2027-02-08", (d) => ({ ...d, todos: [] }));
  edit("2027-02-15", (d) => ({ ...d, todos: d.todos.map((t) => ({ ...t, done: true })) }));
  expect(seen()).toEqual(["2027-02-01", "2027-02-15", "2027-02-22"]);
  addTodos(plant({ ...rule, made: "2027-02-07" }, "2027-02-08").add, update); // 그날이 와도 지운 것은 그대로
  expect(days["2027-02-08"].todos).toEqual([]);
  expect(fillDays(days, [rule], ["2026-12-21"], W)).toEqual(days); // 지난 날은 채우지 않는다
});

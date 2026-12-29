import { expect, it } from "vitest";
import { analyze } from "./analyze";
import { WORK, WORKOUT } from "./mode";
import { at, emptyDay, toggleTodo, type Days, type Todo } from "./model";
import { clean } from "./store";
import { allTags, cleanTag, collect, mergeOrder, moveTag, planRename, baseTags, usedTags } from "./tags";

const todo = (text: string, done: boolean, tags?: string[]): Todo => ({ id: text, text, done, ...(tags && { tags }) });
const day = (date: string, todos: Todo[], tags: string[] = []): Days => ({ [date]: { ...emptyDay(date), todos, tags } });
const days: Days = {
  ...day("2026-12-05", [todo("표지", true, ["포트폴리오"]), todo("운동복 빨래", true)]),
  ...day("2026-12-02", [todo("도면", true, ["포트폴리오", "졸업"]), todo("인쇄", false, ["포트폴리오"])]),
  ...day("2026-11-20", [todo("독서", true)], ["공부"]),
};

it("태그로 한 일만 최근 날짜부터 모으고, 남은 할 일은 따로 둔다", () => {
  const c = collect(days, "포트폴리오");
  expect(c.done.map((d) => [d.date, d.todos.map((t) => t.text)])).toEqual([["2026-12-05", ["표지"]], ["2026-12-02", ["도면"]]]);
  expect(c.left.map((d) => [d.date, d.todos.map((t) => t.text)])).toEqual([["2026-12-02", ["인쇄"]]]);
  expect(c.count).toBe(2);
});
it("예전에 하루 전체에 단 태그도 잃지 않는다", () => {
  expect(collect(days, "공부").done).toEqual([{ date: "2026-11-20", whole: true, todos: [] }]);
  expect(usedTags(days)).toEqual(["포트폴리오", "공부", "졸업"]);
  expect(clean(days["2026-11-20"])).toEqual(days["2026-11-20"]);
});
it("고를 태그는 기본 태그 뒤에 만든 태그가 겹치지 않게 온다", () => {
  expect(WORK.tags).toEqual(["포트폴리오", "자소서", "과제", "개인"]);
  expect(WORKOUT.tags).toEqual(["근력", "유산소"]);
  expect(allTags(days, WORK)).toEqual([...WORK.tags, "공부", "졸업"]);
  expect(cleanTag("  #졸업 ")).toBe("졸업");
});
it("기본 태그든 만든 태그든 지우면 목록에서 빠지고, 붙인 기록은 남는다", () => {
  expect(allTags(days, WORK, ["자소서", "포트폴리오", "졸업"])).toEqual(["과제", "개인", "공부"]);
  expect(usedTags(days)).toContain("포트폴리오");
  expect(allTags({}, WORKOUT, WORKOUT.tags)).toEqual([]);
});
it("태그별 작업한 날은 끝낸 일의 태그로 센다", () => {
  const a = analyze({ ...days, ...day("2026-12-07", [todo("제출", false, ["졸업"])]) }, "2026-12", at("2026-12-10", "12:00"));
  expect(a.tags.map((t) => [t.label, t.value])).toEqual([["포트폴리오", 2], ["졸업", 1]]);
});
it("태그 화면에서 체크하면 태그를 지닌 채 한 일로 옮겨지고, 다시 누르면 돌아온다", () => {
  const d = toggleTodo(days["2026-12-02"], "인쇄"), next = { ...days, "2026-12-02": d };
  expect(collect(next, "포트폴리오").left).toEqual([]);
  expect(collect(next, "포트폴리오").count).toBe(3);
  expect(collect({ ...days, "2026-12-02": toggleTodo(d, "인쇄") }, "포트폴리오").left).toHaveLength(1);
  expect(toggleTodo(d, "없는 id")).toBe(d);
});
it("정한 순서대로 놓고, 새 태그는 뒤에, 지운 태그는 제자리에 둔다", () => {
  expect(moveTag(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  expect(moveTag(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  expect(allTags(days, WORK, ["자소서"], ["졸업", "자소서", "개인"])).toEqual(["졸업", "개인", "포트폴리오", "과제", "공부"]);
  expect(usedTags(days, ["졸업", "없는 태그"])).toEqual(["졸업", "포트폴리오", "공부"]);
  // 태그 화면에서는 쓴 태그만 보인다. 나머지 자리는 그대로다.
  const order = mergeOrder(days, WORK, [], ["졸업", "공부", "포트폴리오"]);
  expect(order).toEqual(["졸업", "자소서", "과제", "개인", "공부", "포트폴리오"]);
  expect(usedTags(days, order)).toEqual(["졸업", "공부", "포트폴리오"]);
});
it("이름을 바꾸면 기록, 반복, 순서에 모두 적용되고 그대로 되돌릴 수 있다", () => {
  const rule = { id: "r", text: "정리", tags: ["포트폴리오"], on: [1], made: "2026-12-01" };
  const s = { hidden: ["작품"], order: ["졸업", "포트폴리오"], names: {}, rules: [rule], projects: [{ id: "p", tag: "포트폴리오", name: "A", pages: 8, at: 1 }, { id: "q", tag: "졸업", name: "B", pages: 0, at: 2 }], wants: [{ id: "w", tag: "포트폴리오", project: "p", text: "여백", at: 1 }] };
  const p = planRename(days, WORK, s, "포트폴리오", "작품");
  expect(p.next).toEqual({ hidden: [], order: ["졸업", "작품"], names: { 포트폴리오: "작품" }, rules: [{ ...rule, tags: ["작품"] }],
    projects: { p: { ...s.projects[0], tag: "작품" } }, wants: { w: { ...s.wants[0], tag: "작품" } } });
  expect(p.prev).toEqual({ hidden: ["작품"], order: s.order, names: { 포트폴리오: "포트폴리오" }, rules: [rule], projects: { p: s.projects[0] }, wants: { w: s.wants[0] } });
  expect(p.dates).toEqual(["2026-12-02", "2026-12-05"]);
  const next = { ...days, ...Object.fromEntries(p.dates.map((d) => [d, p.rename(days[d])])) };
  expect(usedTags(next)).toEqual(["작품", "공부", "졸업"]);
  expect(Object.fromEntries(Object.values(next).map((d) => [d.date, p.restore(d)]))).toEqual(days);
  // 기본 태그는 한 번도 안 썼어도 제자리에서 이름만 바뀌고, 다시 바꿀 수 있다
  expect(allTags({}, { tags: baseTags(WORK, p.next.names!) })).toEqual(["작품", "자소서", "과제", "개인"]);
  expect(planRename(next, WORK, { ...s, hidden: [], order: ["졸업", "작품"], names: p.next.names! }, "작품", "포폴").next.names).toEqual({ 포트폴리오: "포폴" });
});
it("하루 전체에 단 예전 태그와 직접 만든 태그도 이름을 바꾼다", () => {
  const p = planRename(days, WORK, { hidden: [], order: [], names: {}, rules: [], projects: [], wants: [] }, "공부", "독서");
  expect(p.next).toEqual({});
  expect(p.rename(days["2026-11-20"]).tags).toEqual(["독서"]);
});
it("태그 이름을 바꾸면 종이 색도 따라가고 되돌아온다", () => {
  const p = planRename({}, WORK, { hidden: [], order: [], names: {}, rules: [], projects: [], wants: [], colors: { "#개인": "yellow" } }, "개인", "생활");
  expect(p.next.colors).toEqual({ "#개인": null, "#생활": "yellow" });
  expect(p.prev.colors).toEqual({ "#개인": "yellow", "#생활": null });
});

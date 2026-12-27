import { expect, it } from "vitest";
import { emptyDay, type Days } from "./model";
import { patch, waiting, type Want } from "./projects";
import { viewTags } from "./tags";

const wants: Want[] = [{ id: "a", tag: "포트폴리오", text: "여백", at: 1 }, { id: "b", tag: "포트폴리오", text: "표지", at: 2 }];
it("체크해서 날짜별 기록에 들어간 것은 할 일에서 빠지고, 기록을 지우면 돌아온다", () => {
  const days: Days = { "2026-12-27": { ...emptyDay("2026-12-27"), todos: [{ id: "a", text: "여백", done: true, tags: ["포트폴리오"] }] } };
  expect(waiting(wants, days).map((w) => w.id)).toEqual(["b"]);
  expect(waiting(wants, {}).map((w) => w.id)).toEqual(["a", "b"]);
});
it("바꾼 것만 고치고 null은 지운다", () => {
  expect(patch(wants, { a: null }).map((w) => w.id)).toEqual(["b"]);
  expect(patch(wants, { a: { ...wants[0], text: "새 글" } }).find((w) => w.id === "a")!.text).toBe("새 글");
  expect(patch(wants)).toEqual(wants);
});
it("아직 안 쓴 태그도 태그 화면에서 고를 수 있다", () => {
  expect(viewTags({}, ["과제"], [{ tag: "졸업" }], ["포트폴리오", "과제"])).toEqual(["과제", "졸업", "포트폴리오"]);
});

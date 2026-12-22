import { expect, it } from "vitest";
import { clean } from "./store";

it("예전 메모와 링크는 한 일로 옮긴다", () => {
  const d = clean({ date: "2026-12-22", note: "표지 정리\n\n자소서 고침 ", links: ["https://a.kr/"], todos: [{ id: "1", text: "남은 일", done: false }] });
  expect(d.todos.map((t) => [t.text, t.done])).toEqual([["남은 일", false], ["표지 정리", true], ["자소서 고침", true], ["https://a.kr/", true]]);
  expect("note" in d || "links" in d).toBe(false);
  expect(clean(d)).toEqual(d);
});

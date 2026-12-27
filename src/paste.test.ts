import { expect, it } from "vitest";
import { splitLines } from "./paste";

it("줄마다 나누고 빈 줄, 구분선, 목록 기호를 뺀다", () => {
  expect(splitLines("- 표지 여백 줄이기\r\n\r\n• 본문 글씨\n1. 목업 교체\n2) 표 정리\n- [ ] 색 맞추기\n---\n  ☐PDF 내보내기  ")).toEqual(
    ["표지 여백 줄이기", "본문 글씨", "목업 교체", "표 정리", "색 맞추기", "PDF 내보내기"]);
});
it("숫자나 기호로 시작하는 본문은 그대로 둔다", () => {
  expect(splitLines("3.5배 키우기\n2026 연도 고치기\n-5도 돌리기\n(가안) 정리")).toEqual(["3.5배 키우기", "2026 연도 고치기", "-5도 돌리기", "(가안) 정리"]);
});
it("파워포인트의 줄바꿈도 나눈다", () => {
  expect(splitLines("제목 키우기\v여백 줄이기")).toEqual(["제목 키우기", "여백 줄이기"]);
});

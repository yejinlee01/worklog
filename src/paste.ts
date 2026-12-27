import type { ClipboardEvent } from "react";

const MARK = /^(?:[-*–—]\s+|[•·‣▪◦●○■□☐☑✓✔]\s*|\[[ xX]?\]\s*|\(?\d{1,3}[.)]\s+)+/;

/** 여러 줄로 된 글을 한 줄에 하나씩 나눈다. 빈 줄과 구분선은 빼고, 줄 앞의 목록 기호와 번호는 뗀다. */
export const splitLines = (text: string) =>
  text.split(/\r\n|[\r\n\u2028\u2029]/).map((s) => s.trim().replace(MARK, "").trim().slice(0, 200)).filter((s) => /[\p{L}\p{N}]/u.test(s));

/** 한 줄 입력칸은 줄바꿈을 버리므로, 여러 줄을 붙여 넣으면 가로채서 나눈다. 적던 글은 앞뒤 줄에 이어 붙인다. */
export const onPasteLines = (add: (lines: string[]) => void) => (e: ClipboardEvent<HTMLInputElement>) => {
  const { value, selectionStart, selectionEnd } = e.currentTarget;
  const pasted = e.clipboardData.getData("text/plain");
  if (splitLines(pasted).length < 2) return;
  e.preventDefault();
  add(splitLines(value.slice(0, selectionStart ?? value.length) + pasted.trim() + value.slice(selectionEnd ?? value.length)));
};

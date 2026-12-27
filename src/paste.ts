const MARK = /^(?:[-*–—]\s+|[•·‣▪◦●○■□☐☑✓✔]\s*|\[[ xX]?\]\s*|\(?\d{1,3}[.)]\s+)+/;
export const BREAK = /\r\n|[\r\n\v\f\u0085\u2028\u2029]/; // \v는 파워포인트와 워드의 줄바꿈

/** 여러 줄로 된 글을 한 줄에 하나씩 나눈다. 빈 줄과 구분선은 빼고, 줄 앞의 목록 기호와 번호는 뗀다. */
export const splitLines = (text: string) =>
  text.split(BREAK).map((s) => s.trim().replace(MARK, "").trim().slice(0, 200)).filter((s) => /[\p{L}\p{N}]/u.test(s));

const BLOCK = "p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote, pre";
/** 글자만 복사한 내용에 줄바꿈이 없으면, 함께 온 서식(HTML)에서 줄을 찾는다. */
export const pastedText = (data: DataTransfer) => {
  const plain = data.getData("text/plain"), html = data.getData("text/html");
  if (!html || splitLines(plain).length > 1) return plain;
  const { body } = new DOMParser().parseFromString(html.replace(/\s+/g, " "), "text/html");
  body.querySelectorAll("style, script").forEach((el) => el.remove());
  body.querySelectorAll("br").forEach((el) => el.replaceWith("\n"));
  body.querySelectorAll(BLOCK).forEach((el) => { el.prepend("\n"); el.append("\n"); });
  const rich = body.textContent ?? "";
  return splitLines(rich).length > 1 ? rich : plain;
};

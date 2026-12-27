import { BREAK, pastedText, splitLines } from "./paste";

/**
 * 할 일 입력칸. Enter를 누르면 추가하고, 여러 줄이 들어오면 줄마다 나눈다.
 * input은 줄바꿈을 버리기 때문에 textarea를 쓴다. 그래야 휴대폰 키보드의 클립보드 추천으로 넣은 줄도 나눌 수 있다.
 */
export default function LineInput({ id, label, placeholder, value, autoFocus, onChange, onLines }: {
  id?: string; label: string; placeholder: string; value: string; autoFocus?: boolean; onChange: (text: string) => void; onLines: (lines: string[]) => void;
}) {
  return (
    <textarea id={id} rows={1} className="lineinput" autoFocus={autoFocus} aria-label={label} placeholder={placeholder} enterKeyHint="done" value={value}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.currentTarget.form?.requestSubmit();
      }}
      onChange={(e) => {
        const el = e.currentTarget, text = el.value;
        if (!BREAK.test(text)) return onChange(text);
        const lines = splitLines(text);
        if (lines.length > 1) return onLines(lines);
        onChange(text.split(BREAK).join(" ").trim());
        // 한글을 조합하던 중에 누른 Enter는 줄바꿈으로 들어온다
        if ((e.nativeEvent as InputEvent).inputType === "insertLineBreak") requestAnimationFrame(() => el.form?.requestSubmit());
      }}
      onPaste={(e) => {
        const { selectionStart: a, selectionEnd: b } = e.currentTarget;
        const pasted = pastedText(e.clipboardData);
        if (splitLines(pasted).length < 2) return;
        e.preventDefault();
        onLines(splitLines(value.slice(0, a) + pasted.trim() + value.slice(b)));
      }} />
  );
}

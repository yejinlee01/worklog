import { useEffect, useRef, useState } from "react";
import LineInput from "./LineInput";

/** 적어 둔 할 일을 고치거나 지운다. Enter로 저장하고 Esc로 그만둔다. focus가 있으면 열자마자 글 끝에서 이어 쓴다. */
export default function Fix({ text: old, focus = false, onSave, onCancel, onRemove }: {
  text: string; focus?: boolean; onSave: (text: string) => void; onCancel: () => void; onRemove?: () => void;
}) {
  const [text, setText] = useState(old);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (focus) form.current?.querySelector("textarea")?.setSelectionRange(old.length, old.length); }, []); // 열릴 때 한 번
  return (
    <form className="fix" ref={form} onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSave(text.trim().slice(0, 200)); }}
      onKeyDown={(e) => { if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.stopPropagation(); onCancel(); } }}>
      <LineInput label="할 일 고치기" placeholder={old} value={text} autoFocus={focus} onChange={setText} onLines={(lines) => setText(lines.join(" "))} />
      <div className="actions">
        {onRemove && <button type="button" className="text danger" onClick={onRemove}>삭제</button>}
        <button type="button" className="text" onClick={onCancel}>취소</button>
        <button className="text save">저장</button>
      </div>
    </form>
  );
}

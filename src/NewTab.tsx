import { useState } from "react";
import { useMode } from "./mode";
import { NoteIcon, TodoIcon } from "./Note";

/** 할 일을 담는 태그나 줄글 메모를 새로 만든다. 만들 수 없으면 onTag가 까닭을 돌려준다. */
export default function NewTab({ onTag, onNote, onClose }: { onTag: (name: string) => string; onNote: (name: string) => void; onClose: () => void }) {
  const mode = useMode();
  const [kind, setKind] = useState<"note" | "todo">("note");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <form className="newtab" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }} onSubmit={(e) => {
      e.preventDefault();
      if (kind === "note") return onNote(name.trim() || "메모");
      setError(onTag(name));
    }}>
      <h2>새로 만들기</h2>
      <div className="kinds" role="group" aria-label="무엇을 담을까요?">
        <button type="button" aria-pressed={kind === "note"} onClick={() => { setKind("note"); setError(""); }}><NoteIcon />메모</button>
        <button type="button" aria-pressed={kind === "todo"} onClick={() => { setKind("todo"); setError(""); }}><TodoIcon />{mode.todo}</button>
      </div>
      <input autoFocus aria-label="이름" aria-invalid={!!error} placeholder={kind === "note" ? "메모 이름" : `${mode.tagTab} 이름`} maxLength={20} enterKeyHint="done" value={name}
        onChange={(e) => { setName(e.target.value); setError(""); }} />
      {error && <p className="err" role="alert">{error}</p>}
      <div className="actions"><button type="button" className="text" onClick={onClose}>취소</button><button className="solid">만들기</button></div>
    </form>
  );
}

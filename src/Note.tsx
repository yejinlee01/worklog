import { useEffect, useRef, useState } from "react";
import type { Note } from "./projects";

const WAIT = 600;

export const NoteIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 10h7M8.5 14h4" /></svg>;
export const TodoIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>;

/** 줄글로 적는 메모. 저장 버튼 없이 잠시 멈추거나 자리를 뜨면 저장한다. */
export default function NoteText({ note, focus, onSave }: { note: Note; focus?: boolean; onSave: (text: string) => void }) {
  const [text, setText] = useState(note.text);
  const draft = useRef<string | null>(null); // 아직 저장하지 않은 글
  const timer = useRef(0);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = useRef(() => {
    clearTimeout(timer.current);
    if (draft.current === null) return;
    const last = draft.current;
    draft.current = null;
    save.current(last);
  }).current;
  // 다른 기기에서 고친 글은 내가 적는 중이 아닐 때만 받는다
  useEffect(() => { if (draft.current === null) setText(note.text); }, [note.text]);
  useEffect(() => {
    addEventListener("pagehide", flush);
    return () => { removeEventListener("pagehide", flush); flush(); };
  }, [flush]);
  return (
    <textarea className="notetext" data-saved="" aria-label={`${note.name} 내용`} placeholder="떠오르는 것을 적어요" maxLength={20_000} autoFocus={focus} value={text} onBlur={flush}
      onChange={(e) => {
        setText(e.target.value);
        draft.current = e.target.value;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, WAIT);
      }} />
  );
}

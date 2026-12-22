import { useState } from "react";
import { useMode } from "./mode";
import { cleanTag } from "./tags";

/** 태그를 켜고 끄거나 새로 만든다. */
export default function TagPicker({ id, label, all, value, onChange }: {
  id: string; label: string; all: string[]; value: string[]; onChange: (tags: string[]) => void;
}) {
  const mode = useMode();
  const [text, setText] = useState("");
  const toggle = (t: string) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  return (
    <div className="picker" role="group" aria-label={label}>
      <div className="tags">
        {[...new Set([...all, ...value])].map((t) => <button key={t} type="button" aria-pressed={value.includes(t)} onClick={() => toggle(t)}>{t}</button>)}
      </div>
      <form className="inline" onSubmit={(e) => {
        e.preventDefault();
        const t = cleanTag(text);
        if (t && !value.includes(t)) toggle(t);
        setText("");
      }}>
        <input id={id} aria-label={mode.tagPlaceholder} placeholder={mode.tagPlaceholder} maxLength={20} enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="text">만들기</button>
      </form>
    </div>
  );
}

import { useState } from "react";
import { useMode } from "./mode";
import { cleanTag } from "./tags";

/** 태그를 켜고 끄거나, 새로 만들거나, 목록에서 지운다. */
export default function TagPicker({ id, label, all, value, onChange, onCreate, onRemove }: {
  id: string; label: string; all: string[]; value: string[];
  onChange: (tags: string[]) => void; onCreate: (tag: string) => void; onRemove: (tag: string) => void;
}) {
  const mode = useMode();
  const [text, setText] = useState("");
  const [removing, setRemoving] = useState(false);
  const toggle = (t: string) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  return (
    <div className="picker" role="group" aria-label={label}>
      <div className="tags">
        {removing
          ? all.map((t) => <button key={t} type="button" aria-label={`${t} 지우기`} onClick={() => onRemove(t)}>{t}<Cross /></button>)
          : [...new Set([...all, ...value])].map((t) => <button key={t} type="button" aria-pressed={value.includes(t)} onClick={() => toggle(t)}>{t}</button>)}
        {(all.length > 0 || removing) && <button type="button" className="text" onClick={() => setRemoving(!removing)}>{removing ? "완료" : `${mode.tagTab} 지우기`}</button>}
      </div>
      {!removing && <form className="inline" onSubmit={(e) => {
        e.preventDefault();
        const t = cleanTag(text);
        if (t) onCreate(t);
        if (t && !value.includes(t)) toggle(t);
        setText("");
      }}>
        <input id={id} aria-label={mode.tagPlaceholder} placeholder={mode.tagPlaceholder} maxLength={20} enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="text">만들기</button>
      </form>}
    </div>
  );
}

const Cross = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
);

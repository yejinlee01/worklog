import { useState } from "react";
import { useMode } from "./mode";
import TagOrder, { type Rename } from "./TagOrder";
import { cleanTag } from "./tags";

/** 태그를 켜고 끄거나, 새로 만든다. 편집을 누르면 이름과 순서를 바꾸거나 목록에서 지운다. */
export default function TagPicker({ id, label, all, value, onChange, onCreate, onRemove, onOrder, onRename }: {
  id: string; label: string; all: string[]; value: string[];
  onChange: (tags: string[]) => void; onCreate: (tag: string) => void; onRemove: (tag: string) => void; onOrder: (tags: string[]) => Promise<void>; onRename: Rename;
}) {
  const mode = useMode();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const toggle = (t: string) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  return (
    <div className="picker" role="group" aria-label={label}>
      {editing && <TagOrder tags={all} onOrder={onOrder} onRename={onRename} onRemove={onRemove} />}
      <div className="tags">
        {!editing && [...new Set([...all, ...value])].map((t) => <button key={t} type="button" aria-pressed={value.includes(t)} onClick={() => toggle(t)}>{t}</button>)}
        {(all.length > 0 || editing) && <button type="button" className="text" onClick={() => setEditing(!editing)}>{editing ? "편집 끝내기" : `${mode.tagTab} 편집`}</button>}
      </div>
      {!editing && <form className="inline" onSubmit={(e) => {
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

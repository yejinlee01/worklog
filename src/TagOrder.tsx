import { useEffect, useRef, useState } from "react";
import { useMode } from "./mode";
import { cleanTag, moveTag } from "./tags";

const ROW = 48; // style.css의 .order li 높이와 같다

/** 바꿀 수 없으면 까닭을, 바꿨으면 빈 글자를 돌려준다. */
export type Rename = (from: string, to: string) => string;

/** 태그나 프로젝트의 차례를 바꾼다. onRename이 있으면 이름을 눌러 바꾸고, 손잡이로 끌거나 화살표 키로 옮긴다. onRemove가 있으면 지울 수도 있다. */
export default function TagOrder({ tags, noun, label = (t) => t, onOrder, onRename, onRemove }: {
  tags: string[];
  /** 읽어 줄 종류 이름. 없으면 태그 */
  noun?: string;
  /** tags가 id일 때 보여 줄 이름 */
  label?: (tag: string) => string;
  onOrder: (tags: string[]) => Promise<void>; onRename?: Rename; onRemove?: (tag: string) => void;
}) {
  const mode = useMode();
  const [list, setList] = useState(tags); // 저장된 차례가 돌아올 때까지 옮긴 모습을 지킨다
  const [drag, setDrag] = useState<{ from: number; y: number; dy: number } | null>(null);
  const [edit, setEdit] = useState<{ tag: string; text: string; error: string } | null>(null);
  const root = useRef<HTMLUListElement>(null);
  const focus = useRef<string | null>(null);
  const key = JSON.stringify(tags);
  useEffect(() => { setList(tags); setDrag(null); }, [key]);
  useEffect(() => {
    if (focus.current === null) return;
    root.current?.querySelectorAll<HTMLElement>(".grip")[list.indexOf(focus.current)]?.focus();
    focus.current = null;
  }, [list]);

  const clamp = (n: number) => Math.max(0, Math.min(list.length - 1, n));
  const to = drag ? clamp(drag.from + Math.round(drag.dy / ROW)) : 0;
  const move = (from: number, next: number) => {
    if (from === next) return;
    const moved = moveTag(list, from, next);
    setList(moved);
    onOrder(moved).catch(() => setList(tags));
  };
  const finish = (name: string) => {
    setEdit(null);
    requestAnimationFrame(() => [...(root.current?.querySelectorAll<HTMLElement>(".name") ?? [])].find((el) => el.textContent === name)?.focus());
  };
  const save = () => {
    if (!edit || !onRename) return;
    const error = onRename(edit.tag, edit.text);
    if (error) return setEdit({ ...edit, error });
    const name = cleanTag(edit.text);
    setList(list.map((t) => (t === edit.tag ? name : t)));
    finish(name);
  };
  const shift = (i: number) => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${Math.max(-i * ROW, Math.min((list.length - 1 - i) * ROW, drag.dy))}px)` };
    const by = i > drag.from && i <= to ? -ROW : i < drag.from && i >= to ? ROW : 0;
    return { transform: `translateY(${by}px)`, transition: "transform .15s ease-out" };
  };

  return (
    <>
      <p className="hint">{onRename ? "이름을 누르면 고칠 수 있고, 손잡이를 끌면 순서가 바뀌어요." : "손잡이를 끌면 순서가 바뀌어요."}</p>
      <ul className="order" ref={root}>
        {list.map((t, i) => (
          <li key={t} className={drag?.from === i ? "held" : undefined} style={shift(i)}>
            {edit?.tag === t ? (
              <form className="inline" onSubmit={(e) => { e.preventDefault(); save(); }}
                onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); finish(t); } }}>
                <input autoFocus aria-label={`${t} 새 이름`} aria-invalid={!!edit.error} aria-describedby={edit.error ? "rename-error" : undefined} maxLength={20} enterKeyHint="done"
                  value={edit.text} onChange={(e) => setEdit({ tag: t, text: e.target.value, error: "" })} />
                <button className="text">저장</button>
                <button type="button" className="text" onClick={() => finish(t)}>취소</button>
                {edit.error && <p className="err" id="rename-error" role="alert">{edit.error}</p>}
              </form>
            ) : <>
            {!onRename ? <span className="name">{label(t)}</span> : <button type="button" className="name" aria-description="누르면 이름을 바꿔요" onClick={() => setEdit({ tag: t, text: t, error: "" })}>{t}</button>}
            {onRemove && <button type="button" className="text" aria-label={`${t} 지우기`} onClick={() => onRemove(t)}>지우기</button>}
            <button type="button" className="grip" aria-label={`${label(t)} ${noun ?? mode.tagTab} 옮기기, ${list.length}개 중 ${i + 1}번째`} aria-description="위아래 화살표 키로 옮겨요"
              onPointerDown={(e) => { if (e.button || drag) return; e.currentTarget.setPointerCapture(e.pointerId); setEdit(null); setDrag({ from: i, y: e.clientY, dy: 0 }); }}
              onPointerMove={(e) => { const y = e.clientY; setDrag((d) => d && { ...d, dy: y - d.y }); }}
              onPointerUp={() => { if (drag) move(drag.from, to); setDrag(null); }}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                e.preventDefault();
                const next = clamp(i + (e.key === "ArrowUp" ? -1 : 1));
                if (next !== i) { focus.current = t; move(i, next); }
              }}>
              <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h12M4 13h12" /></svg>
            </button>
            </>}
          </li>
        ))}
      </ul>
    </>
  );
}

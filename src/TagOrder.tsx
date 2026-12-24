import { useEffect, useRef, useState } from "react";
import { useMode } from "./mode";
import { moveTag } from "./tags";

const ROW = 48; // style.css의 .order li 높이와 같다

/** 태그를 손잡이로 끌거나 화살표 키로 옮긴다. onRemove가 있으면 지울 수도 있다. */
export default function TagOrder({ tags, onOrder, onRemove }: {
  tags: string[]; onOrder: (tags: string[]) => Promise<void>; onRemove?: (tag: string) => void;
}) {
  const mode = useMode();
  const [list, setList] = useState(tags); // 저장된 차례가 돌아올 때까지 옮긴 모습을 지킨다
  const [drag, setDrag] = useState<{ from: number; y: number; dy: number } | null>(null);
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
  const shift = (i: number) => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${Math.max(-i * ROW, Math.min((list.length - 1 - i) * ROW, drag.dy))}px)` };
    const by = i > drag.from && i <= to ? -ROW : i < drag.from && i >= to ? ROW : 0;
    return { transform: `translateY(${by}px)`, transition: "transform .15s ease-out" };
  };

  return (
    <>
      <p className="hint">손잡이를 끌어서 순서를 바꿔요.</p>
      <ul className="order" ref={root}>
        {list.map((t, i) => (
          <li key={t} className={drag?.from === i ? "held" : undefined} style={shift(i)}>
            <span>{t}</span>
            {onRemove && <button type="button" className="text" aria-label={`${t} 지우기`} onClick={() => onRemove(t)}>지우기</button>}
            <button type="button" className="grip" aria-label={`${t} ${mode.tagTab} 옮기기, ${list.length}개 중 ${i + 1}번째`} aria-description="위아래 화살표 키로 옮겨요"
              onPointerDown={(e) => { if (e.button || drag) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ from: i, y: e.clientY, dy: 0 }); }}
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
          </li>
        ))}
      </ul>
    </>
  );
}

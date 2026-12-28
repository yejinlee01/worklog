import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

const LINGER = 500; // 가로줄이 그어지는 것을 보여 준 뒤 한 일로 옮긴다

/** 체크박스를 눌러야만 체크된다. 체크하면 가로줄이 그어지고 회색이 된다. 글을 누르면 고치는 칸이 열린다. */
export default function Check({ id, text, checked, onChange, open, onEdit, children }: {
  id: string; text: string; checked: boolean; onChange: () => void; /** 고치는 칸이 열려 있는지 */ open?: boolean; /** 없으면 글을 눌러도 고칠 수 없다 */ onEdit?: () => void; /** 글 아래 작은 설명 */ children?: ReactNode;
}) {
  const [striking, setStriking] = useState(false);
  const pending = useRef<(() => void) | null>(null), timer = useRef(0);
  const settle = () => {
    clearTimeout(timer.current);
    const run = pending.current;
    pending.current = null;
    run?.();
  };
  // 기다리는 사이에 화면을 옮기거나 앱을 내려도 체크한 것은 남긴다
  useEffect(() => {
    document.addEventListener("visibilitychange", settle);
    return () => { document.removeEventListener("visibilitychange", settle); settle(); };
  }, []);
  const press = () => {
    if (checked) return onChange();
    if (pending.current) { clearTimeout(timer.current); pending.current = null; setStriking(false); return; } // 곧바로 다시 누르면 없던 일로 한다
    setStriking(true);
    pending.current = () => { setStriking(false); onChange(); };
    timer.current = window.setTimeout(() => flushSync(settle), LINGER); // 화면을 먼저 바꿔야 옮겨 간 자리에 초점을 둘 수 있다
  };
  return (
    <div className={`todo${checked || striking ? " done" : ""}${striking ? " striking" : ""}`}>
      <label><input id={id} type="checkbox" checked={checked || striking} onChange={press} aria-labelledby={`${id}-text`} /></label>
      {onEdit ? <button type="button" id={`${id}-text`} title="눌러서 고치기" aria-expanded={open} onClick={onEdit}><span className="what">{text}</span>{children}</button>
        : <p id={`${id}-text`}><span className="what">{text}</span>{children}</p>}
    </div>
  );
}

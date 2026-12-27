import type { ReactNode } from "react";

/** 체크박스를 눌러야만 체크된다. 글을 누르면 고치는 칸이 열린다. */
export default function Check({ id, checked, onChange, open, onEdit, children }: {
  id: string; checked: boolean; onChange: () => void; /** 고치는 칸이 열려 있는지 */ open: boolean; onEdit: () => void; children: ReactNode;
}) {
  return (
    <div className="todo">
      <label><input id={id} type="checkbox" checked={checked} onChange={onChange} aria-labelledby={`${id}-text`} /></label>
      <button type="button" id={`${id}-text`} title="눌러서 고치기" aria-expanded={open} onClick={onEdit}>{children}</button>
    </div>
  );
}

import type { ReactNode } from "react";

/** 체크박스를 눌러야만 체크된다. 글을 눌러도 바뀌지 않게 label은 체크박스만 감싼다. */
export default function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <div className="todo">
      <label><input id={id} type="checkbox" checked={checked} onChange={onChange} aria-labelledby={`${id}-text`} /></label>
      <span id={`${id}-text`}>{children}</span>
    </div>
  );
}

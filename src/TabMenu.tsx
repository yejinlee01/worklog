import { useState } from "react";
import { desk } from "./desk";
import { PAPERS, type Paper } from "./projects";

/** 작은 창의 … 메뉴. 종이 색, 이름, 끝낸 일 숨기기, 지우기를 모아 둔다. */
export default function TabMenu({ name, paper, onPaper, onRename, hiding, onHiding, onRemove, onClose }: {
  name: string; paper: string; onPaper: (p: Paper) => void; /** 바꿀 수 없으면 까닭을 돌려준다 */ onRename?: (name: string) => string;
  hiding?: boolean; onHiding?: () => void; onRemove?: () => void; onClose: () => void;
}) {
  const [text, setText] = useState(name);
  const [error, setError] = useState("");
  return (
    <div className="tabmenu" role="group" aria-label={`${name} 설정`} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="papers" role="group" aria-label="종이 색">
        {PAPERS.map((p, i) => <button key={p.key} data-paper={p.key} aria-label={p.name} title={p.name} aria-pressed={p.key === paper} autoFocus={!i} onClick={() => onPaper(p.key)} />)}
      </div>
      {onRename && (
        <form className="inline" onSubmit={(e) => { e.preventDefault(); const why = onRename(text); if (why) setError(why); else onClose(); }}>
          <input aria-label="이름" aria-invalid={!!error} maxLength={20} enterKeyHint="done" value={text} onChange={(e) => { setText(e.target.value); setError(""); }} />
          <button className="text">이름 바꾸기</button>
        </form>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <div className="actions">
        {onRemove && <button className="text danger" onClick={onRemove}>지우기</button>}
        {onHiding && <button className="text" onClick={onHiding}>{hiding ? "끝낸 일 보이기" : "끝낸 일 숨기기"}</button>}
        <button className="text" onClick={onClose}>닫기</button>
      </div>
      {desk?.version && <small>위젯 {desk.version}</small>}
    </div>
  );
}

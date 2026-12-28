import { useState } from "react";
import Check from "./Check";
import { finisher } from "./finish";
import LineInput from "./LineInput";
import { useMode } from "./mode";
import { toggleTodo, type Day, type Days, type Todo } from "./model";
import { byAge, waiting, type Project, type Want } from "./projects";
import { tagsOf, type TagChange } from "./tags";

const KEY = "worklog.mini";
type Page = { key: string; name: string; tag?: string; project?: string };

/** 작은 창에 띄우는 할 일. 오늘 할 일과 프로젝트를 골라 보고, 체크하고, 적는다. 끝낸 것은 그날 동안 아래에 남는다. */
export default function Mini({ days, date, tags, projects, wants, update, updateDay, saveTags }: {
  days: Days; /** 오늘. 자정을 넘겨 작업 중이면 출근한 날이다. */ date: string; tags: string[]; projects: Project[]; wants: Want[];
  update: (date: string, fn: (d: Day) => Day) => void; /** 반복으로 생긴 할 일까지 다루는 update */ updateDay: (date: string, fn: (d: Day) => Day) => void;
  saveTags: (change: TagChange) => void;
}) {
  const mode = useMode();
  const [picked, setPicked] = useState(() => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } });
  const [text, setText] = useState("");
  const known = new Set(projects.map((p) => p.id));
  const projectOf = (x: { project?: string }) => (x.project && known.has(x.project) ? x.project : undefined);
  const open = byAge(waiting(wants, days)), todos = days[date]?.todos ?? [];
  const names = [...new Set([...tags, ...projects.map((p) => p.tag), ...open.map((w) => w.tag)])];
  const pages: Page[] = [{ key: "today", name: "오늘" }, ...names.flatMap((tag) => [
    ...byAge(projects.filter((p) => p.tag === tag)).map((p) => ({ key: p.id, name: p.name, tag, project: p.id })),
    ...(open.some((w) => w.tag === tag && !projectOf(w)) || picked === `#${tag}` ? [{ key: `#${tag}`, name: tag, tag }] : []),
  ])];
  const page = pages.find((p) => p.key === picked) ?? pages[0];
  const { finish, toggle } = finisher({ wants, doneOn: date, update, saveTags });

  const inPage = (t: Todo) => !page.tag || (tagsOf(t).includes(page.tag) && projectOf(t) === page.project);
  const rows = [
    ...(page.tag ? open.filter((w) => w.tag === page.tag && projectOf(w) === page.project).map((w) => ({ id: w.id, text: w.text, done: false, press: () => { finish(w); } })) : []),
    ...[...todos].sort((a, b) => Number(a.done) - Number(b.done)).filter(inPage).map((t) => ({
      id: t.id, text: t.text, done: t.done, press: () => { if (page.tag) toggle(date, t); else updateDay(date, (d) => toggleTodo(d, t.id)); },
    })),
  ];
  const add = (lines: string[]) => {
    const { tag, project } = page, now = Date.now();
    if (!tag) updateDay(date, (d) => ({ ...d, todos: [...d.todos, ...lines.map((text) => ({ id: crypto.randomUUID(), text, done: false }))] }));
    else saveTags({ wants: Object.fromEntries(lines.map((text, i) => {
      const w: Want = { id: crypto.randomUUID(), tag, text, at: now + i, ...(project && { project }) };
      return [w.id, w];
    })) });
    setText("");
  };

  return (
    <div className="mini">
      {pages.length > 1 && (
        <div className="tags" role="group" aria-label="볼 할 일 고르기">
          {pages.map((p) => <button key={p.key} aria-pressed={p.key === page.key} onClick={() => {
            setPicked(p.key);
            try { localStorage.setItem(KEY, p.key); } catch { /* 다음에 오늘로 열린다 */ }
          }}>{p.name}</button>)}
        </div>
      )}
      <ul className="todos" key={page.key} aria-label={page.name}>
        {rows.map((r) => <li key={r.id}><Check id={`mini-${r.id}`} text={r.text} checked={r.done} onChange={r.press} /></li>)}
        {!rows.length && <li className="hint">{mode.todo}이 없어요</li>}
      </ul>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (text.trim()) add([text.trim().slice(0, 200)]); }}>
        <LineInput label={`새 ${page.name} ${mode.todo}`} placeholder={`${mode.todo} 적기`} value={text} onChange={setText} onLines={add} />
        <button className="text">추가</button>
      </form>
    </div>
  );
}

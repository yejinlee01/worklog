import { dday } from "./due";
import { useMode } from "./mode";
import type { Todo } from "./model";
import { ruleText, type Rule } from "./repeat";

const DAYS = [1, 2, 3, 4, 5, 6, 0], WEEK = "일월화수목금토";

/** 할 일 하나의 마감일과 반복 요일 */
export default function TodoOptions({ todo, rule, today, onDue, onRepeat }: {
  todo: Todo; rule?: Rule; today: string; onDue: (due?: string) => void; onRepeat: (on: number[]) => void;
}) {
  const mode = useMode(), on = rule?.on ?? [];
  return (
    <div className="options">
      <div className="row">
        <label htmlFor="todo-due">마감일{todo.due && <b> {dday(todo.due, today)}</b>}</label>
        <span>
          <input id="todo-due" type="date" value={todo.due ?? ""} onChange={(e) => onDue(e.target.value || undefined)} />
          {todo.due && <button type="button" className="text" onClick={() => onDue(undefined)}>지우기</button>}
        </span>
      </div>
      <div className="row"><span>반복{rule && <b> {ruleText(on)}</b>}</span>
        {rule && <button type="button" className="text" onClick={() => onRepeat([])}>그만하기</button>}</div>
      <div className="weekdays" role="group" aria-label={`${todo.text} 반복 요일`}>
        {DAYS.map((n) => (
          <button key={n} type="button" aria-label={`${WEEK[n]}요일`} aria-pressed={on.includes(n)}
            onClick={() => onRepeat(on.includes(n) ? on.filter((x) => x !== n) : [...on, n].sort())}>{WEEK[n]}</button>
        ))}
      </div>
      <p>{mode.tagTab}</p>
    </div>
  );
}

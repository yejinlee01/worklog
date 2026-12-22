import { dday, dueSoon } from "./due";
import type { Days } from "./model";

/** 일주일 안에 마감인 할 일. 누르면 그 할 일을 적은 날이 열린다. */
export default function DueSoon({ days, today, onSelect }: { days: Days; today: string; onSelect: (date: string) => void }) {
  const list = dueSoon(days, today);
  if (!list.length) return null;
  return (
    <section className="duesoon">
      <h3>다가오는 마감</h3>
      <ul>{list.map(({ date, todo }) => <li key={todo.id}><button onClick={() => onSelect(date)}><b>{dday(todo.due, today)}</b><span>{todo.text}</span></button></li>)}</ul>
    </section>
  );
}

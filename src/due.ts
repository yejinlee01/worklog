import { parseDate, type Days, type Todo } from "./model";

/** 마감까지 남은 날. D-3, D-day, 지났으면 D+2 */
export const dday = (due: string, today: string) => {
  const n = Math.round((parseDate(due).getTime() - parseDate(today).getTime()) / 86400e3);
  return n === 0 ? "D-day" : n > 0 ? `D-${n}` : `D+${-n}`;
};
/** 일주일 안에 마감이거나 이미 지난 할 일을 급한 것부터 */
export const dueSoon = (days: Days, today: string): { date: string; todo: Todo & { due: string } }[] => {
  const limit = parseDate(today).getTime() + 7.5 * 86400e3;
  return Object.values(days).flatMap((d) => d.todos.flatMap((t) =>
    t.due && !t.done && parseDate(t.due).getTime() < limit ? [{ date: d.date, todo: { ...t, due: t.due } }] : []))
    .sort((a, b) => a.todo.due.localeCompare(b.todo.due));
};

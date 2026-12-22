import { shiftDate } from "./habit";
import { parseDate, type Day, type Days, type Todo } from "./model";

/** 매주 정한 요일(0=일)에 생기는 할 일. made까지는 이미 만들었다. */
export type Rule = { id: string; text: string; tags: string[]; on: number[]; made: string };
const AHEAD = 6; // 오늘을 넣어 일주일 치를 미리 만든다
const WEEK = "일월화수목금토";

export const ruleText = (on: number[]) => {
  const s = [...on].sort().join("");
  return s === "0123456" ? "매일" : s === "12345" ? "평일마다" : s === "06" ? "주말마다"
    : on.length === 1 ? `매주 ${WEEK[on[0]]}요일` : `매주 ${[1, 2, 3, 4, 5, 6, 0].filter((n) => on.includes(n)).map((n) => WEEK[n]).join("·")}`;
};

/** 아직 만들지 않은 날에만 만든다. 이미 지난 날은 채우지 않고, 지운 것은 다시 만들지 않는다. */
export const plant = (rule: Rule, today: string) => {
  const last = shiftDate(today, AHEAD), next = shiftDate(rule.made, 1), add: { date: string; todo: Todo }[] = [];
  for (let d = next > today ? next : today; d <= last; d = shiftDate(d, 1))
    if (rule.on.includes(parseDate(d).getDay()))
      add.push({ date: d, todo: { id: `r-${rule.id}-${d}`, text: rule.text, done: false, rule: rule.id, ...(rule.tags.length > 0 && { tags: rule.tags }) } });
  return { add, made: last > rule.made ? last : rule.made };
};
/** date보다 뒤에 만들어 둔, 아직 안 한 것 */
export const upcoming = (days: Days, id: string, date: string) =>
  Object.values(days).filter((d) => d.date > date).flatMap((d) => d.todos.filter((t) => t.rule === id && !t.done).map((todo) => ({ date: d.date, todo })));

type Update = (date: string, fn: (d: Day) => Day) => void;
/** 같은 반복이 이미 있는 날에는 또 넣지 않는다. */
export const addTodos = (list: { date: string; todo: Todo }[], update: Update) => {
  for (const { date, todo } of list) update(date, (d) => (d.todos.some((t) => t.id === todo.id || t.rule === todo.rule) ? d : { ...d, todos: [...d.todos, todo] }));
};
export const dropTodos = (list: { date: string; todo: Todo }[], update: Update) => {
  for (const { date, todo } of list) update(date, (d) => ({ ...d, todos: d.todos.filter((t) => t.id !== todo.id) }));
};

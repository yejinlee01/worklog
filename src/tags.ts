import type { Mode } from "./mode";
import type { Day, Days, Todo } from "./model";

/** 태그는 할 일마다 붙는다. day.tags는 하루 전체에 태그를 달던 예전 기록이라 읽기만 한다. */
export const tagsOf = (t: Todo) => t.tags ?? [];

/** 직접 정한 순서(order)대로 놓고, 거기 없는 태그는 원래 차례대로 뒤에 둔다. */
const arrange = (tags: string[], order: string[]) => [...order.filter((t) => tags.includes(t)), ...tags.filter((t) => !order.includes(t))];

export const moveTag = (tags: string[], from: number, to: number) => {
  const rest = tags.filter((_, i) => i !== from);
  return [...rest.slice(0, to), tags[from], ...rest.slice(to)];
};

/** 화면에 보이던 태그(shown)만 새 차례로 바꾸고, 지웠거나 안 보이던 태그는 제자리에 둔다. */
export const mergeOrder = (days: Days, mode: Mode, order: string[], shown: string[]) => {
  const next = [...shown];
  return [...new Set([...order, ...allTags(days, mode), ...shown])].map((t) => (shown.includes(t) ? next.shift()! : t));
};

/** 고를 수 있는 태그: 정한 순서가 없으면 기본 태그 뒤에 직접 만든 태그가 만든 차례대로 온다. 지운 태그(hidden)는 이미 붙인 기록에만 남는다. */
export const allTags = (days: Days, mode: Mode, hidden: string[] = [], order: string[] = []) =>
  arrange([...new Set([...mode.tags, ...sorted(days).flatMap((d) => [...d.tags, ...d.todos.flatMap(tagsOf)])])], order).filter((t) => !hidden.includes(t));

export const cleanTag = (text: string) => text.trim().replace(/^#+\s*/, "");

const sorted = (days: Days) => Object.values(days).sort((a, b) => a.date.localeCompare(b.date));

/** 그날 실제로 한 일에 붙은 태그. 아직 안 한 일은 세지 않는다. */
export const doneTags = (d: Day) => new Set([...d.tags, ...d.todos.filter((t) => t.done).flatMap(tagsOf)]);

/** 한 번이라도 쓴 태그. 정한 순서가 없으면 많이 쓴 것부터. */
export const usedTags = (days: Days, order: string[] = []) => {
  const n = new Map<string, number>();
  for (const d of sorted(days)) for (const t of [...d.tags, ...d.todos.flatMap(tagsOf)]) n.set(t, (n.get(t) ?? 0) + 1);
  return arrange([...n].sort((a, b) => b[1] - a[1]).map(([t]) => t), order);
};

/** 한 태그로 한 일을 최근 날짜부터, 남은 할 일을 이른 날짜부터 모은다. */
export const collect = (days: Days, tag: string) => {
  const list = sorted(days).map((d) => ({ date: d.date, whole: d.tags.includes(tag), todos: d.todos.filter((t) => tagsOf(t).includes(tag)) }));
  const done = list.map((d) => ({ ...d, todos: d.todos.filter((t) => t.done) })).filter((d) => d.whole || d.todos.length).reverse();
  const left = list.map((d) => ({ ...d, todos: d.todos.filter((t) => !t.done) })).filter((d) => d.todos.length);
  return { done, left, count: done.reduce((n, d) => n + d.todos.length, 0) };
};

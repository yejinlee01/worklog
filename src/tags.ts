import type { Mode } from "./mode";
import type { Day, Days, Todo } from "./model";
import { tagKey, type Colors, type Note, type Patch, type Project, type Want } from "./projects";
import type { Rule } from "./repeat";

/** 태그는 할 일마다 붙는다. day.tags는 하루 전체에 태그를 달던 예전 기록이라 읽기만 한다. */
export const tagsOf = (t: Todo) => t.tags ?? [];

/** 직접 정한 순서(order)대로 놓고, 거기 없는 태그는 원래 차례대로 뒤에 둔다. */
const arrange = (tags: string[], order: string[]) => [...order.filter((t) => tags.includes(t)), ...tags.filter((t) => !order.includes(t))];

export const moveTag = (tags: string[], from: number, to: number) => {
  const rest = tags.filter((_, i) => i !== from);
  return [...rest.slice(0, to), tags[from], ...rest.slice(to)];
};

/** 화면에 보이던 태그(shown)만 새 차례로 바꾸고, 지웠거나 안 보이던 태그는 제자리에 둔다. */
export const mergeOrder = (days: Days, mode: Pick<Mode, "tags">, order: string[], shown: string[]) => {
  const next = [...shown];
  return [...new Set([...order, ...allTags(days, mode), ...shown])].map((t) => (shown.includes(t) ? next.shift()! : t));
};

/** 고를 수 있는 태그: 정한 순서가 없으면 기본 태그 뒤에 직접 만든 태그가 만든 차례대로 온다. 지운 태그(hidden)는 이미 붙인 기록에만 남는다. */
export const allTags = (days: Days, mode: Pick<Mode, "tags">, hidden: string[] = [], order: string[] = []) =>
  arrange([...new Set([...mode.tags, ...sorted(days).flatMap((d) => [...d.tags, ...d.todos.flatMap(tagsOf)]), ...order])], order).filter((t) => !hidden.includes(t));

/** 기본 태그의 바꾼 이름. 원래 이름 → 지금 이름 */
export type Names = Record<string, string>;
export const baseTags = (mode: Mode, names: Names) => mode.tags.map((t) => names[t] ?? t);

/** 태그에 딸린 설정에서 달라진 것만 담는다. */
export type TagChange = { hidden?: string[]; order?: string[]; names?: Names; rules?: Rule[]; projects?: Patch<Project>; wants?: Patch<Want>; notes?: Patch<Note>; colors?: Patch<string> };
const swap = (tags: string[], from: string, to: string) => [...new Set(tags.map((t) => (t === from ? to : t)))];

/** 태그 이름을 기록, 반복, 순서에서 모두 바꾼다. next를 저장하면 바뀌고 prev를 저장하면 되돌아간다. */
export const planRename = (days: Days, mode: Mode, s: { hidden: string[]; order: string[]; names: Names; rules: Rule[]; projects: Project[]; wants: Want[]; colors?: Colors }, from: string, to: string) => {
  const base = mode.tags.filter((t) => (s.names[t] ?? t) === from);
  const rules = s.rules.filter((r) => r.tags.includes(from));
  const prev: TagChange = {}, next: TagChange = {};
  if (s.hidden.some((t) => t === from || t === to)) { prev.hidden = s.hidden; next.hidden = swap(s.hidden.filter((t) => t !== to), from, to); }
  if (s.order.includes(from)) { prev.order = s.order; next.order = swap(s.order, from, to); }
  if (base.length) { prev.names = Object.fromEntries(base.map((t) => [t, from])); next.names = Object.fromEntries(base.map((t) => [t, to])); }
  if (rules.length) { prev.rules = rules; next.rules = rules.map((r) => ({ ...r, tags: swap(r.tags, from, to) })); }
  const move = <T extends { id: string; tag: string }>(list: T[]) => {
    const own = list.filter((x) => x.tag === from);
    return own.length ? { prev: Object.fromEntries(own.map((x) => [x.id, x])), next: Object.fromEntries(own.map((x) => [x.id, { ...x, tag: to }])) } : null;
  };
  const projects = move(s.projects), wants = move(s.wants);
  if (projects) { prev.projects = projects.prev; next.projects = projects.next; }
  if (wants) { prev.wants = wants.prev; next.wants = wants.next; }
  const color = s.colors?.[tagKey(from)];
  if (color) { prev.colors = { [tagKey(from)]: color, [tagKey(to)]: null }; next.colors = { [tagKey(from)]: null, [tagKey(to)]: color }; }
  const old = sorted(days).filter((d) => d.tags.includes(from) || d.todos.some((t) => tagsOf(t).includes(from)));
  return {
    prev, next, dates: old.map((d) => d.date),
    rename: (d: Day): Day => ({ ...d, tags: swap(d.tags, from, to), todos: d.todos.map((t) => (tagsOf(t).includes(from) ? { ...t, tags: swap(t.tags!, from, to) } : t)) }),
    /** 이름을 바꾼 기록의 태그만 되돌리고, 그사이 새로 적은 것은 건드리지 않는다. */
    restore: (d: Day): Day => {
      const was = old.find((x) => x.date === d.date);
      if (!was) return d;
      const tags = new Map(was.todos.filter((t) => tagsOf(t).includes(from)).map((t) => [t.id, t.tags!]));
      return { ...d, tags: was.tags, todos: d.todos.map((t) => (tags.has(t.id) ? { ...t, tags: tags.get(t.id)! } : t)) };
    },
  };
};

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

/** 태그 화면에서 고르는 태그: 쓴 것, 할 일을 적어 둔 것, 아직 안 쓴 것 차례 */
export const viewTags = (days: Days, order: string[], own: { tag: string }[], all: string[]) =>
  arrange([...new Set([...usedTags(days), ...own.map((x) => x.tag), ...all])], order);

/** 한 태그로 한 일을 최근 날짜부터, 남은 할 일을 이른 날짜부터 모은다. */
export const collect = (days: Days, tag: string) => {
  const list = sorted(days).map((d) => ({ date: d.date, whole: d.tags.includes(tag), todos: d.todos.filter((t) => tagsOf(t).includes(tag)) }));
  const done = list.map((d) => ({ ...d, todos: d.todos.filter((t) => t.done) })).filter((d) => d.whole || d.todos.length).reverse();
  const left = list.map((d) => ({ ...d, todos: d.todos.filter((t) => !t.done) })).filter((d) => d.todos.length);
  return { done, left, count: done.reduce((n, d) => n + d.todos.length, 0) };
};

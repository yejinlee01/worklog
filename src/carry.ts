import { shiftDate } from "./habit";
import type { Day, Days, Todo } from "./model";

export type Move = { from: string; to: string; before: Todo; after: Todo };

/** 매일 반복하는 일처럼 그날 것이 이미 있으면 겹치지 않게 옮기지 않는다. */
const twin = (d: Day | undefined, t: Todo) => !!t.rule && !!d?.todos.some((x) => x.rule === t.rule);

/** 퇴근할 때 못 끝낸 할 일은 다음날로 간다. 늦게 퇴근을 적어 다음날이 이미 지났으면 오늘로 간다. */
export const leaving = (days: Days, date: string, today: string): Move[] => {
  const next = shiftDate(date, 1), to = next > today ? next : today;
  if (to === date) return [];
  return (days[date]?.todos ?? []).filter((t) => !t.done && !twin(days[to], t)).map((t) => ({ from: date, to, before: t, after: { ...t, carried: date } }));
};

/**
 * 출근할 때 따라오는 할 일. 넘어간 날에 출근하지 않아 남아 있던 것과,
 * 같은 날 다시 출근해서 도로 가져올 것. 날짜에 직접 적은 할 일은 건드리지 않는다.
 */
export const arriving = (days: Days, date: string): Move[] =>
  Object.values(days).sort((a, b) => a.date.localeCompare(b.date)).flatMap((d) => d.todos.flatMap((t): Move[] => {
    if (t.done || !t.carried || d.date === date || twin(days[date], t)) return [];
    if (d.date > date && t.carried !== date) return [];
    const { carried, ...plain } = t;
    return [{ from: d.date, to: date, before: t, after: carried === date ? plain : t }];
  }));

const put = (d: Day, add: Todo[]): Day => ({ ...d, todos: [...d.todos.filter((t) => !add.some((a) => a.id === t.id)), ...add] });
const drop = (d: Day, gone: Todo[]): Day => ({ ...d, todos: d.todos.filter((t) => !gone.some((g) => g.id === t.id)) });

/** 옮기고, 되돌리는 함수를 돌려준다. 중간에 끊겨도 잃지 않도록 먼저 넣고 나중에 뺀다. */
export const moveTodos = (moves: Move[], update: (date: string, fn: (d: Day) => Day) => void) => {
  const go = (list: { from: string; to: string; todo: Todo }[]) => {
    for (const to of new Set(list.map((m) => m.to))) update(to, (d) => put(d, list.filter((m) => m.to === to).map((m) => m.todo)));
    for (const from of new Set(list.map((m) => m.from))) update(from, (d) => drop(d, list.filter((m) => m.from === from).map((m) => m.todo)));
  };
  go(moves.map((m) => ({ from: m.from, to: m.to, todo: m.after })));
  return () => go(moves.map((m) => ({ from: m.to, to: m.from, todo: m.before })));
};

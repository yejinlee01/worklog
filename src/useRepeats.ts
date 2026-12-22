import { useEffect } from "react";
import { shiftDate } from "./habit";
import type { Todo } from "./model";
import { addTodos, dropTodos, plant, upcoming, type Rule } from "./repeat";
import type { Worklog } from "./useWorklog";

/** 반복하는 할 일을 일주일 앞까지 만들어 둔다. */
export function useRepeats({ days, rules, fresh, update, saveRule }: Worklog, today: string) {
  // 오래된 내용 위에 저절로 쓰지 않도록, 서버에서 받은 것이 확인된 뒤에만 만든다.
  useEffect(() => {
    if (!fresh) return;
    for (const rule of rules) {
      const { add, made } = plant(rule, today);
      if (made === rule.made) continue;
      addTodos(add, update);
      saveRule(rule.id, { ...rule, made });
    }
  }, [fresh, rules, today, update, saveRule]);

  const start = (rule: Rule) => {
    const { add, made } = plant(rule, today);
    addTodos(add, update);
    saveRule(rule.id, { ...rule, made });
    return add;
  };
  return {
    ruleOf: (t: Todo) => rules.find((r) => r.id === t.rule),
    /** 새 반복을 만든다. 처음 생기는 날과 되돌리기를 돌려준다. */
    create(text: string, tags: string[], on: number[]) {
      const id = crypto.randomUUID(), add = start({ id, text, tags, on, made: shiftDate(today, -1) });
      return { first: add[0].date, undo: () => { saveRule(id, null); dropTodos(add, update); } };
    },
    /** 이미 적은 할 일의 반복 요일이나 태그를 바꾼다. 앞으로 생길 것만 바뀐다. */
    change(date: string, t: Todo, on: number[], tags: string[]) {
      const old = rules.find((r) => r.id === t.rule), id = old?.id ?? crypto.randomUUID();
      const gone = old ? upcoming(days, id, today).filter((x) => x.todo.id !== t.id) : [];
      dropTodos(gone, update);
      if (!old) update(date, (d) => ({ ...d, todos: d.todos.map((x) => (x.id === t.id ? { ...x, rule: id } : x)) }));
      const add = on.length ? start({ id, text: t.text, tags, on, made: today }) : [];
      if (!on.length) saveRule(id, null);
      return () => { dropTodos(add, update); addTodos(gone, update); saveRule(id, old ?? null); };
    },
  };
}
export type Repeats = ReturnType<typeof useRepeats>;

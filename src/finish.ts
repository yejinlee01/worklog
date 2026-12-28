import { toggleTodo, type Day, type Todo } from "./model";
import type { Want } from "./projects";
import type { TagChange } from "./tags";

/** 날짜 없이 적은 할 일을 끝내고 되돌린다. 모두 되돌리는 함수를 돌려준다. */
export const finisher = ({ wants, doneOn, update, saveTags }: {
  wants: Want[]; /** 끝낸 일을 적을 날 */ doneOn: string; update: (date: string, fn: (d: Day) => Day) => void; saveTags: (change: TagChange) => void;
}) => {
  const put = (date: string, todo: Todo) => update(date, (d) => ({ ...d, todos: [...d.todos.filter((x) => x.id !== todo.id), todo] }));
  const drop = (date: string, id: string) => update(date, (d) => ({ ...d, todos: d.todos.filter((x) => x.id !== id) }));
  return {
    finish(w: Want) {
      put(doneOn, { id: w.id, text: w.text, done: true, tags: [w.tag], ...(w.project && { project: w.project }) });
      return () => drop(doneOn, w.id);
    },
    toggle(date: string, t: Todo) {
      // 날짜 없이 적었던 것은 그날 기록에서 빼면 다시 할 일로 돌아온다
      const want = wants.find((w) => w.id === t.id);
      if (t.done && want) {
        if (want.text !== t.text) saveTags({ wants: { [t.id]: { ...want, text: t.text } } }); // 캘린더에서 고친 글을 이어받는다
        drop(date, t.id);
        return () => put(date, t);
      }
      const flip = () => update(date, (d) => toggleTodo(d, t.id));
      flip();
      return flip;
    },
  };
};

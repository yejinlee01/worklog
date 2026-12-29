import type { Days } from "./model";

/** 태그 안에서 할 일을 나누는 묶음. 포트폴리오에 들어가는 프로젝트 하나하나다. */
export type Project = { id: string; tag: string; name: string; /** 0이면 아직 안 정함 */ pages: number; at: number };
/**
 * 태그 화면에서 날짜 없이 적어 둔 할 일. 체크하면 같은 id로 그날의 한 일이 생긴다.
 * 끝냈는지는 따로 적지 않고 날짜별 기록에 그 id가 있는지로 안다. 그래서 기록을 지우면 다시 할 일로 돌아온다.
 */
export type Want = { id: string; tag: string; project?: string; text: string; at: number };

/** 할 일이 아닌 줄글. 본인만 보는 설정 문서에 함께 둔다. */
export type Note = { id: string; name: string; text: string; at: number };

/** 작은 창의 종이 색. 흰색은 저장하지 않는다. */
export const PAPERS = [
  { key: "white", name: "하양" }, { key: "yellow", name: "노랑" }, { key: "pink", name: "분홍" },
  { key: "blue", name: "파랑" }, { key: "green", name: "초록" }, { key: "purple", name: "보라" },
] as const;
export type Paper = (typeof PAPERS)[number]["key"];
/** 탭 → 종이 색. 태그는 #이름, 메모는 id, 오늘은 today */
export type Colors = Record<string, string>;
export const tagKey = (tag: string) => `#${tag}`;

/** null은 지운다는 뜻 */
export type Patch<T> = Record<string, T | null>;
export const patch = <T extends { id: string }>(list: T[], p: Patch<T> = {}) =>
  [...list.filter((x) => !(x.id in p)), ...Object.values(p).filter((x) => x !== null)];
export const byAge = <T extends { at: number }>(list: T[]) => [...list].sort((a, b) => a.at - b.at);

/** 만든 때(at)를 새 차례대로 나눠 주어 순서를 바꾼다. 달라진 것만 돌려준다. */
export const reorderProjects = (list: Project[], ids: string[]): Patch<Project> => {
  let last = -Infinity;
  const slots = byAge(list).map((p) => (last = Math.max(p.at, last + 1)));
  return Object.fromEntries(ids.flatMap((id, i) => {
    const p = list.find((x) => x.id === id);
    return p && p.at !== slots[i] ? [[id, { ...p, at: slots[i] }]] : [];
  }));
};

/** 아직 날짜별 기록에 들어가지 않은 것 */
export const waiting = (wants: Want[], days: Days) => {
  const used = new Set(Object.values(days).flatMap((d) => d.todos.map((t) => t.id)));
  return wants.filter((w) => !used.has(w.id));
};

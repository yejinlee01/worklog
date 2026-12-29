/** Windows 위젯 프로그램(desktop/)이 넣어 주는 창 조작. 브라우저에서는 없다. */
export type Desk = {
  state(): Promise<{ folded: boolean; side: "left" | "right" }>;
  /** 너비만큼만 남기고 화면 가장자리에 붙인다. 붙은 쪽을 돌려준다. */
  fold(width: number): Promise<"left" | "right">;
  unfold(): Promise<void>;
  /** size: 크기 바꾸기, slide: 접은 책갈피를 위아래로 옮기기. dx, dy는 끌기 시작한 곳부터의 거리 */
  drag(kind: "size" | "slide", dx: number, dy: number, first: boolean): void;
  /** 구글은 앱 안의 로그인을 막으므로 브라우저에서 로그인하고 돌아온다 */
  login(): void;
  onToken(cb: (token: string) => void): void;
  onLogout(cb: () => void): void;
};
export const desk = (window as { worklogDesk?: Desk }).worklogDesk;

/** 브라우저에서 위젯으로 돌아가는 주소. desktop/main.cjs와 맞춘다. */
export const widgetLink = (state: string, token: string) => `worklog-widget://login/?${new URLSearchParams({ state, token })}`;

export type Dock = { near: "left" | "right" | null; side: "left" | "right" | null; landed?: boolean };
/** Windows 위젯 프로그램(desktop/)이 넣어 주는 창 조작. 브라우저에서는 없다. */
export type Desk = {
  /** 설치한 프로그램의 버전. 1.2.0부터 있고, 그때부터 스스로 업데이트한다. */
  version?: string;
  state(): Promise<{ folded: boolean; side: "left" | "right" }>;
  /** 너비만큼만 남기고 화면 가장자리에 붙인다. 붙은 쪽을 돌려준다. */
  fold(width: number): Promise<"left" | "right">;
  unfold(): Promise<void>;
  /** size: 크기 바꾸기, slide: 접은 책갈피를 위아래로 옮기기. dx, dy는 끌기 시작한 곳부터의 거리 */
  drag(kind: "size" | "slide", dx: number, dy: number, first: boolean): void;
  /** 책갈피가 반대쪽 끝으로 건너갔다. 1.0.0에는 없다. */
  onSide?(cb: (side: "left" | "right") => void): void;
  /** open: 책갈피에 마우스를 올렸다, leave: 잠깐 펼친 창에서 마우스를 뗐다, pin: 끌어내서 펼친 채로 두게 됐다. 1.0.0에는 없다. */
  onHover?(cb: (what: "open" | "leave" | "pin") => void): void;
  /** 접은 자리에서 잠깐 펼친다 */
  peek?(): void;
  /** near: 놓으면 붙을 쪽, side: 붙어 있는 쪽, landed: 방금 붙었다 */
  onDock?(cb: (dock: Dock) => void): void;
  /** 구글은 앱 안의 로그인을 막으므로 브라우저에서 로그인하고 돌아온다 */
  login(): void;
  onToken(cb: (token: string) => void): void;
  onLogout(cb: () => void): void;
};
export const desk = (window as { worklogDesk?: Desk }).worklogDesk;

/** 브라우저에서 위젯으로 돌아가는 주소. desktop/main.cjs와 맞춘다. */
export const widgetLink = (state: string, token: string) => `worklog-widget://login/?${new URLSearchParams({ state, token })}`;

/** 스스로 업데이트하지 못하는 예전 프로그램이 받을 새 설치 파일 */
export const SETUP = "https://github.com/yejinlee01/worklog/releases/latest/download/worklog-widget-setup.exe";

import { createContext, useContext } from "react";

/** 작업과 운동은 같은 화면을 쓰고, 문구와 기준, 저장 위치만 다르다. 색연필 색은 style.css의 data-mode가 정한다. */
const work = {
  key: "work" as "work" | "workout",
  title: "작업일지", tab: "작업",
  start: "출근하기", again: "다시 출근하기", stop: "퇴근하기", started: "출근했어요", stopped: "퇴근했어요",
  in: "출근", out: "퇴근", punch: "출퇴근", count: "출근", time: "작업 시간", doing: "작업 중", did: "작업했어요", today: "오늘 작업",
  none: "출근 안 함", planned: "출근 예정", next: "다음 출근",
  startAt: "평균 출근 시각", run: "가장 긴 연속 출근", bands: "작업한 시간대", tagDays: "태그별 작업한 날", bestDay: "가장 오래 작업한 날", perDay: "날짜별 작업 시간", perWeek: "주별 작업 시간",
  bandNote: "에 가장 많이 작업했어요",
  todo: "할 일", todoPlaceholder: "할 일 적기", note: "작업 내용", noteEmpty: "할 일을 체크하면 여기에 쌓여요",
  tagTab: "태그", tagName: "태그가", tagPlaceholder: "새 태그", tags: ["작업", "포트폴리오", "자소서", "공부"],
  event: "작업실 출근",
  /** 분석 그래프의 눈금 간격(시간) */
  axis: 3,
  /** 끝내기를 깜빡한 것으로 보는 시간 */
  staleHours: 16,
  /** 끝난 뒤 한 번에 넣는 버튼(분) */
  quick: [] as number[],
};
export type Mode = typeof work;
export const WORK: Mode = work;
export const WORKOUT: Mode = {
  key: "workout",
  title: "운동일지", tab: "운동",
  start: "운동 시작하기", again: "운동 더 하기", stop: "운동 끝내기", started: "운동을 시작했어요", stopped: "운동을 끝냈어요",
  in: "시작", out: "종료", punch: "운동 시간", count: "운동", time: "운동 시간", doing: "운동 중", did: "운동했어요", today: "오늘 운동",
  none: "운동 안 함", planned: "운동 예정", next: "다음 운동",
  startAt: "평균 시작 시각", run: "가장 긴 연속 운동", bands: "운동한 시간대", tagDays: "종류별 운동한 날", bestDay: "가장 오래 운동한 날", perDay: "날짜별 운동 시간", perWeek: "주별 운동 시간",
  bandNote: "에 가장 많이 운동했어요",
  todo: "운동 계획", todoPlaceholder: "예: 스쿼트 15개 3세트", note: "운동 내용", noteEmpty: "계획을 체크하면 여기에 쌓여요",
  tagTab: "종류", tagName: "종류가", tagPlaceholder: "새 종류", tags: ["걷기", "달리기", "근력", "스트레칭"],
  event: "운동",
  axis: 0.5,
  staleHours: 5,
  quick: [20, 30, 60],
};

const Ctx = createContext(WORK);
export const ModeProvider = Ctx.Provider;
export const useMode = () => useContext(Ctx);

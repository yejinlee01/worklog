import { useState } from "react";
import type { User } from "firebase/auth";
import { widgetLink } from "./desk";
import { googleToken } from "./firebase";

/** 위젯 프로그램이 브라우저에 여는 화면. 구글 로그인을 확인해 위젯에 넘긴다. */
export default function Connect({ state, user }: { state: string; user: User | null }) {
  const [step, setStep] = useState<"ask" | "busy" | "done" | "error">("ask");
  const go = async () => {
    setStep("busy");
    try { location.href = widgetLink(state, await googleToken(user)); setStep("done"); } catch { setStep("error"); }
  };
  return (
    <main className="gate">
      <h1>위젯에 로그인</h1>
      {step === "done" ? <p role="status">브라우저가 물으면 ‘열기’를 눌러 주세요. 위젯에 할 일이 보이면 이 탭은 닫아도 돼요.</p>
        : <p>{user?.email ? `${user.email}의 할 일을 ` : "할 일을 "}바탕화면 위젯에서도 볼 수 있게 해요. 방금 위젯에서 로그인을 누른 경우에만 계속해 주세요.</p>}
      <button disabled={step === "busy"} onClick={go}>{step === "done" ? "다시 보내기" : "구글로 확인하기"}</button>
      {step === "error" && <p role="alert">확인하지 못했어요. 팝업을 허용한 뒤 다시 눌러 주세요.</p>}
    </main>
  );
}

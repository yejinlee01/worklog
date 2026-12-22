import { useState } from "react";
import { useInstall } from "./pwa";

export default function InstallApp() {
  const install = useInstall();
  const [help, setHelp] = useState(false);
  if (!install) return null;
  return (
    <div className="install">
      <button className="add" aria-expanded={install.kind === "ios" ? help : undefined}
        onClick={() => { if (install.kind === "prompt") void install.run(); else setHelp(!help); }}>앱으로 설치하기</button>
      {install.kind === "ios" && help && <p className="hint">사파리에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 고르세요.</p>}
    </div>
  );
}

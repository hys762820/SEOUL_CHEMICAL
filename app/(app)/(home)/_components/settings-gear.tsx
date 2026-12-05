// 홈의 환경설정(톱니바퀴). 홈은 왼쪽 메뉴가 없어 공용 화면 틀(app-shell.tsx)의 톱니바퀴가 나오지 않으므로,
// 같은 버튼(app/(app)/settings 의 SettingsButton, 같은 담당)을 홈에서도 그린다.
// 넓은 화면은 버튼 스스로 왼쪽 아래 구석(왼쪽·아래 20px)에 고정된다 — 왼쪽 메뉴가 있는 화면과 같은 자리.
// 좁은 화면(720px 이하)은 버튼이 고정되지 않으므로 이 틀이 같은 자리에 고정한다.

import { SettingsButton } from "../../settings/_components/settings-button";

export function SettingsGear() {
  return (
    <div className="max-[720px]:fixed max-[720px]:bottom-5 max-[720px]:left-5 max-[720px]:z-40">
      <SettingsButton />
    </div>
  );
}

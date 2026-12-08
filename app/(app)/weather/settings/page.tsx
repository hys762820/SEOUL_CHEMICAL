import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAllowedUser } from "@/lib/auth/session";

// 기상알림 › 알림 설정 (2026-12-07): 따로 된 화면은 없앴다. 사이드 탭 '알림 설정'을 누르면
// 강설 예보 화면으로 가서 예전 톱니바퀴가 열던 설정 창을 띄운다 (?settings=tpl → snow-dashboard.tsx)
export default function WeatherSettingsPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen(): Promise<null> {
  await requireAllowedUser();
  redirect("/weather?settings=tpl");
}

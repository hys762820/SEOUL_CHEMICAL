import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { WeatherReady } from "../store";
import { HistoryView } from "./history-view";

// 기상알림 › 발송 이력 (프로토타입의 '발송 이력 · 예약 관리')
export default function WeatherHistoryPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  return (
    <WeatherReady>
      <HistoryView />
    </WeatherReady>
  );
}

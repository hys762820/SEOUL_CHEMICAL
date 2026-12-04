import { Suspense } from "react";
import { cookies } from "next/headers";
import { requireAllowedUser } from "@/lib/auth/session";
import { listRecentAlerts } from "@/lib/weather/server/data";
import { WeatherReady } from "../store";
import { AlertsView } from "./alerts-view";

// 기상알림 › 내부 알림: 최근 7일 내부 알림과 누가 언제 확인했는지 (종 팝업에서 확인하면 사라지므로 여기서 다시 본다)
export default function WeatherAlertsPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  const sample = (await cookies()).get("wx-sample")?.value === "1";
  let rows: Awaited<ReturnType<typeof listRecentAlerts>> = [];
  let error: string | null = null;
  try {
    rows = await listRecentAlerts(sample, 7);
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <WeatherReady>
      <AlertsView rows={rows} error={error} />
    </WeatherReady>
  );
}

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { SnowDashboard } from "./snow-dashboard";
import { WeatherReady } from "./store";

// 기상알림 › 강설 예보
export default function WeatherPage() {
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
      <SnowDashboard />
    </WeatherReady>
  );
}

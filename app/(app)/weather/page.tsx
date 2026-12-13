import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAllowedUser } from "@/lib/auth/session";
import { SnowDashboard } from "./snow-dashboard";
import { WeatherReady } from "./store";

// 기상알림 › 강설 예보
export default function WeatherPage({ searchParams }: PageProps<"/weather">) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: Pick<PageProps<"/weather">, "searchParams">) {
  await requireAllowedUser();
  // 예전 설정 창 주소(?settings=tpl · rule)로 들어오면 알림 설정 페이지로 보낸다 (2026-12-13)
  const { settings } = await searchParams;
  if (settings === "tpl") redirect("/weather/settings");
  if (settings === "rule") redirect("/weather/settings?tab=rule");
  return (
    <WeatherReady>
      <SnowDashboard />
    </WeatherReady>
  );
}

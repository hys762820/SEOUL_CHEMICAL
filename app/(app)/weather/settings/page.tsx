import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { WeatherReady } from "../store";
import { SettingsView } from "./settings-view";

// 기상알림 › 알림 설정 (2026-12-13부터 팝업이 아니라 페이지). ?tab=rule 이면 '발송 규칙' 탭부터 연다
export default function WeatherSettingsPage({ searchParams }: PageProps<"/weather/settings">) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: Pick<PageProps<"/weather/settings">, "searchParams">) {
  await requireAllowedUser();
  const { tab } = await searchParams;
  return (
    <WeatherReady>
      <SettingsView initialTab={tab === "rule" ? "rule" : "tpl"} />
    </WeatherReady>
  );
}

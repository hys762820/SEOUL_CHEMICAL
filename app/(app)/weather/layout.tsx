import { Suspense } from "react";
import { cookies } from "next/headers";
import { requireAllowedUser } from "@/lib/auth/session";
import { loadWeatherData } from "@/lib/weather/server/data";
import { AlertPopup } from "./alert-popup";
import { Overlays } from "./overlays";
import { StatusBar } from "./status-bar";
import { WeatherProvider } from "./store";
import "./weather.css";

// 기상알림 메뉴(강설 예보 · 발송 이력 · 알림 설정)가 함께 쓰는 자료와 화면 상태.
// 예보·수신처·알림·발송 건은 서버가 secret 키로 읽어 넘긴다(브라우저는 DB에 직접 접근하지 않음).
// 스타일은 .wx 안에서만 적용된다(weather.css).
// 즉시 표시(instant) 검사에서 이 구간을 뺀다. 기상알림은 로그인 확인 · DB 읽기 · (새 발표가 있으면) 기상청 호출을
// 요청마다 기다려야 해서 다른 메뉴에서 들어올 때 즉시 그릴 수 없다. 기다리는 동안은 아래 Suspense 안내 문구가 보인다.
// 참고: node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/instant.md
export const instant = false;

export default function WeatherLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="py-10 text-center text-muted">예보를 불러오는 중… (새 발표가 있으면 기상청에서 받아 오느라 조금 걸립니다)</p>}>
      <WeatherData>{children}</WeatherData>
    </Suspense>
  );
}

async function WeatherData({ children }: { children: React.ReactNode }) {
  const user = await requireAllowedUser();
  const sample = (await cookies()).get("wx-sample")?.value === "1";
  const data = await loadWeatherData({ sample, user: user.email });
  return (
    <WeatherProvider data={data}>
      <div className="wx">
        <StatusBar />
        {children}
        <Overlays />
        <AlertPopup />
      </div>
    </WeatherProvider>
  );
}

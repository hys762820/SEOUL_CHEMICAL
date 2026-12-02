import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { SettingsPanel } from "../settings-panel";
import { WeatherReady } from "../store";

// 기상알림 › 알림 설정 (강설 예보 화면의 ⚙ 설정 창과 같은 내용)
export default function WeatherSettingsPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  return (
    <section>
      <div className="pagehead">
        <div>
          <div className="crumb">
            <span className="p1">1순위</span>기상 알림 · 설정
          </div>
          <h1>알림 설정</h1>
        </div>
      </div>
      <div className="card setm" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <WeatherReady>
          <SettingsPanel initialTab="tpl" />
        </WeatherReady>
      </div>
    </section>
  );
}

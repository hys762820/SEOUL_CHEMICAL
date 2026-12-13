"use client";

import { Flake } from "./previews";
import { ScheduleModal } from "./schedule-modal";
import { useWeather } from "./store";
import { TargetDrawer } from "./target-drawer";

/** 기상알림 화면 어디서나 뜨는 창: 발송 대상 서랍 · 승인 창 · 알림 메시지 */
export function Overlays() {
  const W = useWeather();
  return (
    <>
      <TargetDrawer />
      <ScheduleModal />
      <div className={`toast ${W.toastMsg ? "show" : ""}`} role="status">
        {W.toastMsg && (
          <>
            <Flake color="#7FB2FF" size={15} />
            <span>{W.toastMsg.msg}</span>
          </>
        )}
      </div>
    </>
  );
}

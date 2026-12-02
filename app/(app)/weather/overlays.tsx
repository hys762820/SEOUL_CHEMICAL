"use client";

import { Flake } from "./previews";
import { ScheduleModal } from "./schedule-modal";
import { SettingsPanel } from "./settings-panel";
import { useWeather } from "./store";
import { TargetDrawer } from "./target-drawer";

/** 기상알림 화면 어디서나 뜨는 창: 발송 대상 서랍 · 승인 창 · 설정 창 · 알림 메시지 */
export function Overlays() {
  const W = useWeather();
  const close = () => W.setSettingsOpen(null);
  return (
    <>
      <TargetDrawer />
      <ScheduleModal />
      <div
        id="setScrim"
        className={`scrim ${W.settingsOpen ? "open" : ""}`}
        onClick={(e) => e.target === e.currentTarget && close()}
        onKeyDown={(e) => e.key === "Escape" && close()}
      >
        {W.settingsOpen && (
          <div className="modal setm" role="dialog" aria-modal="true" aria-label="알림 설정">
            <SettingsPanel key={W.settingsOpen} initialTab={W.settingsOpen} onClose={close} />
          </div>
        )}
      </div>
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

"use client";

import { useLayoutEffect, useRef } from "react";
import { Flake } from "./previews";
import { ScheduleModal } from "./schedule-modal";
import { SettingsPanel } from "./settings-panel";
import { useWeather } from "./store";
import { TargetDrawer } from "./target-drawer";

/** 기상알림 화면 어디서나 뜨는 창: 발송 대상 서랍 · 승인 창 · 설정 창 · 알림 메시지 */
export function Overlays() {
  const W = useWeather();
  const close = () => W.setSettingsOpen(null);
  // 알림 설정 창이 열려 있는 동안 (4안, 2026-12-08): 사이드 탭은 '알림 설정'만 선택된 모양(남색)으로 보이고 '강설 예보'는 선택 표시를 끈다.
  // 사이드 탭은 공용 화면(app-shell)이 그리므로 고치지 않는다: body 에 wx-set-open 을 붙여 CSS 로 '강설 예보' 표시를 끄고,
  // '알림 설정'은 같은 자리에 같은 모양을 복사해 어두운 배경 위에 띄운다
  const navRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = navRef.current;
    if (!W.settingsOpen || !host) return;
    document.body.classList.add("wx-set-open");
    const place = () => {
      host.replaceChildren();
      const a = document.querySelector<HTMLAnchorElement>('a[href="/weather/settings"]');
      const r = a?.getBoundingClientRect();
      if (!a || !r?.width) return;
      const c = a.cloneNode(true) as HTMLAnchorElement;
      c.removeAttribute("href");
      c.setAttribute("aria-current", "page");
      c.className = `${c.className.replace(/text-muted|hover:\S+/g, "")} bg-brand-navy text-white`;
      Object.assign(c.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: "0", pointerEvents: "none" });
      host.append(c);
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      document.body.classList.remove("wx-set-open");
      host.replaceChildren();
    };
  }, [W.settingsOpen]);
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
        <div ref={navRef} aria-hidden="true" />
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

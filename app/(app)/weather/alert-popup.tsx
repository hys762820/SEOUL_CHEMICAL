"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AlertRow } from "@/lib/weather/types";
import { AlertText } from "./alert-text";
import { useWeather } from "./store";
import { kmaTimeText } from "./_lib/display";

/**
 * 내부 알림 팝업 (직원용). 화면 위에 겹쳐 뜨고 카드를 밀어내지 않는다.
 * - 60%: 내부 확인용 · 70%·대설 특보: 안내문 발송 승인 필요 · 대설 특보 해제: 알림만(보낼 안내 없음)
 * - [확인]은 공동 확인: 한 직원이 누르면 다른 직원 화면에서도 다음 확인(20초 안)에 사라지고, 누가 언제 확인했는지 남는다.
 * - 같은 발표 시각 안에서는 확인한 알림을 다시 띄우지 않고, 새 발표가 나오면 새 알림으로 다시 뜬다.
 */
export function AlertPopup() {
  const W = useWeather();
  const router = useRouter();
  const path = usePathname();
  // 수동 모드: 처음에는 접힌 종 버튼만 보이고, 누를 때만 알림 목록이 펼쳐진다 (대시보드를 켜거나 샘플로 바꿔도 저절로 펼치지 않음 · 2026-12-04)
  const [folded, setFolded] = useState(true);
  const list = W.live.alerts.filter((a) => !a.ackedBy && !W.hiddenAlerts.has(a.id));
  if (!list.length) return null;

  const order = (a: AlertRow) => (a.source === "wrn" && a.level !== "off" ? 0 : a.level === "2" ? 1 : a.level === "off" ? 2 : 3);
  const rows = [...list].sort((a, b) => order(a) - order(b) || W.order[a.regionKey] - W.order[b.regionKey]);
  const need = rows.filter((a) => order(a) < 2).length;

  const goto = (a: AlertRow, prepare: boolean) => {
    W.hideAlerts([a.id]);
    if (prepare) W.selectBundle(a.regionKey, "apt");
    else W.select(a.regionKey);
    if (path !== "/weather") router.push("/weather");
    requestAnimationFrame(() => document.getElementById(prepare ? "bundle" : "wx-map")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  if (folded)
    return (
      <button
        className="apop-bell"
        onClick={() => setFolded(false)}
        aria-label={`내부 알림 ${rows.length}건${need ? `, 승인 필요 ${need}건` : ""} 펼치기`}
        title={`내부 알림 ${rows.length}건${need ? ` · 승인 필요 ${need}` : ""}`}
      >
        {/* 4안(2026-12-05): 종 + 오른쪽 위 빨간 숫자(승인 필요, 0건이면 없음). 회색 전체 숫자는 뺐다 */}
        {/* 2026-12-09 홈 대시보드와 맞춘 남색 선 종(기상 담당 허락, minji 변경). 예전 노란 칠 종은 뺐다 */}
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1f2a61" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8.5a6 6 0 0 1 12 0c0 4.6 1.6 6.6 2.4 7.4a.6.6 0 0 1-.4 1.1H4a.6.6 0 0 1-.4-1.1C4.4 15.1 6 13.1 6 8.5z" />
          <path d="M10 20a2.2 2.2 0 0 0 4 0" />
        </svg>
        {need > 0 && <span className="apop-need">{need > 99 ? "99+" : need}</span>}
      </button>
    );

  return (
    <div className="apop" role="alertdialog" aria-label="내부 알림">
      <div className="apop-h">
        {/* 발표 시각은 아래 줄에서 제목 오른쪽으로 옮겼다 (팀 요청 2026-12-05) */}
        <div className="apop-t">
          <b>🔔 내부 알림 {rows.length}건</b>
          <span className="apop-iss">{kmaTimeText(W.F.issuedAt)} 발표</span>
        </div>
        <div className="btns">
          <button className="mini" onClick={() => W.ack(rows.map((a) => a.id))}>
            모두 확인
          </button>
          <button className="x" aria-label="접기" title="접기 (확인하지 않고 작게)" onClick={() => setFolded(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>
      {rows.map((a) => {
        const prepare = (a.source === "wrn" && a.level !== "off") || a.level === "2";
        const cls = a.source === "wrn" ? (a.level === "off" ? "off" : "wrn") : `l${a.level}`;
        return (
          <div key={a.id} className={`apop-row ${cls}`}>
            <p>
              <AlertText a={a} rules={W.rules} />
            </p>
            <div className="btns">
              <button className="mini" onClick={() => W.ack([a.id])}>
                확인
              </button>
              <button className={`mini ${prepare ? "go" : ""}`} onClick={() => goto(a, prepare)}>
                {prepare ? "발송 준비 열기" : "지역 보기"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

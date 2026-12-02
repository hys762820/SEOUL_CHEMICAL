"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { tmLabel } from "@/lib/weather/engine";
import { REGION_NAME } from "@/lib/weather/forecast";
import type { AlertRow } from "@/lib/weather/types";
import { useWeather } from "./store";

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
  const [folded, setFolded] = useState(false);
  // '샘플로 보기'로 바꾸면 접어 둔 팝업을 다시 펼친다 (시연할 때 알림이 바로 보이게)
  const [prevSample, setPrevSample] = useState(W.sample);
  if (prevSample !== W.sample) {
    setPrevSample(W.sample);
    if (W.sample) setFolded(false);
  }
  const list = W.live.alerts.filter((a) => !a.ackedBy && !W.hiddenAlerts.has(a.id));
  if (!list.length) return null;

  const order = (a: AlertRow) => (a.source === "wrn" && a.level !== "off" ? 0 : a.level === "2" ? 1 : a.level === "off" ? 2 : 3);
  const rows = [...list].sort((a, b) => order(a) - order(b) || W.order[a.regionKey] - W.order[b.regionKey]);
  const need = rows.filter((a) => order(a) < 2).length;

  const text = (a: AlertRow) => {
    const n = REGION_NAME[a.regionKey] ?? a.regionKey;
    if (a.source === "wrn") {
      if (a.level === "off") return <>{n} 지역 대설 특보 해제 <small>({tmLabel(a.issuedAt)} 발표)</small></>;
      return (
        <>
          {n} 지역 기상청 <b>{a.level === "warning" ? "대설경보" : "대설주의보"}</b> 발령 — 안내문 발송 승인이 필요합니다 <small>({tmLabel(a.issuedAt)} 발표)</small>
        </>
      );
    }
    if (a.level === "2")
      return (
        <>
          {n} 지역 강설 예보 <b>{W.rules.pop2}%</b> — 안내문 발송 승인이 필요합니다
        </>
      );
    return (
      <>
        {n} 지역 강설 가능성 <b>{W.rules.pop1}%</b> — 내부 확인용
      </>
    );
  };

  const goto = (a: AlertRow, prepare: boolean) => {
    W.hideAlerts([a.id]);
    if (prepare) W.selectBundle(a.regionKey, "apt");
    else W.select(a.regionKey);
    if (path !== "/weather") router.push("/weather");
    requestAnimationFrame(() => document.getElementById(prepare ? "wx-composer" : "wx-map")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  if (folded)
    return (
      <button
        className="apop-bell"
        onClick={() => setFolded(false)}
        aria-label={`내부 알림 ${rows.length}건${need ? `, 승인 필요 ${need}건` : ""} 펼치기`}
        title={`내부 알림 ${rows.length}건${need ? ` · 승인 필요 ${need}` : ""}`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        내부 알림 {rows.length}건{need ? <span className="apop-need">승인 필요 {need}</span> : null}
      </button>
    );

  return (
    <div className="apop" role="alertdialog" aria-label="내부 알림">
      <div className="apop-h">
        <b>🔔 내부 알림 {rows.length}건</b>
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
            <p>{text(a)}</p>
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
      <div className="apop-f">
        <span>확인하면 모든 직원 화면에서 사라집니다. 같은 발표 안에서는 다시 뜨지 않습니다.</span>
        <span>{W.F.issuedLabel} 발표</span>
      </div>
    </div>
  );
}

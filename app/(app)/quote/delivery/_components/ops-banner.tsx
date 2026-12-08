"use client";

import { useEffect, useState } from "react";
import { checkServices } from "../actions";
import { opsAlerts, type OpsAlert } from "../_lib/billing";
import { loadBilling, loadHealth, saveHealth } from "../_lib/ops-store";


/**
 * 배차 화면 맨 위: 결제·충전·키 문제가 있으면 바로 보여 주고, 그 서비스 사이트로 가는 버튼을 단다.
 */
export function OpsBanner({ today }: { today: string }) {
  const [alerts, setAlerts] = useState<OpsAlert[]>([]);

  useEffect(() => {
    const refresh = () => {
      setAlerts(opsAlerts({ today, health: loadHealth(), settings: loadBilling() }));
    };
    refresh();
    window.addEventListener("delivery-ops-changed", refresh);
    // 배차 화면을 열 때마다 점검한다 (키 확인 + 카카오 요청 1번이라 가볍다)
    checkServices()
      .then((h) => saveHealth(h))
      .catch(() => {});
    return () => window.removeEventListener("delivery-ops-changed", refresh);
  }, [today]);

  const red = alerts.filter((a) => a.level === "red");
  const amber = alerts.filter((a) => a.level === "amber");

  if (alerts.length === 0) return null;
  return (
    <div className="mb-4 flex flex-col gap-2">
      {red.map((a) => (
        <div key={a.title} role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-[#d92d20] bg-[#fdecec] px-4 py-2.5 text-[13.5px] text-[#8f1d1d]">
          <b className="text-[#b42318]">⚠ {a.title}</b>
          <span>{a.detail}</span>
          {a.action && (
            <a href={a.action.url} target="_blank" rel="noopener noreferrer" className="ml-auto rounded-md bg-[#b42318] px-3 py-1 text-[12.5px] font-bold text-white hover:bg-[#912018]">
              {a.action.label} ↗
            </a>
          )}
        </div>
      ))}
      {amber.map((a) => (
        <div key={a.title} role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-[#f0d9a8] bg-[#fff8e8] px-4 py-2 text-[13px] text-[#7a5200]">
          <b>{a.title}</b>
          <span>{a.detail}</span>
          {a.action && (
            <a href={a.action.url} target="_blank" rel="noopener noreferrer" className="ml-auto rounded-md border border-[#e0b85c] bg-white px-3 py-1 text-[12.5px] font-bold text-[#7a5200] hover:bg-[#fff4db]">
              {a.action.label} ↗
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

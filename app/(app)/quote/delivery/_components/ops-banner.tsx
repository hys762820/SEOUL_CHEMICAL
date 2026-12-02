"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { checkServices } from "../actions";
import { opsAlerts, type OpsAlert } from "../_lib/billing";
import { loadBilling, loadHealth, loadMaintainer, maintainerSet, saveHealth } from "../_lib/ops-store";

/** 하루 한 번 자동 점검 */
const RECHECK_MS = 24 * 60 * 60 * 1000;

/**
 * 배차 화면 맨 위 줄: 충전·결제가 필요하면 빨간 경고, 유지보수 담당 연락처, [운영 관리] 링크.
 */
export function OpsBanner({ today }: { today: string }) {
  const [alerts, setAlerts] = useState<OpsAlert[]>([]);
  const [contact, setContact] = useState("");

  useEffect(() => {
    const refresh = () => {
      const m = loadMaintainer();
      setContact(maintainerSet(m) ? `${m.name}${m.org ? ` (${m.org})` : ""} · ${m.phone || m.email}` : "");
      setAlerts(opsAlerts({ today, health: loadHealth(), settings: loadBilling(), maintainer: m }));
    };
    refresh();
    window.addEventListener("delivery-ops-changed", refresh);
    const last = loadHealth();
    if (!last || Date.now() - new Date(last.at).getTime() > RECHECK_MS) {
      checkServices()
        .then((h) => saveHealth(h))
        .catch(() => {});
    }
    return () => window.removeEventListener("delivery-ops-changed", refresh);
  }, [today]);

  const red = alerts.filter((a) => a.level === "red");
  const amber = alerts.filter((a) => a.level === "amber");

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
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white px-4 py-2 text-[12.5px] text-muted">
        {amber.length > 0 && (
          <span className="rounded bg-[#fff4db] px-1.5 py-0.5 font-bold text-[#8a5a00]" title={amber.map((a) => `${a.title}: ${a.detail}`).join("\n")}>
            확인할 것 {amber.length}개
          </span>
        )}
        <span>
          문제가 생기면 연락: {contact ? <b className="text-ink">{contact}</b> : <b className="text-[#8a5a00]">유지보수 담당 미지정</b>}
        </span>
        <Link href="/quote/delivery/ops" className="ml-auto font-bold text-brand-navy hover:underline">
          운영 관리 (결제·충전 · 유지보수 담당 · 루티 병행 비교) →
        </Link>
      </div>
    </div>
  );
}

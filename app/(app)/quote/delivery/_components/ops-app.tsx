"use client";

import { useEffect, useMemo, useState } from "react";
import { checkServices } from "../actions";
import { loadOptouts } from "../link-actions";
import { opsAlerts, SERVICES, type BillingSetting, type HealthResult, type HealthSnapshot, type Service, type ServiceId } from "../_lib/billing";
import { loadBilling, loadHealth, saveBilling, saveHealth } from "../_lib/ops-store";
import { badge, btn, input, sectionTitle } from "./ui";
import { DriverAdmin } from "./driver-admin";
import { OptoutAdmin } from "./optout-admin";
import { LateMsgRow } from "./late-msg-setting";

const STATUS: Record<HealthResult["status"], { label: string; cls: string }> = {
  ok: { label: "정상", cls: badge.ok },
  "no-key": { label: "키 없음", cls: badge.differ },
  pay: { label: "결제·한도 확인 필요", cls: badge.blocked },
  charge: { label: "충전 필요", cls: badge.blocked },
  auth: { label: "키 확인 필요", cls: badge.differ },
  error: { label: "점검 실패", cls: badge.differ },
  skip: { label: "자동 점검 없음", cls: badge.neutral },
};

const BILLING_CLS: Record<Service["billing"], string> = {
  구독: badge.info,
  "후불 종량제": badge.info,
  "선불 충전": badge.differ,
  "무료 한도": badge.neutral,
  무료: badge.ok,
};

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

// 창고는 배차 계획 → 출발지 칸에서 추가 · 관리한다 (depot-admin.tsx)
// 문자 수신거부: 고객(아파트) 번호라 기사 관리와 따로 (2026-12-11)
type OpsTab = "drivers" | "optout" | "api";
const OPS_TABS: { id: OpsTab; label: string }[] = [
  { id: "drivers", label: "기사 관리" },
  { id: "optout", label: "문자 수신거부" },
  { id: "api", label: "API 관리" },
];
const tabOfHash = (h: string): OpsTab => (h === "#api" ? "api" : h === "#optout" ? "optout" : "drivers");

export function OpsApp({ today }: { today: string }) {
  // 주소 끝(#drivers, #api)으로 탭을 고른다. 다른 화면에서 바로 그 탭으로 들어올 수 있게.
  const [tab, setTab] = useState<OpsTab>("drivers");
  useEffect(() => {
    const fromHash = () => setTab(tabOfHash(window.location.hash));
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const pick = (t: OpsTab) => {
    setTab(t);
    window.history.replaceState(null, "", `#${t}`);
  };

  const [health, setHealth] = useState<HealthSnapshot | null>(() => loadHealth());
  const [billing, setBilling] = useState<Partial<Record<ServiceId, BillingSetting>>>(() => loadBilling());
  const [checking, setChecking] = useState(false);
  // 수신거부 건수 (탭 옆 숫자)
  const [optoutN, setOptoutN] = useState(0);
  useEffect(() => {
    let alive = true;
    loadOptouts().then((r) => alive && r.ok && setOptoutN(r.rows.length));
    return () => {
      alive = false;
    };
  }, []);

  const alerts = useMemo(() => opsAlerts({ today, health, settings: billing }), [today, health, billing]);

  const runCheck = async () => {
    setChecking(true);
    try {
      const h = await checkServices();
      saveHealth(h);
      setHealth(h);
    } finally {
      setChecking(false);
    }
  };

  const setBill = (id: ServiceId, patch: Partial<BillingSetting>) => {
    const next = { ...billing, [id]: { ...billing[id], ...patch } };
    setBilling(next);
    saveBilling(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="운영 관리" className="flex gap-1 border-b border-line">
        {OPS_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => pick(t.id)}
            className={`-mb-px flex cursor-pointer items-center gap-2 rounded-t-lg border px-4 py-2.5 text-[14px] font-bold focus-visible:outline-3 focus-visible:outline-brand-sky ${
              tab === t.id ? "border-line border-b-white bg-white text-brand-navy" : "border-transparent text-muted hover:text-brand-navy"
            }`}
          >
            {t.label}
            {t.id === "optout" && optoutN > 0 && <span className={badge.differ}>{optoutN}</span>}
            {t.id === "api" && alerts.length > 0 && (
              <span className={alerts.some((a) => a.level === "red") ? badge.blocked : badge.differ}>{alerts.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "drivers" && <DriverAdmin />}

      {/* 고객 안내 문자 수신거부 (풀기) */}
      {tab === "optout" && (
        <>
          <LateMsgRow />
          <OptoutAdmin onCount={setOptoutN} />
        </>
      )}

      {tab === "api" && (
      <>
      {/* ── 경고 요약 ── */}
      <section className="rounded-xl border border-line bg-white px-5 py-4">
        <h2 className={sectionTitle}>
          지금 챙길 것
          <span className="text-[12.5px] font-semibold text-muted">{health ? `마지막 자동 점검 ${when(health.at)}` : "아직 점검 안 함"}</span>
          <button type="button" className={`${btn.secondary} ml-auto`} onClick={runCheck} disabled={checking}>
            {checking ? "점검 중…" : "지금 점검"}
          </button>
        </h2>
        {alerts.length === 0 ? (
          <p className="text-[13px] text-[#1e7a3c]">✓ 문제 없음</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {alerts.map((a) => (
              <li key={a.title} className={`flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-[13px] ${a.level === "red" ? "border border-[#f3b4b4] bg-[#fdecec] text-[#8f1d1d]" : "border border-[#f0d9a8] bg-[#fff8e8] text-[#7a5200]"}`}>
                <b>{a.title}</b>
                <span>{a.detail}</span>
                {a.action && (
                  <a href={a.action.url} target="_blank" rel="noopener noreferrer" className="ml-auto font-bold underline">
                    {a.action.label} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── 결제·충전 현황 ── */}
      <section className="rounded-xl border border-line bg-white px-5 py-4">
        <h2 className={sectionTitle}>사용 중인 API · 결제·충전</h2>
        {(["공통", "배차"] as const).map((scope) => (
          <div key={scope} className="mb-4">
            <h3 className="mb-2 text-[13.5px] font-extrabold text-brand-navy">{scope === "공통" ? "공통 (앱 전체가 같이 씀)" : "배차 전용"}</h3>
            <div className="grid gap-2 md:grid-cols-2">
              {SERVICES.filter((s) => s.scope === scope).map((s) => {
                const h = health?.results.find((r) => r.id === s.id);
                const st = billing[s.id] ?? {};
                const paid = s.billing === "구독" || s.billing === "후불 종량제";
                return (
                  <article key={s.id} className={`rounded-lg border px-3 py-2.5 ${h?.status === "charge" || h?.status === "pay" ? "border-[#d92d20] bg-[#fff5f5]" : "border-line"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="text-[14px] text-ink">{s.name}</b>
                      <span className={BILLING_CLS[s.billing]}>{s.billing}</span>
                      <span className={s.stage === "사용 중" ? badge.ok : s.stage === "교체 예정" ? badge.differ : badge.neutral}>{s.stage}</span>
                      {h && <span className={`ml-auto ${STATUS[h.status].cls}`}>{STATUS[h.status].label}</span>}
                    </div>
                    <div className="mt-1 text-[12.5px] text-ink">{s.role}</div>
                    <div className="mt-0.5 text-[12px] text-muted">
                      {s.price}
                      {s.note && <span className="text-[#8a5a00]"> · {s.note}</span>}
                    </div>
                    {h && h.status !== "ok" && h.status !== "skip" && <div className="mt-0.5 text-[12px] text-[#b42318]">{h.detail}</div>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                      <a href={s.payUrl} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
                        {s.billing === "선불 충전" || s.prepaid ? "충전·결제 사이트" : paid ? "결제 관리 사이트" : "API 콘솔"} ↗
                      </a>
                      {(s.billing === "선불 충전" || s.prepaid) && (
                        <>
                          <label className="flex items-center gap-1">
                            충전 잔액(원)
                            <input type="number" className={`${input} w-[90px]`} value={st.balance ?? ""} onChange={(e) => setBill(s.id, { balance: e.target.value === "" ? undefined : Number(e.target.value) })} />
                          </label>
                          <label className="flex items-center gap-1">
                            이보다 적으면 알림
                            <input type="number" className={`${input} w-[90px]`} placeholder="10000" value={st.lowBalance ?? ""} onChange={(e) => setBill(s.id, { lowBalance: e.target.value === "" ? undefined : Number(e.target.value) })} />
                          </label>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </section>
      </>
      )}

    </div>
  );
}

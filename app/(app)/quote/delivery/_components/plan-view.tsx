"use client";

import { useEffect, useRef, useState } from "react";
import { fromMinutes, toMinutes } from "../_lib/dispatch";
import { AREA_GROUPS, contractToCall, tonLabel, type Driver } from "../_lib/fleet";
import { driverWarnings, EMPLOYMENT_LABEL, vehicleLine } from "../_lib/drivers";
import type { Plan } from "../_lib/plan";
import { REGION_BY_ID } from "../_lib/regions";
import { formatKg } from "../_lib/stops";
import type { Stop } from "../_lib/types";
import { badge, btn, DEPART_OPTIONS, END_OPTIONS, input, sectionTitle } from "./ui";

/** 기사 정보(휴대폰·차량번호·차 크기·위치 동의) 고치는 곳. 새 탭으로 열어 올린 엑셀이 사라지지 않게 한다 */
const DRIVER_ADMIN = "/quote/delivery/ops#drivers";

const th = "border border-line px-2 py-1.5 font-semibold text-muted";
const td = "border border-line px-2 py-1.5";
const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`);

function areaOf(d: Driver): string {
  const key = [...d.regions].sort().join(",");
  return AREA_GROUPS.find((g) => [...g.regions].sort().join(",") === key)?.id ?? "all";
}

/**
 * 배차 계획: 고른 곳의 권역별 합계 → 추천 → 기사·규칙 조정 → [이 계획으로 배차]
 */
export function PlanView({
  plan,
  stopById,
  dateLabel,
  departTime,
  onDepartTime,
  drivers,
  onDriversChange,
  onEmploymentChange,
  onAutoFit,
  autoFit,
  maxStops,
  onMaxStops,
  maxSpanKm,
  onMaxSpanKm,
  tripsPerTruck,
  onTripsPerTruck,
  reloadMin,
  onReloadMin,
  endTime,
  onEndTime,
  onRun,
  running,
}: {
  plan: Plan;
  stopById: Record<string, Stop>;
  dateLabel: string;
  departTime: string;
  onDepartTime: (t: string) => void;
  drivers: Driver[];
  onDriversChange: (d: Driver[]) => void;
  /** 기사 구분(정직원·용달) 바꾸기. DB 기사 정보에 바로 저장 */
  onEmploymentChange: (id: string, employment: Driver["employment"]) => void;
  /** 추천 인원에 다시 자동으로 맞추기 */
  onAutoFit: () => void;
  /** 지금 기사 수가 자동으로 맞춰지는 중인지 (담당자가 직접 바꾸면 false) */
  autoFit: boolean;
  maxStops: number;
  onMaxStops: (n: number) => void;
  /** 한 노선 안 아파트끼리 최대 직선 거리(km). 0 이면 제한 없음 */
  maxSpanKm: number;
  onMaxSpanKm: (n: number) => void;
  tripsPerTruck: number;
  onTripsPerTruck: (n: number) => void;
  reloadMin: number;
  onReloadMin: (n: number) => void;
  endTime: string;
  onEndTime: (t: string) => void;
  onRun: () => void;
  running: string | null;
}) {
  const active = drivers.filter((d) => d.active);
  const rec = plan.recommend;
  const pv = plan.preview;
  const tripById = Object.fromEntries(plan.trips.map((t) => [t.id, t]));
  const assignedKg = plan.trips.filter((t) => pv.byTrip[t.id]).reduce((s, t) => s + t.loadKg, 0);
  const leftStops = new Set(pv.unassigned.flatMap((u) => tripById[u.tripId]?.stops.map((s) => s.stopId) ?? []));
  // 추천 인원보다 모자라면 연락해 볼 용달
  const call = contractToCall(drivers, rec.drivers);
  const update = (id: string, patch: Partial<Driver>) => onDriversChange(drivers.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  // 이 줄의 기사를 다른 기사로 바꾼다: 두 기사의 자리와 '오늘' 켜짐을 맞바꾼다 (톤수·방면은 기사 것을 따라감)
  const pick = (id: string, otherId: string) => {
    const a = drivers.findIndex((d) => d.id === id);
    const b = drivers.findIndex((d) => d.id === otherId);
    if (a < 0 || b < 0 || a === b) return;
    const next = [...drivers];
    next[a] = { ...drivers[b], active: drivers[a].active };
    next[b] = { ...drivers[a], active: drivers[b].active };
    onDriversChange(next);
  };

  // 못 가는 곳이 있으면 [이 계획으로 배차] 전에 경고창을 띄운다
  const [warnOpen, setWarnOpen] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!warnOpen) return;
    backRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setWarnOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [warnOpen]);
  const leftList = pv.unassigned.map((u) => {
    const t = tripById[u.tripId];
    return { reason: u.reason, region: t ? (REGION_BY_ID[t.regionId]?.name ?? "") : "", kg: t?.loadKg ?? 0, names: t ? t.stops.map((x) => stopById[x.stopId]?.apartment ?? x.stopId) : [] };
  });
  const runOrWarn = () => (pv.unassigned.length > 0 ? setWarnOpen(true) : onRun());

  return (
    <div className="flex flex-col gap-4">
      {/* ③ 권역별 합계 */}
      <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
        <h2 className={sectionTitle}>
          {dateLabel} 권역별 합계
          <span className={badge.info}>
            {plan.rows.reduce((s, r) => s + r.count, 0)}곳 · {formatKg(plan.totalKg)}
          </span>
        </h2>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-canvas text-left">
              <th className={th}>권역</th>
              <th className={`${th} text-right`}>곳</th>
              <th className={`${th} text-right`}>무게</th>
              <th className={`${th} text-right`}>긴급</th>
              <th className={`${th} text-right`} title="5톤 차 기준, 한 노선 최대 방문 수까지">
                노선
              </th>
              <th className={`${th} text-right`}>노선당 곳</th>
              <th className={`${th} text-right`} title={`창고 출발 → 배송 → 창고 복귀, 하차 포함 (${plan.realTravel ? "도로 거리 기준" : "직선 거리 어림"})`}>
                노선 시간
              </th>
              <th className={`${th} text-right`} title={`${endTime}까지 복귀 기준`}>
                기사 1명 하루
              </th>
            </tr>
          </thead>
          <tbody>
            {plan.rows.map((r) => (
              <tr key={r.regionId}>
                <td className={td}>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="size-2 rounded-full" style={{ background: r.color }} />
                    {r.name}
                  </span>
                </td>
                <td className={`${td} text-right`}>{r.count}</td>
                <td className={`${td} text-right font-semibold`}>{formatKg(r.kg)}</td>
                <td className={`${td} text-right`}>{r.urgent || "-"}</td>
                <td className={`${td} text-right`}>{r.trips}</td>
                <td className={`${td} text-right`}>{r.stopsPerTrip.toFixed(1)}</td>
                <td className={`${td} text-right`}>약 {dur(r.avgTripMin)}</td>
                <td className={`${td} text-right`}>{r.tripsPerDay}노선</td>
              </tr>
            ))}
            <tr className="bg-canvas font-bold">
              <td className={td}>합계</td>
              <td className={`${td} text-right`}>{plan.rows.reduce((s, r) => s + r.count, 0)}</td>
              <td className={`${td} text-right`}>{formatKg(plan.totalKg)}</td>
              <td className={`${td} text-right`}>{plan.rows.reduce((s, r) => s + r.urgent, 0) || "-"}</td>
              <td className={`${td} text-right`}>{rec.trips}</td>
              <td className={td} colSpan={3} />
            </tr>
          </tbody>
        </table>
      </section>

      {/* ④ 추천 + 조정 */}
      <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
        <h2 className={sectionTitle}>추천 배차 · 직접 조정</h2>
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border-2 border-brand-sky bg-brand-sky-pale px-4 py-3">
          <span className="text-[14px]">
            <b className="text-brand-navy">추천:</b> 5톤 기사 <b className="text-[17px] text-brand-navy">{rec.drivers}명</b> · 기사 1명 하루 최대{" "}
            <b>{rec.maxTripsPerDriver}노선</b> · 한 노선 최대 <b>{maxStops}곳</b> → 노선 <b>{rec.trips}개</b>를 {endTime}까지 소화
          </span>
          {rec.underKg > 0 && <span className="text-[12.5px] text-muted">(이 중 {rec.underKg}노선은 4.5톤 이하라 4.5톤·4.7톤 차도 갈 수 있음)</span>}
          <button type="button" className={`${btn.secondary} ml-auto`} onClick={onAutoFit} disabled={autoFit && active.length === rec.drivers} title={autoFit ? "기사 수가 추천 인원에 자동으로 맞춰져 있습니다" : "직접 바꾼 기사 설정을 버리고 추천 인원에 맞춥니다"}>
            {autoFit ? `추천 인원(${rec.drivers}명)에 자동 맞춤` : `추천 인원(${rec.drivers}명)에 다시 맞추기`}
          </button>
        </div>

        {call.short > 0 && call.candidates.length > 0 && (
          <p className="-mt-2 mb-4 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-[13px] text-[#8a5a00]">
            <b>용달 {call.short}명 더 필요</b> · {call.candidates.map((d) => d.name).join(", ")}에게 연락해 보고, 된다고 하면 아래 [오늘]을 체크하세요.
          </p>
        )}

        <div className="mb-4 flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            첫 노선 출발
            <select className={input} value={departTime} onChange={(e) => onDepartTime(e.target.value)}>
              {DEPART_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            한 노선 최대 방문
            <select className={input} value={maxStops} onChange={(e) => onMaxStops(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}곳
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted" title="한 차에 싣는 아파트끼리 이 도로 거리 안에서만 묶습니다 (루티의 근교 묶기)">
            근교 묶기 (아파트끼리)
            <select className={input} value={maxSpanKm} onChange={(e) => onMaxSpanKm(Number(e.target.value))}>
              {[5, 10, 15, 20, 30].map((n) => (
                <option key={n} value={n}>
                  {n}km 이내
                </option>
              ))}
              <option value={0}>제한 없음</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            기사 1명 하루 최대
            <select className={input} value={tripsPerTruck} onChange={(e) => onTripsPerTruck(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}노선
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            노선 사이 상차
            <select className={input} value={reloadMin} onChange={(e) => onReloadMin(Number(e.target.value))}>
              {[0, 10, 20, 30, 40, 50, 60, 90].map((n) => (
                <option key={n} value={n}>
                  {n}분
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            복귀 마감
            <select className={input} value={endTime} onChange={(e) => onEndTime(e.target.value)}>
              {END_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>

        <h3 className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-ink">
          오늘 나오는 기사
          <a href={DRIVER_ADMIN} target="_blank" rel="noopener" className={`${btn.secondary} ml-auto`} title="운영 관리의 기사 관리가 새 탭으로 열립니다. 저장하고 이 탭으로 돌아오면 바로 반영됩니다.">
            기사 정보 수정 (휴대폰·차량번호·차 크기) ↗
          </a>
        </h3>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-canvas text-left">
              <th className={`${th} w-[70px] text-center`}>오늘</th>
              <th className={`${th} w-[104px]`} title="정직원은 추천 인원에 맞춰 저절로 켜지고, 용달은 연락해 본 뒤 직접 켭니다">
                구분
              </th>
              <th className={th}>기사 (이름 또는 물류사·지역)</th>
              <th className={`${th} w-[110px]`}>차 톤수</th>
              <th className={`${th} w-[230px]`}>주 방면</th>
              <th className={th}>미리 짜 본 노선 (어림)</th>
              <th className={`${th} w-[60px]`} />
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => {
              const truck = pv.trucks.find((k) => k.id === d.id);
              return (
                <tr key={d.id} className={d.active ? "" : "text-faint"}>
                  <td className={`${td} text-center`}>
                    <input
                      type="checkbox"
                      className="size-4 cursor-pointer accent-brand-navy"
                      checked={d.active}
                      onChange={(e) => update(d.id, { active: e.target.checked })}
                      aria-label={`${d.name} 오늘 배차`}
                    />
                  </td>
                  <td className={td}>
                    <select
                      className={`${input} w-full`}
                      value={d.employment ?? ""}
                      onChange={(e) => onEmploymentChange(d.id, (e.target.value || undefined) as Driver["employment"])}
                      aria-label={`${d.name} 구분`}
                    >
                      <option value="">미정</option>
                      <option value="direct">{EMPLOYMENT_LABEL.direct}</option>
                      <option value="contract">{EMPLOYMENT_LABEL.contract}</option>
                    </select>
                  </td>
                  <td className={td}>
                    <select
                      className={`${input} w-full`}
                      value={d.id}
                      onChange={(e) => pick(d.id, e.target.value)}
                      title={[d.vehicleNo, vehicleLine(d)].filter(Boolean).join(" · ") || undefined}
                      aria-label={`${d.name} 대신 나올 기사`}
                    >
                      {drivers.map((o) => (
                        <option key={o.id} value={o.id} disabled={o.id !== d.id && o.active}>
                          {o.name}
                          {o.id !== d.id && o.active ? " (오늘 나옴)" : ""}
                        </option>
                      ))}
                    </select>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11.5px] text-muted empty:hidden">
                      {d.active &&
                        driverWarnings(d).map((w) => (
                          <a key={w} href={DRIVER_ADMIN} target="_blank" rel="noopener" className={`${badge.differ} hover:underline`} title="기사 정보 수정 (새 탭)">
                            {w} → 입력
                          </a>
                        ))}
                    </div>
                  </td>
                  <td className={td}>
                    <select className={`${input} w-full`} value={d.capacityKg} onChange={(e) => update(d.id, { capacityKg: Number(e.target.value) })} aria-label="차 톤수">
                      {[4500, 4700, 5000].map((kg) => (
                        <option key={kg} value={kg}>
                          {tonLabel(kg)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={td}>
                    <select
                      className={`${input} w-full`}
                      value={areaOf(d)}
                      onChange={(e) => {
                        const v = e.target.value;
                        update(d.id, { regions: AREA_GROUPS.find((g) => g.id === v)?.regions ?? [] });
                      }}
                      aria-label="주 방면"
                    >
                      {AREA_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={`${td} text-[12px]`}>
                    {!d.active
                      ? d.employment === "contract"
                        ? "쉼 · 필요하면 연락"
                        : "쉼"
                      : truck && truck.trips.length > 0
                        ? truck.trips
                            .map((id, i) => {
                              const t = tripById[id];
                              return `${i + 1}노선 ${REGION_BY_ID[t.regionId]?.name ?? ""} ${tonLabel(t.loadKg)}·${t.stops.length}곳`;
                            })
                            .join(" / ") + ` → 복귀 약 ${fromMinutes(truck.endMin)}`
                        : "배정 없음"}
                  </td>
                  <td className={`${td} text-center`}>
                    <button type="button" className={btn.small} onClick={() => onDriversChange(drivers.filter((x) => x.id !== d.id))}>
                      삭제
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button
          type="button"
          className={`${btn.small} mt-2`}
          onClick={() =>
            onDriversChange([...drivers, { id: `d${Date.now()}`, name: `기사 ${drivers.length + 1}`, capacityKg: 5000, regions: [], active: true }])
          }
        >
          + 기사 추가
        </button>

        {/* 미리보기 결과 */}
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-[13.5px] ${
            pv.unassigned.length ? "border-[#f3b4b4] bg-[#fdecec] text-[#8f1d1d]" : "border-[#b7e4c7] bg-[#eefaf2] text-[#1e5a32]"
          }`}
        >
          오늘 기사 <b>{active.length}명</b>으로 노선 <b>{plan.trips.length - pv.unassigned.length}/{plan.trips.length}개</b> ·{" "}
          <b>{formatKg(assignedKg)}</b> 배차 가능
          {pv.unassigned.length > 0 ? (
            <>
              {" "}
              · <b>{leftStops.size}곳</b> 못 감{rec.drivers > active.length && ` (추천 ${rec.drivers}명)`}
              <ul className="mt-1.5 flex flex-col gap-0.5 text-[12.5px]">
                {pv.unassigned.slice(0, 8).map((u) => {
                  const t = tripById[u.tripId];
                  return (
                    <li key={u.tripId}>
                      <span className={badge.blocked}>{u.reason}</span> {REGION_BY_ID[t.regionId]?.name} · {tonLabel(t.loadKg)} ·{" "}
                      {t.stops.map((s) => stopById[s.stopId]?.apartment).join(", ")}
                    </li>
                  );
                })}
                {pv.unassigned.length > 8 && <li>… 외 {pv.unassigned.length - 8}노선</li>}
              </ul>
            </>
          ) : (
            <> · 모두 보냄</>
          )}
        </div>

        {/* 기사별 노선: 아파트 방문 순서와 도착 어림 시각 (보기 전용) */}
        <details className="mt-3 rounded-lg border border-line">
          <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-semibold text-ink">
            기사별 노선 펼쳐 보기 <span className="font-normal text-muted">(아파트 순서·도착 어림 시각)</span>
          </summary>
          <div className="flex flex-col gap-3 px-4 pb-4">
            {pv.trucks
              .filter((k) => k.trips.some((id) => tripById[id]))
              .map((k) => {
                let at = toMinutes(departTime);
                return (
                  <div key={k.id} className="rounded-md bg-canvas px-3 py-2">
                    <b className="text-[13.5px]">{k.name}</b> <span className="text-[12px] text-muted">{tonLabel(k.capacityKg)} 차</span>
                    {k.trips
                      .filter((id) => tripById[id])
                      .map((id, n) => {
                        const t = tripById[id];
                        const start = at;
                        const times = plan.timesOf(t, start);
                        at = times.back + reloadMin;
                        return (
                          <div key={id} className="mt-1.5">
                            <div className="text-[12.5px] font-semibold text-brand-navy">
                              {n + 1}노선 · {REGION_BY_ID[t.regionId]?.name} · {tonLabel(t.loadKg)} · {fromMinutes(start)} 출발 → 복귀 약 {fromMinutes(times.back)}
                            </div>
                            <ol className="mt-0.5 flex flex-col gap-0.5 text-[12.5px]">
                              {t.stops.map((x, i) => (
                                <li key={`${x.stopId}-${i}`} className="flex gap-2">
                                  <span className="w-4 text-right font-bold text-muted">{i + 1}</span>
                                  <span className="w-12 text-muted">{fromMinutes(times.arrive[i])}</span>
                                  <span className="min-w-0 flex-1 truncate">{stopById[x.stopId]?.apartment}</span>
                                  <span className="text-muted">{formatKg(x.pieceKg)}</span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        );
                      })}
                  </div>
                );
              })}
          </div>
        </details>

        <div className="mt-4 flex items-center gap-3">
          <button type="button" className={`${btn.primary} ml-auto`} disabled={plan.trips.length === 0 || active.length === 0 || !!running} onClick={runOrWarn}>
            {running ?? `이 계획으로 배차 (기사 ${active.length}명 · 노선 ${plan.trips.length - pv.unassigned.length}개)`}
          </button>
        </div>

        {warnOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setWarnOpen(false)}>
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="warn-title"
              className="w-full max-w-[520px] rounded-xl bg-white p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id="warn-title" className="flex items-center gap-2 text-[17px] font-extrabold text-[#8f1d1d]">
                <span aria-hidden>⚠</span> 못 가는 곳이 {leftStops.size}곳 있습니다
              </h3>
              <p className="mt-2 text-[13.5px] text-ink">
                기사 {active.length}명으로 못 보내는 노선 {pv.unassigned.length}개 → 이대로 배차하면 <b>추가 기사</b>에게 배정
              </p>
              <ul className="mt-3 max-h-[220px] space-y-1.5 overflow-y-auto rounded-lg bg-[#fdecec] px-4 py-3 text-[13px] text-[#8f1d1d]">
                {leftList.map((l, i) => (
                  <li key={i}>
                    <span className={badge.blocked}>{l.reason}</span> {l.region} · {tonLabel(l.kg)} · {l.names.join(", ")}
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex justify-end gap-2">
                <button ref={backRef} type="button" className={btn.primary} onClick={() => setWarnOpen(false)}>
                  돌아가서 조정하기
                </button>
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => {
                    setWarnOpen(false);
                    onRun();
                  }}
                >
                  추가 기사로 배차
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

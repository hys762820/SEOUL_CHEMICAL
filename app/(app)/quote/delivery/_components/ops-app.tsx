"use client";

import { useMemo, useState } from "react";
import { checkServices } from "../actions";
import { opsAlerts, SERVICES, type BillingSetting, type HealthResult, type HealthSnapshot, type Maintainer, type Service, type ServiceId } from "../_lib/billing";
import { loadBilling, loadHealth, loadMaintainer, loadParallel, maintainerSet, saveBilling, saveHealth, saveMaintainer, saveParallel } from "../_lib/ops-store";
import { EMPTY_SIDE, MIN_DAYS, summarize, upsertDay, type ParallelDay, type Side } from "../_lib/parallel";
import { badge, btn, input, sectionTitle } from "./ui";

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

export function OpsApp({ today }: { today: string }) {
  const [health, setHealth] = useState<HealthSnapshot | null>(() => loadHealth());
  const [billing, setBilling] = useState<Partial<Record<ServiceId, BillingSetting>>>(() => loadBilling());
  const [maintainer, setMaintainer] = useState<Maintainer>(() => loadMaintainer());
  const [days, setDays] = useState<ParallelDay[]>(() => loadParallel());
  const [checking, setChecking] = useState(false);
  const [savedAt, setSavedAt] = useState("");

  const alerts = useMemo(() => opsAlerts({ today, health, settings: billing, maintainer }), [today, health, billing, maintainer]);
  const summary = useMemo(() => summarize(days, maintainerSet(maintainer)), [days, maintainer]);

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

  const setDaysSaved = (next: ParallelDay[]) => {
    setDays(next);
    saveParallel(next);
  };

  return (
    <div className="flex flex-col gap-4">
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
          <p className="text-[13px] text-[#1e7a3c]">✓ 충전·결제·담당자 모두 문제없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {alerts.map((a) => (
              <li key={a.title} className={`flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-[13px] ${a.level === "red" ? "border border-[#f3b4b4] bg-[#fdecec] text-[#8f1d1d]" : "border border-[#f0d9a8] bg-[#fff8e8] text-[#7a5200]"}`}>
                <b>{a.level === "red" ? "⚠ " : ""}{a.title}</b>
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
        <p className="mt-2 text-[12px] text-faint">배차 화면을 열면 하루 한 번 자동 점검합니다. 빨간 경고는 배차 화면 맨 위에도 뜹니다.</p>
      </section>

      {/* ── 결제·충전 현황 ── */}
      <section className="rounded-xl border border-line bg-white px-5 py-4">
        <h2 className={sectionTitle}>결제·충전 현황</h2>
        <p className="mb-3 text-[12.5px] text-muted">
          돈이 드는 곳만 따로 봅니다. <b>구독·후불</b>은 결제 카드 만료월을 적어 두면 30일 전에 알려 줍니다. <b>카카오 비즈월렛</b>을 충전식으로 쓰면 잔액을 적어 두세요. 기준보다 적으면
          &quot;충전 필요&quot;가 뜹니다. 사용 한도를 넘어 막히면 자동 점검이 잡아 빨간 경고를 띄웁니다.
        </p>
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
                      {paid && (
                        <label className="flex items-center gap-1">
                          결제 카드 만료
                          <input type="month" className={`${input} w-[140px]`} value={st.cardExpires ?? ""} onChange={(e) => setBill(s.id, { cardExpires: e.target.value || undefined })} />
                        </label>
                      )}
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
                      <a href={s.payUrl} target="_blank" rel="noopener noreferrer" className="ml-auto font-bold text-brand-sky hover:underline">
                        {s.billing === "선불 충전" || s.prepaid ? "충전·결제" : paid ? "결제 관리" : "콘솔"} ↗
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
        <p className="text-[12px] text-faint">
          예상 비용 (회사 업무용, 하루 약 30곳 기준): 공통 월 약 6.5만 원 · 배차 전용 성수기 월 약 1.7만 원 (TMAP) · 비수기 거의 0원. 값은 이 브라우저에만 저장됩니다 (키 값은 저장하지
          않음).
        </p>
      </section>

      {/* ── 유지보수 담당 ── */}
      <section className="rounded-xl border border-line bg-white px-5 py-4">
        <h2 className={sectionTitle}>
          유지보수 담당
          {maintainerSet(maintainer) ? <span className={badge.ok}>지정됨</span> : <span className={badge.differ}>미지정</span>}
        </h2>
        <p className="mb-3 text-[12.5px] text-muted">오류가 나거나 키·결제 문제가 생기면 연락할 사람입니다. 배차 화면 맨 위에 항상 보입니다. 계약 끝나는 날을 적으면 30일 전부터 알려 줍니다.</p>
        <form
          className="grid gap-2 md:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveMaintainer(maintainer);
            setSavedAt(new Date().toLocaleTimeString("ko-KR"));
          }}
        >
          {(
            [
              ["name", "이름", "text"],
              ["org", "소속 (업체·부서)", "text"],
              ["phone", "전화", "tel"],
              ["email", "이메일", "email"],
              ["contractUntil", "유지보수 계약 끝나는 날", "date"],
              ["note", "맡는 범위 (예: 오류 수정, 키·결제 관리)", "text"],
            ] as const
          ).map(([k, label, type]) => (
            <label key={k} className="flex flex-col gap-1 text-[12.5px] text-muted">
              {label}
              <input type={type} className={input} value={maintainer[k]} onChange={(e) => setMaintainer({ ...maintainer, [k]: e.target.value })} />
            </label>
          ))}
          <div className="flex items-center gap-2 md:col-span-3">
            <button type="submit" className={btn.primary}>
              저장
            </button>
            {savedAt && <span className="text-[12px] text-[#1e7a3c]">저장됨 {savedAt}</span>}
          </div>
        </form>
      </section>

      {/* ── 루티 병행 비교 ── */}
      <section className="rounded-xl border border-line bg-white px-5 py-4">
        <h2 className={sectionTitle}>
          루티 병행 비교
          {summary.ready ? <span className={badge.ok}>전환 조건 충족</span> : <span className={badge.differ}>전환 조건 미충족</span>}
        </h2>
        <p className="mb-3 text-[12.5px] text-muted">
          같은 날 같은 주문을 루티와 이 앱에 둘 다 넣고 결과를 적습니다. 우리 쪽 노선 수·총 거리는 배차 결과 화면의 [병행 비교에 오늘 결과 기록]으로 자동으로 들어옵니다. 도착 오차는 실제 도착
          시각과 예정 시각의 차이(분)를 곳마다 재서 평균을 적습니다 (기사 전화나 출고지시서에 적어 둔 시각).
        </p>

        <ul className="mb-4 grid gap-1.5 md:grid-cols-2">
          {summary.checks.map((c) => (
            <li key={c.key} className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[13px] ${c.pass ? "border-[#b9e2c6] bg-[#f1faf4]" : "border-line bg-canvas"}`}>
              <b className={c.pass ? "text-[#1e7a3c]" : "text-[#b42318]"}>{c.pass ? "✓" : "✗"}</b>
              <span>
                <b className="text-ink">{c.label}</b>
                <br />
                <span className="text-[12px] text-muted">{c.detail}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-[12.5px]">
            <thead className="text-muted">
              <tr className="border-b border-line text-left">
                <th className="py-1.5" rowSpan={2}>날짜</th>
                <th rowSpan={2}>배송 곳</th>
                <th colSpan={4} className="text-center text-[#7a5200]">루티</th>
                <th colSpan={4} className="text-center text-brand-navy">우리 앱</th>
                <th rowSpan={2}>메모</th>
                <th rowSpan={2} />
              </tr>
              <tr className="border-b border-line text-left text-[11.5px]">
                {["노선", "km", "고친 횟수", "도착 오차(분)", "노선", "km", "고친 횟수", "도착 오차(분)"].map((h, i) => (
                  <th key={i} className="py-1 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date} className="border-b border-line-soft">
                  <td className="py-1.5 font-semibold tabular-nums">{d.date}</td>
                  <td>
                    <Num key={`s-${d.stops}`} value={d.stops} onChange={(v) => setDaysSaved(upsertDay(days, d.date, { stops: v }))} />
                  </td>
                  {(["routi", "ours"] as const).map((side) =>
                    (["routes", "km", "edits", "etaErrMin"] as (keyof Side)[]).map((k) => (
                      <td key={`${side}-${k}`}>
                        <Num key={`${side}-${k}-${d[side][k]}`} value={d[side][k]} better={betterCell(d, side, k)} onChange={(v) => setDaysSaved(upsertDay(days, d.date, { [side]: { [k]: v } }))} />
                      </td>
                    )),
                  )}
                  <td>
                    <input className={`${input} w-[160px]`} value={d.memo} onChange={(e) => setDaysSaved(upsertDay(days, d.date, { memo: e.target.value }))} />
                  </td>
                  <td>
                    <button type="button" className={btn.small} onClick={() => confirm(`${d.date} 기록을 지울까요?`) && setDaysSaved(days.filter((x) => x.date !== d.date))}>
                      지우기
                    </button>
                  </td>
                </tr>
              ))}
              {days.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-6 text-center text-muted">
                    아직 기록이 없습니다. 아래에서 날짜를 추가하거나, 배차 결과 화면에서 [병행 비교에 오늘 결과 기록]을 누르세요.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <AddDay today={today} onAdd={(date) => setDaysSaved(upsertDay(days, date, { routi: { ...EMPTY_SIDE }, ours: {} }))} />

        {summary.metrics.some((m) => m.n > 0) && (
          <table className="mt-4 w-full max-w-[640px] text-[13px]">
            <thead className="text-[12px] text-muted">
              <tr className="border-b border-line text-left">
                <th className="py-1.5">평균 (두 쪽 다 적은 날만)</th>
                <th>루티</th>
                <th>우리 앱</th>
                <th>날 수</th>
              </tr>
            </thead>
            <tbody>
              {summary.metrics.map((m) => (
                <tr key={m.key} className="border-b border-line-soft">
                  <td className="py-1.5">{m.label}</td>
                  <td>{m.routi ?? "—"}{m.routi != null ? m.unit : ""}</td>
                  <td className={m.ours != null && m.routi != null ? (m.ours <= m.routi ? "font-bold text-[#1e7a3c]" : "font-bold text-[#b42318]") : ""}>
                    {m.ours ?? "—"}{m.ours != null ? m.unit : ""}
                  </td>
                  <td>{m.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-[12px] text-faint">전환 기준: 운행일 {MIN_DAYS}일 이상, 노선 수·총 거리가 루티와 같거나 적음, 도착 오차가 루티보다 작음, 유지보수 담당 지정. 모두 ✓ 이면 전환을 검토합니다.</p>
      </section>
    </div>
  );
}

/** 이 칸에서 우리 앱이 더 나으면 초록, 나쁘면 빨강 (적을수록 좋음) */
function betterCell(d: ParallelDay, side: "routi" | "ours", k: keyof Side): boolean | undefined {
  if (side !== "ours" || d.routi[k] == null || d.ours[k] == null) return undefined;
  return (d.ours[k] as number) <= (d.routi[k] as number);
}

function Num({ value, onChange, better }: { value: number | null; onChange: (v: number | null) => void; better?: boolean }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  return (
    <input
      inputMode="decimal"
      className={`${input} w-[64px] tabular-nums ${better === true ? "border-[#7cc394] text-[#1e7a3c]" : better === false ? "border-[#e8958c] text-[#b42318]" : ""}`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const t = text.trim();
        const n = t === "" ? null : Number(t);
        if (n === null || Number.isFinite(n)) onChange(n);
        else setText(value == null ? "" : String(value));
      }}
    />
  );
}

function AddDay({ today, onAdd }: { today: string; onAdd: (date: string) => void }) {
  const [date, setDate] = useState(today);
  return (
    <div className="mt-2 flex items-center gap-2 text-[12.5px]">
      <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
      <button type="button" className={btn.secondary} disabled={!date} onClick={() => onAdd(date)}>
        날짜 추가
      </button>
    </div>
  );
}

"use client";

// 기사 관리 (배차 운영 관리 화면). 기사 한 명씩 DB 에 저장한다 (actions.ts saveDriver).
// 배차 계획에서는 여기 등록한 기사 중 오늘 나올 사람만 고른다.
// 휴대폰은 개인정보: 회사 DB 에만 두고 샘플·코드에는 넣지 않는다.

import { useEffect, useState, type ReactNode } from "react";
import { loadDriverList, removeDriver, saveDriver } from "../actions";
import { driverWarnings, EMPLOYMENT_LABEL, formatPhone, VEHICLE_TYPES } from "../_lib/drivers";
import { AREA_GROUPS, tonLabel, type Driver } from "../_lib/fleet";
import { DateField } from "./date-field";
import { badge, btn, input, sectionTitle } from "./ui";

type Row = Driver & { dirty?: boolean; isNew?: boolean };

function areaOf(d: Driver): string {
  const key = [...d.regions].sort().join(",");
  return AREA_GROUPS.find((g) => [...g.regions].sort().join(",") === key)?.id ?? "all";
}

/** cm·kg 값 ↔ 화면의 m·톤 글자 */
const toText = (v: number | undefined, div: number) => (v == null ? "" : String(Number((v / div).toFixed(2))));
const fromText = (t: string, mul: number): number | undefined => {
  const n = Number(t.trim().replace(",", "."));
  return t.trim() === "" || !Number.isFinite(n) ? undefined : Math.round(n * mul);
};

export function DriverAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadDriverList().then((r) => {
      if (!alive) return;
      if (r.ok) setRows(r.drivers);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, []);

  const patch = (id: string, p: Partial<Row>) => setRows((list) => list?.map((r) => (r.id === id ? { ...r, ...p, dirty: true } : r)) ?? null);

  async function save(r: Row) {
    setBusy(r.id);
    setError(null);
    const driver: Driver = { ...r };
    delete (driver as Row).dirty;
    delete (driver as Row).isNew;
    const res = await saveDriver({ ...driver, phone: driver.phone ? formatPhone(driver.phone) : undefined });
    setBusy(null);
    if (!res.ok) return setError(`${r.name}: ${res.error}`);
    setRows((list) => list?.map((x) => (x.id === r.id ? { ...x, phone: driver.phone ? formatPhone(driver.phone) : undefined, dirty: false, isNew: false } : x)) ?? null);
    setSavedId(r.id);
  }

  async function remove(r: Row) {
    if (!window.confirm(`${r.name} 기사를 지울까요?\n\n이미 확정한 회전은 기사 이름을 따로 갖고 있어 그대로 남습니다.`)) return;
    if (r.isNew) return setRows((list) => list?.filter((x) => x.id !== r.id) ?? null);
    setBusy(r.id);
    const res = await removeDriver(r.id);
    setBusy(null);
    if (!res.ok) return setError(`${r.name}: ${res.error}`);
    setRows((list) => list?.filter((x) => x.id !== r.id) ?? null);
  }

  const add = () =>
    setRows((list) => [
      ...(list ?? []),
      { id: `d${Date.now()}`, name: `기사 ${(list?.length ?? 0) + 1}`, capacityKg: 5000, regions: [], active: true, dirty: true, isNew: true },
    ]);

  const missingPhone = rows?.filter((r) => !r.phone?.trim()).length ?? 0;

  return (
    <section id="drivers" className="scroll-mt-20 rounded-xl border border-line bg-white px-5 py-4">
      <h2 className={sectionTitle}>
        기사 관리
        {rows && <span className={badge.info}>{rows.length}명</span>}
        {missingPhone > 0 && <span className={badge.differ}>휴대폰 없음 {missingPhone}명</span>}
        <button type="button" className={`${btn.secondary} ml-auto`} onClick={add} disabled={!rows}>
          + 기사 추가
        </button>
      </h2>
      <p className="mb-3 text-[12.5px] text-muted">
        한 번 등록하면 계속 씁니다. 배차 계획에서는 여기 있는 기사 중 <b>오늘 나올 사람만</b> 고릅니다. <b>휴대폰</b>은 회전 안내 문자, <b>차량번호</b>는 출고지시서, <b>차 높이·길이·총중량</b>은 TMAP
        화물차 경로(높이·중량 제한 길 피하기)에 쓰입니다. 비워 두면 차 톤수 기본값(높이 3.5m)을 씁니다. 위치 동의 날짜가 없으면 기사 위치를 받지 않습니다.
      </p>
      {error && <p className="mb-2 rounded-md border border-[#f3b4b4] bg-[#fdecec] px-3 py-2 text-[13px] text-[#8f1d1d]">{error}</p>}
      {!rows && !error && <p className="text-[13px] text-muted">기사 목록을 불러오는 중…</p>}
      {rows?.length === 0 && <p className="text-[13px] text-muted">아직 등록한 기사가 없습니다. [+ 기사 추가]를 누르세요.</p>}

      <div className="grid gap-3 xl:grid-cols-2">
        {rows?.map((r) => {
          const warn = driverWarnings(r);
          return (
            <article key={r.id} className={`rounded-lg border px-3 py-3 ${r.dirty ? "border-brand-sky bg-brand-sky-pale/30" : "border-line"}`}>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <input className={`${input} w-[200px] font-bold`} value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} aria-label="기사 이름" />
                <span className={badge.info}>{tonLabel(r.capacityKg)}</span>
                {r.employment && <span className={badge.neutral}>{EMPLOYMENT_LABEL[r.employment]}</span>}
                {warn.map((w) => (
                  <span key={w} className={badge.differ}>
                    {w}
                  </span>
                ))}
                {savedId === r.id && !r.dirty && <span className={badge.ok}>저장됨</span>}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[12px] text-muted sm:grid-cols-3">
                <Field label="휴대폰">
                  <input type="tel" className={input} placeholder="010-0000-0000" value={r.phone ?? ""} onChange={(e) => patch(r.id, { phone: e.target.value })} />
                </Field>
                <Field label="차량번호">
                  <input className={input} placeholder="00가0000" value={r.vehicleNo ?? ""} onChange={(e) => patch(r.id, { vehicleNo: e.target.value })} />
                </Field>
                <Field label="차 톤수">
                  <select className={input} value={r.capacityKg} onChange={(e) => patch(r.id, { capacityKg: Number(e.target.value) })}>
                    {[4500, 4700, 5000].map((kg) => (
                      <option key={kg} value={kg}>
                        {tonLabel(kg)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="차 종류">
                  <select className={input} value={r.vehicleType ?? ""} onChange={(e) => patch(r.id, { vehicleType: e.target.value || undefined })}>
                    <option value="">모름</option>
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="차 높이 (m)">
                  <NumText value={toText(r.heightCm, 100)} placeholder="3.5" onCommit={(t) => patch(r.id, { heightCm: fromText(t, 100) })} />
                </Field>
                <Field label="차 길이 (m)">
                  <NumText value={toText(r.lengthCm, 100)} placeholder="8.2" onCommit={(t) => patch(r.id, { lengthCm: fromText(t, 100) })} />
                </Field>
                <Field label="총중량 (톤, 차+짐)">
                  <NumText value={toText(r.totalKg, 1000)} placeholder="11.5" onCommit={(t) => patch(r.id, { totalKg: fromText(t, 1000) })} />
                </Field>
                <Field label="주 방면">
                  <select className={input} value={areaOf(r)} onChange={(e) => patch(r.id, { regions: AREA_GROUPS.find((g) => g.id === e.target.value)?.regions ?? [] })}>
                    {AREA_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="정직원 / 용달">
                  <select className={input} value={r.employment ?? ""} onChange={(e) => patch(r.id, { employment: (e.target.value || undefined) as Driver["employment"] })}>
                    <option value="">모름</option>
                    <option value="direct">{EMPLOYMENT_LABEL.direct} (늘 나옴)</option>
                    <option value="contract">{EMPLOYMENT_LABEL.contract} (필요할 때 부름)</option>
                  </select>
                </Field>
                <Field label="위치 수집 동의한 날">
                  <DateField className={input} value={r.locationConsentOn ?? ""} onChange={(e) => patch(r.id, { locationConsentOn: e.target.value || undefined })} />
                </Field>
                <Field label="메모 (오전만, 지게차 있음 등)" wide>
                  <input className={input} value={r.memo ?? ""} onChange={(e) => patch(r.id, { memo: e.target.value })} />
                </Field>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" className={btn.primary} disabled={!r.dirty || busy === r.id} onClick={() => save(r)}>
                  {busy === r.id ? "저장 중…" : "저장"}
                </button>
                <button type="button" className={`${btn.small} ml-auto`} disabled={busy === r.id} onClick={() => remove(r)}>
                  지우기
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-3 text-[12px] text-faint">
        휴대폰은 회사 DB 에만 저장하고 이 브라우저에는 남기지 않습니다. 기사 위치를 받으려면 기사 본인의 위치정보 수집 동의가 먼저 필요합니다. 배차 화면을 열어 둔 채 여기서 바꿨으면 배차 화면을 새로
        고침하세요.
      </p>
    </section>
  );
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`flex flex-col gap-0.5 ${wide ? "col-span-2 sm:col-span-3" : ""}`}>
      {label}
      {children}
    </label>
  );
}

/** 소수 입력: 적은 글자는 그대로 두고("3." 등), 값은 바로 반영 */
function NumText({ value, placeholder, onCommit }: { value: string; placeholder: string; onCommit: (t: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <input
      inputMode="decimal"
      className={input}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onCommit(e.target.value);
      }}
    />
  );
}

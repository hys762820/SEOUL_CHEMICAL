"use client";

// 창고 관리 (배차 계획 → 🏭 출고 창고 → [창고 관리] 창): 창고 목록. 이름 · 주소(도로명 주소 검색 또는 직접 입력).
// 기본 창고는 없다: 품목마다 창고를 고른다 (line-depots-table.tsx).
// 저장할 때 주소로 위치를 찾아 보고, 못 찾으면 저장하지 않는다 (좌표는 저장 안 함).

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useEffect, useState } from "react";
import { geocodeAddresses, loadDepots, removeDepot, saveDepot } from "../actions";
import type { Depot, MinRange } from "../_lib/depots";
import { fromMinutes, toMinutes } from "../_lib/dispatch";
import { AddressSearchButton } from "./address-search-button";
import { btn, input, sectionTitle } from "./ui";

const blank = (): Depot => ({ id: `depot-${Date.now().toString(36)}`, name: "", address: "", isDefault: false, hours: null, lunch: null, loadMin: null });

/** 목록에 보이는 상차 시간 한 줄 */
export function hoursText(d: Depot): string {
  const parts = [d.hours ? `상차 ${fromMinutes(d.hours.from)}~${fromMinutes(d.hours.to)}` : "상차 시간 제한 없음"];
  if (d.lunch) parts.push(`점심 ${fromMinutes(d.lunch.from)}~${fromMinutes(d.lunch.to)} 안 됨`);
  if (d.loadMin != null) parts.push(`싣는 데 ${d.loadMin}분`);
  return parts.join(" · ");
}

/** 상차 시간 · 점심: [제한 없음/없음 ▾] 또는 [시간 정하기] + 시작~끝 */
function RangeField({ label, none, value, preset, onChange }: { label: string; none: string; value: MinRange | null | undefined; preset: MinRange; onChange: (r: MinRange | null) => void }) {
  const time = `${input} h-8 w-[104px]`;
  return (
    <label className="flex flex-wrap items-center gap-1.5 text-sub font-semibold text-muted">
      {label}
      <select className={`${input} h-8 w-[140px]`} value={value ? "set" : ""} onChange={(e) => onChange(e.target.value ? preset : null)} aria-label={label}>
        <option value="">{none}</option>
        <option value="set">시간 정하기</option>
      </select>
      {value && (
        <span className="flex items-center gap-1 text-ink">
          <input type="time" className={time} value={fromMinutes(value.from)} onChange={(e) => e.target.value && onChange({ ...value, from: toMinutes(e.target.value) })} aria-label={`${label} 시작`} />~
          <input type="time" className={time} value={fromMinutes(value.to)} onChange={(e) => e.target.value && onChange({ ...value, to: toMinutes(e.target.value) })} aria-label={`${label} 끝`} />
        </span>
      )}
    </label>
  );
}

/** onChanged: 저장 · 지우기 뒤 (배차 화면이 창고 목록을 다시 읽음). startAdding: 열자마자 추가 칸 */
export function DepotAdmin({ onChanged, startAdding }: { onChanged?: () => void; startAdding?: boolean }) {
  const [list, setList] = useState<Depot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Depot | null>(() => (startAdding ? blank() : null));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const reload = () =>
    loadDepots()
      .then((r) => (r.ok ? setList(r.depots) : setError(r.error)))
      .catch(() => setError("창고를 읽지 못했습니다"));
  useEffect(() => {
    void reload();
  }, []);

  async function save() {
    if (!edit) return;
    setBusy(true);
    setError(null);
    // 주소로 위치를 찾아 본다 (못 찾으면 배차에서 못 씀)
    const g = await geocodeAddresses([edit.address.trim()]).catch(() => null);
    const found = g?.items?.[0]?.coord;
    if (!found) {
      setBusy(false);
      return setError("이 주소로 위치를 못 찾았습니다. [주소 검색]으로 골라 주세요.");
    }
    const r = await saveDepot({ ...edit, isDefault: false }).catch(() => ({ ok: false as const, error: "저장하지 못했습니다" }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setNote(`${edit.name.trim()} 저장함`);
    setEdit(null);
    await reload();
    onChanged?.();
  }

  async function remove(d: Depot) {
    if (!window.confirm(`${d.name} 창고를 지울까요? 이 창고를 고른 품목은 '고르기'로 돌아갑니다.`)) return;
    const r = await removeDepot(d.id).catch(() => ({ ok: false as const, error: "지우지 못했습니다" }));
    if (!r.ok) return setError(r.error);
    setNote(`${d.name} 지움`);
    await reload();
    onChanged?.();
  }

  return (
    <section>
      <h2 className={sectionTitle}>
        창고 관리
        <span className="text-sub font-semibold text-muted">출고 창고 표에서 품목마다 고릅니다</span>
        <button type="button" className={`${btn.secondary} ml-auto`} onClick={() => (setEdit(blank()), setError(null))} disabled={!!edit}>
          + 창고 추가
        </button>
      </h2>
      {note && <p className="mb-2 text-body font-semibold text-[#1e7a3c]">{note}</p>}
      {error && (
        <p className={`mb-2 ${NOTICE_ERROR}`}>
          <WarnIcon />
          <span>{error}</span>
        </p>
      )}
      {!list ? (
        <p className="text-body text-muted">불러오는 중…</p>
      ) : (
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="text-left text-sub text-muted">
              <th className="border-b border-line px-2 py-1.5 font-semibold">이름</th>
              <th className="border-b border-line px-2 py-1.5 font-semibold">주소</th>
              <th className="w-[130px] border-b border-line px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {!list.length && !edit && (
              <tr>
                <td colSpan={3} className="px-2 py-4 text-muted">
                  등록한 창고가 없어요. [+ 창고 추가]로 넣으세요.
                </td>
              </tr>
            )}
            {list.map((d) =>
              edit?.id === d.id ? null : (
                <tr key={d.id} className="border-b border-line-soft">
                  <td className="px-2 py-2 font-semibold">{d.name}</td>
                  <td className="px-2 py-2">
                    {d.address}
                    <span className="block text-sub text-muted">{hoursText(d)}</span>
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button type="button" className={btn.small} onClick={() => (setEdit({ ...d }), setError(null))} disabled={!!edit}>
                      수정
                    </button>{" "}
                    <button type="button" className={btn.small} onClick={() => void remove(d)} disabled={!!edit}>
                      지우기
                    </button>
                  </td>
                </tr>
              ),
            )}
            {edit && (
              <tr className="border-b border-line-soft bg-canvas">
                <td className="px-2 py-2 align-top">
                  <input className={`${input} w-full`} value={edit.name} maxLength={40} placeholder="예: A창고" onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="창고 이름" />
                </td>
                <td className="px-2 py-2 align-top">
                  <span className="flex gap-1.5">
                    <input
                      className={`${input} min-w-0 flex-1`}
                      value={edit.address}
                      maxLength={200}
                      placeholder="도로명 주소 (번지까지)"
                      onChange={(e) => setEdit({ ...edit, address: e.target.value })}
                      aria-label="창고 주소"
                    />
                    <AddressSearchButton onSelect={(a) => setEdit((x) => (x ? { ...x, address: a.roadAddr } : x))} onError={setError} className="shrink-0" />
                  </span>
                  {/* 상차 시간 · 점심 · 싣는 데 걸리는 시간 (비우면 운행 사이 상차 시간) */}
                  <span className="mt-2 flex flex-col gap-1.5">
                    <RangeField label="상차 시간" none="시간 제한 없음" value={edit.hours} preset={{ from: 7 * 60, to: 17 * 60 }} onChange={(r) => setEdit((x) => (x ? { ...x, hours: r } : x))} />
                    <RangeField label="점심 (상차 안 됨)" none="없음" value={edit.lunch} preset={{ from: 12 * 60, to: 13 * 60 }} onChange={(r) => setEdit((x) => (x ? { ...x, lunch: r } : x))} />
                    <label className="flex items-center gap-1.5 text-sub font-semibold text-muted">
                      싣는 데 걸리는 시간
                      <input
                        type="number"
                        min={0}
                        max={240}
                        step={5}
                        className={`${input} h-8 w-[80px]`}
                        value={edit.loadMin ?? ""}
                        placeholder="기본"
                        onChange={(e) => setEdit((x) => (x ? { ...x, loadMin: e.target.value === "" ? null : Number(e.target.value) } : x))}
                        aria-label="싣는 데 걸리는 시간 (분)"
                      />
                      분 <span className="font-normal">(비우면 운행 사이 상차 시간)</span>
                    </label>
                  </span>
                </td>
                <td className="px-2 py-2 text-right align-top">
                  <button type="button" className={btn.small} onClick={() => void save()} disabled={busy || !edit.name.trim() || !edit.address.trim()}>
                    {busy ? "확인 중…" : "저장"}
                  </button>{" "}
                  <button type="button" className={btn.small} onClick={() => (setEdit(null), setError(null))} disabled={busy}>
                    취소
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}

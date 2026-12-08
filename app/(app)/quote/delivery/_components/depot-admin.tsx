"use client";

// 운영 관리 → 창고: 출발지(창고) 목록. 이름 · 주소(도로명 주소 검색 또는 직접 입력) · 기본 출발지.
// 배차 계획 설정 줄의 1번째 · 2번째 출발지 · 복귀 장소 목록이 여기서 온다 (_lib/depots.ts).
// 저장할 때 주소로 위치를 찾아 보고, 못 찾으면 저장하지 않는다 (좌표는 저장 안 함).

import { useEffect, useState } from "react";
import { geocodeAddresses, loadDepots, removeDepot, saveDepot } from "../actions";
import type { Depot } from "../_lib/depots";
import { DEPOT } from "../_lib/regions";
import { AddressSearchButton } from "./address-search-button";
import { badge, btn, input, sectionTitle } from "./ui";

const blank = (): Depot => ({ id: `depot-${Date.now().toString(36)}`, name: "", address: "", isDefault: false });

export function DepotAdmin() {
  const [list, setList] = useState<Depot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Depot | null>(null);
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
    const r = await saveDepot({ ...edit, isDefault: edit.isDefault || !list?.length }).catch(() => ({ ok: false as const, error: "저장하지 못했습니다" }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setNote(`${edit.name.trim()} 저장함`);
    setEdit(null);
    await reload();
  }

  async function remove(d: Depot) {
    if (!window.confirm(`${d.name} 창고를 지울까요? 이미 확정한 운행은 그대로입니다. 이 창고를 고른 날짜는 기본 출발지로 바뀝니다.`)) return;
    const r = await removeDepot(d.id).catch(() => ({ ok: false as const, error: "지우지 못했습니다" }));
    if (!r.ok) return setError(r.error);
    setNote(`${d.name} 지움`);
    await reload();
  }

  return (
    <section className="rounded-xl border border-line bg-white px-5 py-4">
      <h2 className={sectionTitle}>
        출발지 (창고)
        <span className="text-[12.5px] font-semibold text-muted">배차 계획에서 1번째 · 2번째 출발지와 복귀 장소로 고릅니다</span>
        <button type="button" className={`${btn.secondary} ml-auto`} onClick={() => (setEdit(blank()), setError(null))} disabled={!!edit}>
          + 창고 추가
        </button>
      </h2>
      {note && <p className="mb-2 text-[13px] font-semibold text-[#1e7a3c]">{note}</p>}
      {error && <p className="mb-2 text-[13px] font-semibold text-[#b42318]">{error}</p>}
      {!list ? (
        <p className="text-[13px] text-muted">불러오는 중…</p>
      ) : (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-muted">
              <th className="border-b border-line px-2 py-1.5 font-semibold">이름</th>
              <th className="border-b border-line px-2 py-1.5 font-semibold">주소</th>
              <th className="w-[90px] border-b border-line px-2 py-1.5 font-semibold">기본</th>
              <th className="w-[130px] border-b border-line px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {!list.length && !edit && (
              <tr>
                <td colSpan={4} className="px-2 py-4 text-muted">
                  등록한 창고가 없어 기본 창고({DEPOT.name})에서 출발합니다. [+ 창고 추가]로 넣으세요.
                </td>
              </tr>
            )}
            {list.map((d) =>
              edit?.id === d.id ? null : (
                <tr key={d.id} className="border-b border-line-soft">
                  <td className="px-2 py-2 font-semibold">{d.name}</td>
                  <td className="px-2 py-2">{d.address}</td>
                  <td className="px-2 py-2">{d.isDefault && <span className={badge.info}>기본</span>}</td>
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
                </td>
                <td className="px-2 py-2 align-top">
                  <label className="flex cursor-pointer items-center gap-1.5 pt-1">
                    <input type="checkbox" className="accent-brand-navy" checked={edit.isDefault} onChange={(e) => setEdit({ ...edit, isDefault: e.target.checked })} />
                    기본
                  </label>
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

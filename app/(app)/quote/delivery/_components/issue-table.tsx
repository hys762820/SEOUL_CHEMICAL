"use client";

import { useEffect, useState } from "react";
import { findPlaceAddress } from "../actions";
import { REGION_BY_ID, REGIONS, regionFromAdmin } from "../_lib/regions";
import { formatKg, itemSummary } from "../_lib/stops";
import { ISSUE_LABEL, type IssueCode, type Stop } from "../_lib/types";
import { AddressSearchButton } from "./address-search-button";
import { badge, btn, input } from "./ui";

export type StopFix = {
  address: string;
  /** kg. 빈칸이면 그대로 */
  weightKg: number | null;
  /** 빈칸이면 주소로 다시 정함 */
  regionId: string | null;
  unloadMethod: string;
};

/**
 * 확인 필요 리스트. 주소·무게·권역·하차 방식을 고치고 [반영]을 누르면 다시 확인해서
 * 문제가 없으면 배송 대상으로 넘어간다.
 */
export function IssueTable({
  stops,
  onApply,
  confirmedLabel,
}: {
  stops: Stop[];
  onApply: (stopId: string, fix: StopFix) => Promise<void>;
  /** 배송일이 확정된 곳이면 "11/29 확정됨" 같은 글자 */
  confirmedLabel?: (s: Stop) => string | null;
}) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setClosed((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  if (stops.length === 0) {
    return <p className="py-4 text-center text-[13px] text-muted">확인할 건이 없습니다.</p>;
  }
  // 권역(설명서 3장 15개)별로 묶는다. 주소가 없거나 권역 밖이라 권역을 모르는 곳은 맨 끝 "권역 모름"
  const groups = [...REGIONS, null]
    .map((region) => ({
      region,
      list: stops.filter((s) => (region ? s.regionId === region.id : !s.regionId || !REGION_BY_ID[s.regionId])),
    }))
    .filter((g) => g.list.length > 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="py-2 pr-2 font-semibold">아파트 · 원래 주소</th>
            <th className="py-2 pr-2 font-semibold">문제</th>
            <th className="py-2 pr-2 font-semibold">주소 고치기</th>
            <th className="py-2 pr-2 font-semibold">무게(kg)</th>
            <th className="py-2 pr-2 font-semibold">권역</th>
            <th className="py-2 pr-2 font-semibold">하차</th>
            <th className="py-2 font-semibold" />
          </tr>
        </thead>
        {groups.map(({ region, list }) => {
          const key = region?.id ?? "none";
          const open = !closed.has(key);
          const counts = new Map<IssueCode, number>();
          list.forEach((s) => s.issues.forEach((i) => counts.set(i, (counts.get(i) ?? 0) + 1)));
          return (
            <tbody key={key}>
              <tr className="border-t-2 border-line bg-[#f3f6fb]">
                <td colSpan={7} className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="flex cursor-pointer items-center gap-2 text-left" onClick={() => toggle(key)} aria-expanded={open}>
                      <span className="w-3 text-[11px] text-muted">{open ? "▼" : "▶"}</span>
                      <span className="size-2.5 rounded-full" style={{ background: region?.color ?? "#adb5bd" }} />
                      <b className="text-[14px] text-ink">{region?.name ?? "권역 모름 (주소 없음·권역 밖)"}</b>
                    </button>
                    <span className="text-[12.5px] text-muted">{list.length}곳</span>
                    {[...counts].map(([code, n]) => (
                      <span key={code} className={badge.issue}>
                        {ISSUE_LABEL[code]} {n}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
              {open && list.map((s) => <IssueRow key={s.id} stop={s} onApply={onApply} confirmed={confirmedLabel?.(s) ?? null} />)}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function IssueRow({
  stop,
  onApply,
  confirmed,
}: {
  stop: Stop;
  onApply: (id: string, fix: StopFix) => Promise<void>;
  confirmed: string | null;
}) {
  const [address, setAddress] = useState(stop.address);
  const [weight, setWeight] = useState(stop.issues.includes("unknown-weight") ? "" : String(stop.weightKg));
  const [regionId, setRegionId] = useState(stop.regionFixed ? (stop.regionId ?? "") : "");
  const [unloadMethod, setUnloadMethod] = useState(stop.unloadMethod);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /** 업체명으로 찾은 주소 (찾는 중이면 "searching") */
  const [found, setFound] = useState<{ placeName: string; roadAddress: string } | "searching" | "none" | null>(null);

  // 주소가 없으면 업체·단지 이름 + 적힌 지역으로 찾아서 주소 칸에 넣어 둔다. 담당자가 보고 [반영]해야 쓰인다.
  const noAddress = stop.issues.includes("no-address");
  useEffect(() => {
    if (!noAddress) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 찾는 중 표시
    setFound("searching");
    findPlaceAddress(stop.apartment, `${stop.regionText} ${stop.address}`).then((hit) => {
      if (!alive) return;
      if (!hit) return setFound("none");
      setFound(hit);
      setAddress(hit.roadAddress);
      const r = regionFromAdmin(hit.sido, hit.sgg);
      if (r) setRegionId(r);
    });
    return () => {
      alive = false;
    };
  }, [stop.id, stop.apartment, stop.regionText, stop.address, noAddress]);

  async function apply() {
    setBusy(true);
    setMsg(null);
    const w = weight.trim() === "" ? null : Number(weight.replace(/,/g, ""));
    if (w != null && (!Number.isFinite(w) || w <= 0)) {
      setMsg("무게는 0보다 큰 숫자(kg)로 넣어 주세요.");
      setBusy(false);
      return;
    }
    await onApply(stop.id, { address: address.trim(), weightKg: w, regionId: regionId || null, unloadMethod });
    setBusy(false);
  }

  return (
    <tr className="border-b border-line-soft align-top">
      <td className="py-2 pr-2">
        <div className="font-semibold">{stop.apartment}</div>
        <div className="text-[12px] text-faint">{stop.address || stop.regionText || "(주소 없음)"}</div>
        <div className="text-[12px] text-faint">{itemSummary(stop)}</div>
      </td>
      <td className="py-2 pr-2">
        <div className="flex flex-wrap gap-1">
          {confirmed && (
            <span className={badge.info} title="배송일을 확정했지만 이 문제를 고쳐야 배차에 들어갑니다">
              {confirmed}
            </span>
          )}
          {stop.issues.map((i) => (
            <span key={i} className={badge.issue}>
              {ISSUE_LABEL[i]}
            </span>
          ))}
        </div>
        {msg && <p className="mt-1 text-[12px] text-[#b42318]">{msg}</p>}
        {found === "searching" && <p className="mt-1 text-[12px] text-muted">업체명으로 주소 찾는 중…</p>}
        {found === "none" && <p className="mt-1 text-[12px] text-muted">업체명으로 주소를 못 찾았습니다. [검색]으로 직접 찾아 주세요.</p>}
        {found && typeof found === "object" && (
          <p className="mt-1 max-w-[220px] text-[12px] text-brand-navy">
            업체명으로 찾음: <b>{found.placeName}</b>
            <br />
            맞는지 보고 [반영]을 누르세요.
          </p>
        )}
      </td>
      <td className="py-2 pr-2">
        <div className="flex gap-1">
          <input className={`${input} w-[260px]`} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="도로명주소" />
          <AddressSearchButton
            label="검색"
            onSelect={(a) => {
              setAddress(a.roadAddr);
              const r = regionFromAdmin(a.siNm, a.sggNm);
              if (r) setRegionId(r);
            }}
            onError={setMsg}
          />
        </div>
      </td>
      <td className="py-2 pr-2">
        <input
          className={`${input} w-[90px] text-right`}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder={stop.weightKg > 0 ? formatKg(stop.weightKg) : "kg"}
          inputMode="numeric"
        />
      </td>
      <td className="py-2 pr-2">
        <select className={`${input} w-[150px]`} value={regionId} onChange={(e) => setRegionId(e.target.value)}>
          <option value="">주소로 자동</option>
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-2">
        <select className={`${input} w-[96px]`} value={unloadMethod} onChange={(e) => setUnloadMethod(e.target.value)}>
          {[...new Set([stop.unloadMethod, "수작업", "지게차", "택배"].filter(Boolean))].map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2">
        <button type="button" className={btn.secondary} onClick={apply} disabled={busy}>
          {busy ? "확인 중…" : "반영"}
        </button>
      </td>
    </tr>
  );
}

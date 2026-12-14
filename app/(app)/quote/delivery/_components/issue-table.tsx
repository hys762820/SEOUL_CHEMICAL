"use client";

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useEffect, useState } from "react";
import { findPlaceAddress, geocodeAddresses } from "../actions";
import { REGION_BY_ID, REGIONS } from "../_lib/regions";
import { findIssues, formatKg, itemSummary, newAreaLabel } from "../_lib/stops";
import { ISSUE_ACTION, ISSUE_HELP, ISSUE_LABEL, type IssueCode, type Stop } from "../_lib/types";
import { AddressSearchButton } from "./address-search-button";
import { buttonClass } from "@/lib/shared/button-style";
import { badge, btn, input, rowToggle } from "./ui";

/** 확인 필요 표의 입력 칸·버튼 높이 (모두 같게) */
// 같은 줄의 입력칸·고르기 칸과 높이를 맞춘다(36px). 버튼 규격의 32px보다 우선
const cell = "!h-9";

export type StopFix = {
  address: string;
  /** kg. 빈칸이면 그대로 */
  weightKg: number | null;
  unloadMethod: string;
};

/**
 * 확인 필요 리스트. 주소·무게·하차 방식을 고치고 [반영]을 누르면 다시 확인해서
 * 문제가 없으면 배송 대상으로 넘어간다.
 */
export function IssueTable({
  stops,
  onApply,
  confirmedLabel,
  onRemove,
}: {
  stops: Stop[];
  onApply: (stopId: string, fix: StopFix) => Promise<void>;
  /** 배차 목록에서 빼기 (대기 목록으로). 날짜에 넣은 곳만 */
  onRemove?: (s: Stop) => void;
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
    return <p className="py-4 text-center text-body text-muted">확인할 건이 없습니다.</p>;
  }
  // 권역(설명서 3장 15개)별로 묶는다. 주소가 없거나 새 지역이라 권역을 모르는 곳은 맨 끝
  const groups = [...REGIONS, null]
    .map((region) => ({
      region,
      list: stops.filter((s) => (region ? s.regionId === region.id : !s.regionId || !REGION_BY_ID[s.regionId])),
    }))
    .filter((g) => g.list.length > 0);
  return (
    <div className="overflow-x-auto">
      {/* 1200px 화면에서도 맨 오른쪽 [반영]이 가로 스크롤 없이 보이게 칸 폭을 줄였다 (주소 260→200 · 무게 90→80 · 하차 96→88) */}
      <table className="w-full min-w-[860px] border-collapse text-body">
        <thead>
          <tr className="border-b border-line text-left text-sub text-muted">
            <th className="py-2 pr-2 font-semibold">아파트 · 원래 주소</th>
            <th className="py-2 pr-2 font-semibold">문제</th>
            <th className="py-2 pr-2 font-semibold">주소 고치기</th>
            <th className="py-2 pr-2 font-semibold">무게(kg)</th>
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
                {/* 문제 수 배지는 아래 줄의 '문제' 칸에 맞춘다 (권역 이름 길이와 상관없이 같은 위치) */}
                <td className="cursor-pointer px-3 py-2" onClick={rowToggle(() => toggle(key))}>
                  <div className="flex min-h-6 items-center gap-2 leading-none">
                    <button type="button" className="flex h-6 cursor-pointer items-center gap-2 text-left" data-row-toggle aria-expanded={open}>
                      <span className="flex w-3 items-center justify-center text-tag text-muted">{open ? "▼" : "▶"}</span>
                      <b className="text-body leading-none text-ink">{region?.name ?? "권역 없음 (주소 없음·새 지역)"}</b>
                    </button>
                    <span className="text-sub leading-none text-muted">{list.length}곳</span>
                  </div>
                </td>
                <td colSpan={5} className="cursor-pointer py-2 pr-2" onClick={rowToggle(() => toggle(key))}>
                  <div className="flex min-h-6 flex-wrap items-center gap-1 leading-none">
                    {[...counts].map(([code, n]) => (
                      <span key={code} className={`${badge.issue} inline-flex h-6 items-center leading-none`}>
                        {ISSUE_LABEL[code]} {n}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
              {open &&
                list.map((s) => {
                  const confirmed = confirmedLabel?.(s) ?? null;
                  return <IssueRow key={s.id} stop={s} onApply={onApply} confirmed={confirmed} onRemove={confirmed && onRemove ? () => onRemove(s) : undefined} />;
                })}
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
  onRemove,
}: {
  stop: Stop;
  onApply: (id: string, fix: StopFix) => Promise<void>;
  confirmed: string | null;
  onRemove?: () => void;
}) {
  const [address, setAddress] = useState(stop.address);
  const [weight, setWeight] = useState(stop.issues.includes("unknown-weight") ? "" : String(stop.weightKg));
  const [unloadMethod, setUnloadMethod] = useState(stop.unloadMethod);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // [검색]으로 고른 주소를 미리 확인한 결과. 해결되면 [반영]으로 배차에 넣는다.
  const [check, setCheck] = useState<{ state: "checking" } | { state: "ok"; matched: string | null } | { state: "fail"; issues: IssueCode[] } | null>(null);
  // 고쳐야 할 칸에 빨간 테두리 (확인해서 해결되면 없앤다)
  const left: IssueCode[] = check?.state === "ok" ? [] : check?.state === "fail" ? check.issues : stop.issues;
  const need = (...codes: IssueCode[]) => (codes.some((c) => left.includes(c)) ? "!border-red-700 ring-2 ring-red-700/20" : "");

  /** 고른 주소로 위치를 찾아 보고, 고친 값으로 문제가 남는지 미리 본다 (아직 반영하지 않음) */
  async function runCheck(addr: string) {
    setCheck({ state: "checking" });
    setMsg(null);
    try {
      const res = await geocodeAddresses([addr]);
      const item = res.items[0];
      const w = weight.trim() === "" ? null : Number(weight.replace(/,/g, ""));
      const candidate: Stop = {
        ...stop,
        address: addr,
        weightKg: w != null && Number.isFinite(w) && w > 0 ? w : stop.weightKg,
        weightFixed: w != null ? true : stop.weightFixed,
        unloadMethod,
        regionId: stop.regionFixed ? stop.regionId : (item?.regionId ?? null),
        geocoded: true,
        coord: item?.coord ?? null,
      };
      const left = findIssues(candidate);
      setCheck(left.length === 0 ? { state: "ok", matched: item?.matched ?? null } : { state: "fail", issues: left });
    } catch (e) {
      setCheck(null);
      setMsg(e instanceof Error ? e.message : "주소를 확인하지 못했습니다.");
    }
  }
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
    });
    return () => {
      alive = false;
    };
  }, [stop.id, stop.apartment, stop.regionText, stop.address, noAddress]);

  /** [반영] */
  async function apply() {
    setBusy(true);
    setMsg(null);
    const w = weight.trim() === "" ? null : Number(weight.replace(/,/g, ""));
    if (w != null && (!Number.isFinite(w) || w <= 0)) {
      setMsg("무게는 0보다 큰 숫자(kg)로 넣어 주세요.");
      setBusy(false);
      return;
    }
    await onApply(stop.id, { address: address.trim(), weightKg: w, unloadMethod });
    setBusy(false);
    setMsg("반영했지만 아직 문제가 남아 있습니다. 위 표시를 확인하세요.");
  }

  return (
    <tr className="border-b border-line-soft align-middle">
      <td className="max-w-[200px] py-2 pr-2 break-keep">
        <div className="font-semibold">{stop.apartment}</div>
        <div className="text-sub text-faint">{stop.address || stop.regionText || "(주소 없음)"}</div>
        <div className="text-sub text-faint">{itemSummary(stop)}</div>
      </td>
      <td className="py-2 pr-2">
        <div className="flex flex-wrap gap-1">
          {confirmed && (
            <span className={badge.info} title="배송일을 확정했지만 이 문제를 고쳐야 배차에 들어갑니다">
              {confirmed}
            </span>
          )}
          {stop.issues.map((i) => (
            <span key={i} className={`${badge.issue} cursor-help whitespace-nowrap`} title={ISSUE_HELP[i]}>
              {ISSUE_ACTION[i]}
            </span>
          ))}
          {newAreaLabel(stop) && (
            <span className={`${badge.info} cursor-help whitespace-nowrap`} title="평소 권역에 없는 곳이에요. 주소만 맞으면 그대로 배차돼요.">
              {newAreaLabel(stop)}
            </span>
          )}
        </div>
        {check?.state === "checking" && <p className="mt-1 text-sub text-muted">확인 중…</p>}
        {check?.state === "ok" && (
          <p className="mt-1 text-body font-bold text-[#1e7a3c]" title={check.matched ?? undefined}>
            ✓ 해결됨 · [반영]을 누르면 배차에 들어감
          </p>
        )}
        {check?.state === "fail" && (
          <p className="mt-1 flex flex-wrap items-center gap-1 text-body text-red-700">
            아직 남음:
            {check.issues.map((i) => (
              <span key={i} className={`${badge.issue} cursor-help`} title={ISSUE_HELP[i]}>
                {ISSUE_ACTION[i]}
              </span>
            ))}
          </p>
        )}
        {msg && (
        <p className={`mt-1 ${NOTICE_ERROR}`}>
          <WarnIcon />
          <span>{msg}</span>
        </p>
      )}
        {found === "searching" && <p className="mt-1 text-sub text-muted">주소 찾는 중…</p>}
        {found && typeof found === "object" && (
          <p className="mt-1 max-w-[220px] text-body text-brand-navy">
            업체명으로 찾음: <b>{found.placeName}</b>
          </p>
        )}
      </td>
      <td className="py-2 pr-2">
        <div className="flex items-center gap-1">
          <input className={`${input} ${cell} w-[200px] ${need("no-address", "geocode-failed")}`} title={address || undefined} value={address} onChange={(e) => {
              setAddress(e.target.value);
              setCheck(null);
            }} placeholder="도로명주소" />
          <AddressSearchButton
            label="검색"
            onSelect={(a) => {
              setAddress(a.roadAddr);
              void runCheck(a.roadAddr);
            }}
            onError={setMsg}
            className={`${cell} shrink-0 whitespace-nowrap`}
          />
        </div>
      </td>
      <td className="py-2 pr-2">
        <input
          className={`${input} ${cell} w-[80px] text-right ${need("unknown-weight")}`}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder={stop.weightKg > 0 ? formatKg(stop.weightKg) : "kg"}
          inputMode="numeric"
        />
      </td>
      <td className="py-2 pr-2">
        <select className={`${input} ${cell} w-[88px] ${need("parcel")}`} value={unloadMethod} onChange={(e) => setUnloadMethod(e.target.value)}>
          {[...new Set([stop.unloadMethod, "수작업", "지게차", "택배"].filter(Boolean))].map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2">
        <div className="flex items-center">
        <button
          type="button"
          className={`${check?.state === "ok" ? btn.primary : btn.secondary} ${cell} shrink-0`}
          onClick={() => void apply()}
          disabled={busy}
        >
          {busy ? "확인 중…" : "반영"}
        </button>
        {onRemove && (
          <button
            type="button"
            className={`${buttonClass("md", "danger")} ${cell} ml-1 shrink-0`}
            onClick={onRemove}
            disabled={busy}
            aria-label={`${stop.apartment} 배차 목록에서 빼기`}
            title="배차 목록에서 빼기 (대기 목록으로)"
          >
            ✕
          </button>
        )}
        </div>
      </td>
    </tr>
  );
}

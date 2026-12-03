"use client";

import { useMemo, useState } from "react";
import type { NoteCheck } from "../_lib/notes";
import { REGION_BY_ID, REGIONS } from "../_lib/regions";
import { MEMO_LABEL, sortMemo } from "../_lib/memo";
import { formatKg, itemSummary } from "../_lib/stops";
import type { TimeWindow } from "../_lib/time-window";
import { ISSUE_LABEL, type Stop } from "../_lib/types";
import type { Urgency } from "../_lib/urgency";
import { TimeWindowPicker, WindowBadge } from "./time-window-picker";
import { badge, btn, input, UNLOAD_OPTIONS } from "./ui";

const STATUS = {
  ok: { cls: badge.ok, text: "요청일 맞음" },
  differ: { cls: badge.differ, text: "요청일 다름" },
  blocked: { cls: badge.blocked, text: "이 요일 불가" },
} as const;

type Group = { regionId: string; name: string; color: string; list: Stop[] };

function groupByRegion(list: Stop[]): Group[] {
  const known = REGIONS.map((r) => ({ regionId: r.id, name: r.name, color: r.color, list: list.filter((s) => s.regionId === r.id) }));
  // 주소가 없거나 권역 밖이라 권역을 모르는 곳 (확인 필요)
  const unknown = { regionId: "none", name: "권역 모름", color: "#adb5bd", list: list.filter((s) => !s.regionId || !REGION_BY_ID[s.regionId]) };
  return [...known, unknown].filter((g) => g.list.length > 0);
}

/** 주소·무게 등을 고쳐야 배차 계획에 들어가는 곳 */
function IssueBadge({ stop, onClick }: { stop: Stop; onClick?: () => void }) {
  if (stop.issues.length === 0) return null;
  const title = stop.issues.map((i) => ISSUE_LABEL[i]).join(", ");
  return onClick ? (
    <button type="button" className={`${badge.issue} cursor-pointer underline`} title={title} onClick={onClick}>
      확인 필요
    </button>
  ) : (
    <span className={badge.issue} title={title}>
      확인 필요
    </span>
  );
}

const kgOf = (list: Stop[]) => list.reduce((s, x) => s + x.weightKg, 0);

/**
 * 배차 목록 만들기: 왼쪽 대기 목록(아직 날짜 없는 곳)에서 골라 오른쪽 이 날 배차 목록에 넣는다.
 */
export function ListBuilder({
  waiting,
  picked,
  dateLabel,
  checks,
  urgency,
  orderDateOf,
  orderBasis,
  locked,
  noDate,
  onAdd,
  onRemove,
  onUnloadChange,
  onWindowChange,
  onOpenIssues,
}: {
  waiting: Stop[];
  picked: Stop[];
  dateLabel: string;
  checks: Record<string, NoteCheck>;
  urgency: Record<string, Urgency | null>;
  orderDateOf: (s: Stop) => string;
  orderBasis: string;
  locked: boolean;
  /** 배차 날짜를 아직 안 골랐으면 넣기를 막는다 */
  noDate: boolean;
  onAdd: (list: Stop[]) => void;
  onRemove: (list: Stop[]) => void;
  onUnloadChange: (id: string, minutes: number) => void;
  /** 약속 시간대 바꾸기. null 이면 엑셀·메모 값으로 */
  onWindowChange: (id: string, w: TimeWindow | null) => void;
  /** 확인 필요 표시를 누르면 확인 필요 탭으로 */
  onOpenIssues?: () => void;
}) {
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim();
    return waiting
      .filter((s) => !region || s.regionId === region)
      .filter((s) => !q || s.apartment.includes(q) || s.address.includes(q))
      .filter((s) => !urgentOnly || urgency[s.id]?.urgent)
      .filter((s) => {
        const d = orderDateOf(s);
        return (!from || d >= from) && (!to || d <= to);
      })
      .sort(
        (a, b) =>
          Number(!!urgency[b.id]?.urgent) - Number(!!urgency[a.id]?.urgent) ||
          (urgency[b.id]?.days ?? 0) - (urgency[a.id]?.days ?? 0) ||
          a.apartment.localeCompare(b.apartment, "ko"),
      );
  }, [waiting, region, query, urgentOnly, from, to, urgency, orderDateOf]);

  const groups = groupByRegion(filtered);
  const pickedGroups = groupByRegion(picked);
  const regionsInWaiting = groupByRegion(waiting);
  const toggle = (id: string) =>
    setClosed((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      {/* 왼쪽: 대기 목록 */}
      <section className="flex min-w-0 flex-col rounded-xl border border-line bg-white">
        <header className="border-b border-line px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-[15px] font-extrabold text-ink">대기 목록</h3>
            <span className="text-[12.5px] text-muted">
              {waiting.length}곳 · {formatKg(kgOf(waiting))}
            </span>
          </div>
          {/* 필터 */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select className={input} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="권역">
              <option value="">전체 권역</option>
              {regionsInWaiting.map((g) => (
                <option key={g.regionId} value={g.regionId}>
                  {g.name} ({g.list.length})
                </option>
              ))}
            </select>
            <input className={`${input} w-[150px]`} placeholder="아파트·주소 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="flex items-center gap-1 text-[12.5px] font-semibold text-[#8f1d1d]">
              <input type="checkbox" className="size-4 accent-[#b42318]" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} />
              긴급만
            </label>
            <span className="flex items-center gap-1 text-[12px] text-muted">
              {orderBasis}
              <input type="date" className={`${input} px-1 py-0.5 text-[12px]`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="발주일 부터" />
              ~
              <input type="date" className={`${input} px-1 py-0.5 text-[12px]`} value={to} onChange={(e) => setTo(e.target.value)} aria-label="발주일 까지" />
            </span>
          </div>

        </header>

        <div className="max-h-[640px] overflow-y-auto">
          {locked ? (
            <p className="py-16 text-center text-[13px] text-muted">주소 확인 중…</p>
          ) : (
            groups.length === 0 && <p className="py-10 text-center text-[13px] text-muted">조건에 맞는 대기 건이 없습니다.</p>
          )}
          {groups.map((g) => {
            const open = !closed.has(g.regionId);
            return (
              <div key={g.regionId} className="border-b border-line-soft last:border-b-0">
                <div className="sticky top-0 z-[1] flex items-center gap-2 bg-[#f3f6fb] px-4 py-1.5">
                  <button type="button" className="flex cursor-pointer items-center gap-2" onClick={() => toggle(g.regionId)} aria-expanded={open}>
                    <span className="w-3 text-[10px] text-muted">{open ? "▼" : "▶"}</span>
                    <span className="size-2 rounded-full" style={{ background: g.color }} />
                    <b className="text-[13px]">{g.name}</b>
                  </button>
                  <span className="text-[12px] text-muted">
                    {g.list.length}곳 · {formatKg(kgOf(g.list))}
                  </span>
                  <button type="button" className={`${btn.small} ml-auto`} disabled={locked || noDate} onClick={() => onAdd(g.list.filter((s) => checks[s.id]?.status !== "blocked"))}>
                    전체 넣기
                  </button>
                </div>
                {open &&
                  g.list.map((s) => {
                    const c = checks[s.id];
                    const u = urgency[s.id];
                    const st = c && c.status !== "none" ? STATUS[c.status] : null;
                    return (
                      <div key={s.id} className="flex items-start gap-3 border-t border-line-soft px-4 py-2 hover:bg-canvas">
                        <button type="button" className={`${btn.secondary} shrink-0 px-2 py-0.5`} disabled={locked || noDate} onClick={() => onAdd([s])} aria-label={`${s.apartment} ${dateLabel}에 넣기`} >
                          + 넣기
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {u?.urgent && <span className={badge.blocked}>긴급 {u.days}일</span>}
                            <b className="truncate text-[13.5px]">{s.apartment}</b>
                            <IssueBadge stop={s} />
                            <WindowBadge value={s.timeWindow} source={s.windowSource} />
                            {st && (
                              <span className={st.cls} title={c!.reason}>
                                {st.text}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[12px] text-faint" title={`${s.address}\n${itemSummary(s)}`}>
                            {s.address} · {s.unloadMethod || "하차 ?"}
                            {s.unloadPlace && ` ${s.unloadPlace}`}
                          </div>
                          <MemoLine notes={s.notes} />
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[13.5px] font-bold">{formatKg(s.weightKg)}</div>
                          <div className="text-[11.5px] text-faint">{orderDateOf(s).slice(5).replace("-", "/")}</div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>
      </section>

      {/* 오른쪽: 이 날 배차 목록 */}
      <section className="flex min-w-0 flex-col rounded-xl border-2 border-brand-navy bg-white">
        <header className="border-b border-line bg-[#f3f6fb] px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-[15px] font-extrabold text-brand-navy">{noDate ? "배차 목록" : `${dateLabel} 배차 목록`}</h3>
            <span className="text-[13px] font-semibold text-ink">
              {picked.length}곳 · {formatKg(kgOf(picked))}
            </span>
            {picked.length > 0 && (
              <button type="button" className={`${btn.small} ml-auto`} onClick={() => onRemove(picked)}>
                모두 빼기
              </button>
            )}
          </div>
          {pickedGroups.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-muted">
              {pickedGroups.map((g) => (
                <span key={g.regionId} className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full" style={{ background: g.color }} />
                  {g.name} {formatKg(kgOf(g.list))}
                </span>
              ))}
            </div>
          )}
        </header>
        <div className="max-h-[640px] overflow-y-auto">
          {picked.length === 0 && (
            <p className="px-6 py-12 text-center text-[13px] leading-relaxed text-muted">
              비어 있음
            </p>
          )}
          {pickedGroups.map((g) => (
            <div key={g.regionId}>
              <div className="flex items-center gap-2 bg-canvas px-4 py-1">
                <span className="size-2 rounded-full" style={{ background: g.color }} />
                <b className="text-[12.5px]">{g.name}</b>
                <span className="text-[12px] text-muted">
                  {g.list.length}곳 · {formatKg(kgOf(g.list))}
                </span>
              </div>
              {g.list.map((s) => (
                <div key={s.id} className="flex items-start gap-2 border-t border-line-soft px-4 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {urgency[s.id]?.urgent && <span className={badge.blocked}>긴급</span>}
                      {s.sheetDate && <span className={badge.info} title="엑셀에 적힌 확정 배송일로 들어옴">엑셀</span>}
                      <span className="truncate text-[13px] font-semibold">{s.apartment}</span>
                      <IssueBadge stop={s} onClick={onOpenIssues} />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-start gap-1.5 text-[11.5px] text-faint">
                      <TimeWindowPicker name={s.apartment} value={s.timeWindow} source={s.windowSource} sheetValue={s.sheetWindow} onChange={(w) => onWindowChange(s.id, w)} />
                      <span className="truncate pt-0.5">
                        {s.unloadMethod} {s.unloadPlace}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 text-[13px] font-bold">{formatKg(s.weightKg)}</span>
                  <select
                    className={`${input} w-[66px] shrink-0 px-1 py-0.5 text-[12px]`}
                    value={s.unloadMin}
                    onChange={(e) => onUnloadChange(s.id, Number(e.target.value))}
                    aria-label={`${s.apartment} 하차 시간`}
                    title="하차 시간"
                  >
                    {UNLOAD_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}분
                      </option>
                    ))}
                  </select>
                  <button type="button" className={`${btn.small} shrink-0`} onClick={() => onRemove([s])}>
                    빼기
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}


const MEMO_CLS = { delivery: "text-brand-navy", unload: "text-[#7a5200]", other: "text-muted" } as const;

/** 메모를 배송·하차·기타로 나눠 한 줄로. 견적·결제 메모는 숨기고 개수만 (마우스를 올리면 원문) */
function MemoLine({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  const m = sortMemo(notes);
  const kinds = (["delivery", "unload", "other"] as const).filter((k) => m[k].length > 0);
  if (kinds.length === 0 && m.hidden.length === 0) return null;
  return (
    <div className="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11.5px]">
      {kinds.map((k) => (
        <span key={k} className={MEMO_CLS[k]}>
          <b className="font-semibold">{MEMO_LABEL[k]}</b> {m[k].join(" · ")}
        </span>
      ))}
      {m.hidden.length > 0 && (
        <span className="cursor-help text-faint underline decoration-dotted" title={m.hidden.join("\n")}>
          견적·결제 메모 {m.hidden.length}개 숨김
        </span>
      )}
    </div>
  );
}

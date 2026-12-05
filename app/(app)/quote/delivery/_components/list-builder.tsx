"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NoteCheck } from "../_lib/notes";
import { REGION_BY_ID, REGIONS } from "../_lib/regions";
import { MEMO_LABEL, sortMemo } from "../_lib/memo";
import { formatKg, itemSummary } from "../_lib/stops";
import type { TimeWindow } from "../_lib/time-window";
import { ISSUE_LABEL, type Stop } from "../_lib/types";
import type { Urgency } from "../_lib/urgency";
import { DateField } from "./date-field";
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
 * 납품 일정: 왼쪽 대기 목록(아직 날짜 없는 곳)에서 골라 오른쪽 이 날 배차 목록에 넣는다.
 * 줄마다 납품요청일 · 배송 희망 시간 · 배송지 담당자를 바로 적는다 (견적번호로 저장).
 */
export function ListBuilder({
  waiting,
  picked,
  date,
  dateLabel,
  checks,
  urgency,
  orderDateOf,
  orderBasis,
  locked,
  pendingOf = () => false,
  noDate,
  onAdd,
  onRemove,
  onUnloadChange,
  onWindowChange,
  onContactChange,
  onDateChange,
  minDate,
  onOpenIssues,
}: {
  waiting: Stop[];
  picked: Stop[];
  /** 지금 고른 배차 날짜 (오른쪽 목록의 납품요청일) */
  date: string;
  dateLabel: string;
  checks: Record<string, NoteCheck>;
  urgency: Record<string, Urgency | null>;
  orderDateOf: (s: Stop) => string;
  orderBasis: string;
  locked: boolean;
  /** 아직 불러오는 중인 곳 (위치를 찾는 중) */
  pendingOf?: (s: Stop) => boolean;
  /** 배차 날짜를 아직 안 골랐으면 넣기를 막는다 */
  noDate: boolean;
  onAdd: (list: Stop[]) => void;
  onRemove: (list: Stop[]) => void;
  onUnloadChange: (id: string, minutes: number) => void;
  /** 약속 시간대 바꾸기. null 이면 엑셀·메모 값으로 */
  onWindowChange: (id: string, w: TimeWindow | null) => void;
  /** 배송지 담당자 바꾸기. null 이면 엑셀·이력관리 값으로 */
  onContactChange: (id: string, name: string | null) => void;
  /** 납품요청일 정하기 (그 날짜 목록으로). null 이면 대기 목록으로 */
  onDateChange: (s: Stop, date: string | null) => void;
  /** 고를 수 있는 가장 이른 날짜 (오늘) */
  minDate: string;
  /** 확인 필요 표시를 누르면 확인 필요 탭으로 */
  onOpenIssues?: () => void;
}) {
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  // 아파트 이름을 누르면 아래로 자세히 (견적번호·접수·발주·품목·하차·연락처·메모)
  const [shown, setShown] = useState<Set<string>>(new Set());
  const toggleShown = (id: string) =>
    setShown((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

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
              <DateField className={`${input} px-1 py-0.5 text-[12px]`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="발주일 부터" />
              ~
              <DateField className={`${input} px-1 py-0.5 text-[12px]`} value={to} onChange={(e) => setTo(e.target.value)} aria-label="발주일 까지" />
            </span>
          </div>

        </header>

        <div className="max-h-[640px] overflow-y-auto">
          {locked ? (
            <p className="py-16 text-center text-[13px] text-muted">불러오는 중…</p>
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
                      <div key={s.id} className={CARD}>
                        {/* 1줄: 아파트 · 표시 | 발주일 · 무게 · 넣기 */}
                        <div className="flex items-center gap-2">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                            {u?.urgent && <span className={badge.blocked}>긴급 {u.days}일</span>}
                            <b className={NAME}>{s.apartment}</b>
                            <IssueBadge stop={s} />
                            <ExcelTag stop={s} />
                            {pendingOf(s) && <PendingTag />}
                            <WindowBadge value={s.timeWindow} source={s.windowSource} />
                            {st && (
                              <span className={st.cls} title={c!.reason}>
                                {st.text}
                              </span>
                            )}
                          </div>
                          <OrderDate u={u} />
                          <span className={WEIGHT}>{formatKg(s.weightKg)}</span>
                          <button type="button" className={`${btn.secondary} ${ACTION} shrink-0`} disabled={locked || noDate} onClick={() => onAdd([s])} aria-label={`${s.apartment} ${dateLabel}에 넣기`}>
                            + 넣기
                          </button>
                        </div>
                        <InfoLines stop={s} />
                        <MemoLine notes={s.notes} />
                        {/* 입력 줄: 납품요청일 · 희망 시간 · 배송지 담당자 · 자세히 */}
                        <div className={FIELDS}>
                          <DateField
                            className={`${input} ${FIELD}`}
                            value=""
                            min={minDate}
                            onChange={(e) => e.target.value && onDateChange(s, e.target.value)}
                            aria-label={`${s.apartment} 납품요청일`}
                            title="납품요청일 (정하면 그 날짜 목록으로)"
                          />
                          <TimeWindowPicker name={s.apartment} value={s.timeWindow} source={s.windowSource} sheetValue={s.sheetWindow} onChange={(w) => onWindowChange(s.id, w)} boxClass={FIELD_BOX} />
                          <ContactInput stop={s} onChange={(v) => onContactChange(s.id, v)} />
                          <DetailButton open={shown.has(s.id)} onClick={() => toggleShown(s.id)} />
                        </div>
                        {shown.has(s.id) && <StopDetail stop={s} />}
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
        <header className="rounded-t-[10px] border-b border-line bg-[#f3f6fb] px-4 py-3">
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
                <div key={s.id} className={CARD}>
                  {/* 1줄: 아파트 · 표시 | 발주일 · 무게 · 빼기 */}
                  <div className="flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      {urgency[s.id]?.urgent && <span className={badge.blocked}>긴급 {urgency[s.id]!.days}일</span>}
                      <b className={NAME}>{s.apartment}</b>
                      <IssueBadge stop={s} onClick={onOpenIssues} />
                      <ExcelTag stop={s} />
                      {pendingOf(s) && <PendingTag />}
                    </div>
                    <OrderDate u={urgency[s.id] ?? null} />
                    <span className={WEIGHT}>{formatKg(s.weightKg)}</span>
                    <button type="button" className={`${btn.secondary} ${ACTION} shrink-0`} onClick={() => onRemove([s])}>
                      빼기
                    </button>
                  </div>
                  <InfoLines stop={s} />
                  <MemoLine notes={s.notes} />
                  {/* 입력 줄: 납품요청일 · 희망 시간 · 배송지 담당자 · 하차 소요 시간 · 자세히 */}
                  <div className={FIELDS}>
                    <DateField
                      className={`${input} ${FIELD}`}
                      value={date}
                      min={minDate}
                      onChange={(e) => onDateChange(s, e.target.value || null)}
                      aria-label={`${s.apartment} 납품요청일`}
                      title="납품요청일 (바꾸면 그 날짜 목록으로)"
                    />
                    <TimeWindowPicker name={s.apartment} value={s.timeWindow} source={s.windowSource} sheetValue={s.sheetWindow} onChange={(w) => onWindowChange(s.id, w)} boxClass={FIELD_BOX} />
                    <ContactInput stop={s} onChange={(v) => onContactChange(s.id, v)} />
                    <UnloadInput stop={s} onChange={(m) => onUnloadChange(s.id, m)} />
                    <DetailButton open={shown.has(s.id)} onClick={() => toggleShown(s.id)} />
                  </div>
                  {shown.has(s.id) && <StopDetail stop={s} />}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}


/** [자세히]: 누르면 아래로 접수·품목·하차·연락처·메모 */
function DetailButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`h-8 cursor-pointer rounded-md border px-3 text-[12px] font-semibold ${
        open ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-brand-navy hover:bg-brand-sky-pale"
      }`}
    >
      {open ? "닫기 ▲" : "자세히 ▼"}
    </button>
  );
}

/** 품목 한 줄 요약 (길면 잘리고, 마우스를 올리면 전체) */
/**
 * 카드 2·3줄 (대기 목록 · 배차 목록 같은 모양)
 * 2줄: 주소 · 현장 전화  /  3줄: 품목 · 하차 방식
 */
function InfoLines({ stop }: { stop: Stop }) {
  const where = [stop.address, stop.contactMobile || stop.contactOffice].filter(Boolean).join(" · ");
  const what = [itemSummary(stop), [stop.unloadMethod, stop.unloadPlace].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
  return (
    <>
      {where && (
        <div className={`${META} mt-0.5`} title={where}>
          {where}
        </div>
      )}
      {what && (
        <div className={META} title={what}>
          {what}
        </div>
      )}
    </>
  );
}

/** 발주일(없으면 접수일) · 며칠 전. 올해가 아니면 연도도. 1년 넘으면 날 수 대신 '1년 넘음' */
function OrderDate({ u }: { u: Urgency | null }) {
  if (!u) return null;
  const [y, m, d] = u.baseDate.split("-").map(Number);
  const thisYear = new Date().getFullYear();
  const day = `${y !== thisYear ? `${y}.` : ""}${m}/${d}`;
  const ago = u.days > 365 ? " · 1년 넘음" : u.days > 0 ? ` · ${u.days}일 전` : u.days === 0 ? " · 오늘" : "";
  return (
    <span className={`shrink-0 text-[12px] tabular-nums ${u.urgent ? "font-semibold text-[#b42318]" : "text-muted"}`} title={`${u.basis} ${u.baseDate}`}>
      {u.basis === "발주일" ? "발주" : "접수"} {day}
      {ago}
    </span>
  );
}

const md = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");

/** 아파트를 눌렀을 때 아래로 펼치는 자세한 내용. 받아 온 것만 보여 준다 (견적·결제 메모는 숨김 그대로) */
function StopDetail({ stop }: { stop: Stop }) {
  // 목록 맨 아래에서 펼쳐도 다 보이게, 열리면 그만큼 스크롤한다
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const memo = sortMemo(stop.notes);
  const memoText = [...memo.delivery, ...memo.unload, ...memo.other];
  const row = (label: string, body: React.ReactNode) => (
    <div className="flex gap-2">
      <span className="w-14 shrink-0 font-semibold text-muted">{label}</span>
      <div className="min-w-0 flex-1 text-ink">{body}</div>
    </div>
  );
  return (
    <div ref={box} className="mt-1.5 mb-0.5 flex flex-col gap-1 rounded-lg border border-line-soft bg-canvas px-3 py-2 text-[12px]">
      {row(
        "접수",
        <div className="flex flex-col gap-0.5">
          {stop.orders.map((o, i) => (
            <div key={i} className="tabular-nums">
              {o.quoteNo || `엑셀 ${o.row}행`}
              {o.receivedAt && ` · 접수 ${md(o.receivedAt)}`}
              {o.orderedAt && ` · 발주 ${md(o.orderedAt)}`}
              {" · "}
              {o.item || "품목?"} {o.unitRaw}
              {o.bags != null && ` × ${o.bags}`}
              {o.quoteNo && !o.quoteNo.startsWith("row-") && (
                <a
                  href={`/quote/history?q=${encodeURIComponent(o.quoteNo)}`}
                  target="_blank"
                  rel="noopener"
                  className="ml-2 font-semibold text-brand-navy underline-offset-2 hover:underline"
                >
                  이력관리에서 보기 ↗
                </a>
              )}
            </div>
          ))}
        </div>,
      )}
      {row("주소", stop.address || "-")}
      {row("하차", [stop.unloadMethod, stop.unloadPlace].filter(Boolean).join(" · ") || "-")}
      {row(
        "현장",
        [stop.contactName, stop.contactMobile && `휴대폰 ${stop.contactMobile}`, stop.contactOffice && `사무실 ${stop.contactOffice}`].filter(Boolean).join(" · ") || "-",
      )}
      {memoText.length > 0 && row("메모", memoText.join(" · "))}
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

/** 배송지 담당자: 적고 칸을 나가면(또는 Enter) 저장. 비우면 엑셀·이력관리 값으로 */
// 납품 일정 줄의 세 칸(납품요청일 · 희망 시간 · 배송지 담당자)을 같은 크기로
/** 카드 규격: 대기 목록 · 배차 목록 같이 쓴다 */
const CARD = "border-t border-line-soft px-4 py-2.5 hover:bg-canvas";
const NAME = "truncate text-[13.5px] font-bold text-ink";
const META = "truncate text-[12px] text-muted";
const WEIGHT = "w-12 shrink-0 text-right text-[13.5px] font-bold tabular-nums";
const FIELDS = "mt-1.5 flex flex-wrap items-center gap-1.5";
const FIELD = "h-8 w-[132px] px-2 py-0 text-[12px]";
/** 줄 오른쪽 버튼·고르기 칸도 같은 높이로 */
const ACTION = "h-8 px-3 py-0 text-[12px]";
const FIELD_BOX = `${FIELD} justify-center truncate rounded-md`;

/** 하차 소요 시간: 목록에서 고르거나, 맨 위 '직접 적기'로 분을 바로 적는다 (1~240분) */
function UnloadInput({ stop, onChange }: { stop: Stop; onChange: (min: number) => void }) {
  const [typing, setTyping] = useState(false);
  const options = UNLOAD_OPTIONS.includes(stop.unloadMin) ? UNLOAD_OPTIONS : [...UNLOAD_OPTIONS, stop.unloadMin].sort((a, b) => a - b);
  if (typing)
    return (
      <span className="relative inline-flex">
        <input
          className={`${input} ${FIELD} pr-14`}
          defaultValue={stop.unloadMin}
          inputMode="numeric"
          autoFocus
          aria-label={`${stop.apartment} 하차 소요 시간 (분)`}
          onBlur={(e) => {
            const n = Math.round(Number(e.currentTarget.value.replace(/[^0-9]/g, "")));
            if (n >= 1 && n <= 240 && n !== stop.unloadMin) onChange(n);
            setTyping(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setTyping(false);
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[12px] text-faint">분 (하차)</span>
      </span>
    );
  return (
    <select
      className={`${input} ${FIELD}`}
      value={stop.unloadMin}
      onChange={(e) => (e.target.value === "type" ? setTyping(true) : onChange(Number(e.target.value)))}
      aria-label={`${stop.apartment} 하차 소요 시간`}
      title="이곳에서 짐 내리는 데 걸리는 시간"
    >
      <option value="type">직접 적기…</option>
      {options.map((m) => (
        <option key={m} value={m}>
          하차 소요 {m}분
        </option>
      ))}
    </select>
  );
}

function ContactInput({ stop, onChange }: { stop: Stop; onChange: (name: string | null) => void }) {
  const commit = (v: string) => {
    const next = v.trim();
    if (next === stop.contactName) return;
    onChange(next || null);
  };
  return (
    <input
      key={stop.contactName}
      className={`${input} ${FIELD} ${stop.contactSource === "manual" ? "border-brand-sky" : ""}`}
      defaultValue={stop.contactName}
      placeholder="배송지 담당자"
      maxLength={40}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      aria-label={`${stop.apartment} 배송지 담당자`}
      title={stop.contactSource === "manual" ? "직접 적은 담당자" : "배송지 담당자"}
    />
  );
}

/** 이력관리와 합쳐 볼 때 엑셀에서 더한 곳 */
function ExcelTag({ stop }: { stop: Stop }) {
  if (!stop.orders.some((o) => o.fromExcel)) return null;
  return (
    <span className={badge.differ} title="이력관리에 없어 엑셀에서 더한 곳">
      엑셀
    </span>
  );
}

/** 아직 불러오는 중 (위치를 찾는 중, 끝나면 사라진다) */
function PendingTag() {
  return (
    <span className={`${badge.neutral} animate-pulse`} title="불러오는 중입니다. 끝나면 이 표시가 사라집니다">
      불러오는 중…
    </span>
  );
}

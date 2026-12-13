"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { soloLabel, soloOf } from "../_lib/dispatch";
import type { NoteCheck } from "../_lib/notes";
import { formatDate } from "@/lib/shared/date-format";
import { REGION_BY_ID, REGIONS } from "../_lib/regions";
import { sortMemo } from "../_lib/memo";
import { formatKg, itemSummary, newAreaLabel } from "../_lib/stops";
import { windowLabel, type TimeWindow } from "../_lib/time-window";
import { ISSUE_LABEL, type Stop } from "../_lib/types";
import type { Urgency } from "../_lib/urgency";
import { DateField } from "./date-field";
import { TimeWindowPicker } from "./time-window-picker";
import { badge, btn, input, UNLOAD_OPTIONS, rowToggle } from "./ui";

const STATUS = {
  ok: { cls: badge.ok, text: "요청일 맞음" },
  differ: { cls: badge.differ, text: "요청일 다름" },
  blocked: { cls: badge.blocked, text: "이 요일 불가" },
} as const;

type Group = { regionId: string; name: string; color: string; list: Stop[] };
/** 권역 칸의 [권역별로 보기] (권역 하나로 거르지 않고 권역마다 묶어서) */
const GROUP_ALL = "__group";

function groupByRegion(list: Stop[]): Group[] {
  const known = REGIONS.map((r) => ({ regionId: r.id, name: r.name, color: r.color, list: list.filter((s) => s.regionId === r.id) }));
  // 주소가 없거나 새 지역(경북 등)이라 권역이 없는 곳
  const unknown = { regionId: "none", name: "권역 없음", color: "#adb5bd", list: list.filter((s) => !s.regionId || !REGION_BY_ID[s.regionId]) };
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
  sentOf = () => false,
  pendingOf = () => false,
  returnedOf = () => null,
  noDate,
  onAdd,
  onRemove,
  onUnloadChange,
  onWindowChange,
  onContactChange,
  onGovChange,
  onDateChange,
  minDate,
  onOpenIssues,
  footer,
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
  /** 기사님께 보낸 운행에 있는 곳: 빼기 · 날짜 바꾸기를 막는다 (확정 목록에서 확정 취소 뒤에 고침) */
  sentOf?: (s: Stop) => boolean;
  /** 아직 불러오는 중인 곳 (위치를 찾는 중) */
  pendingOf?: (s: Stop) => boolean;
  /** 관리자 모드 [빼기]로 대기 목록에 돌아온 곳: 뺀 날짜 (YYYY-MM-DD), 아니면 null */
  returnedOf?: (s: Stop) => string | null;
  /** 배차 날짜를 아직 안 골랐으면 넣기를 막는다 */
  noDate: boolean;
  onAdd: (list: Stop[]) => void;
  onRemove: (list: Stop[]) => void;
  onUnloadChange: (id: string, minutes: number) => void;
  /** 약속 시간대 바꾸기. null 이면 엑셀·메모 값으로 */
  onWindowChange: (id: string, w: TimeWindow | null) => void;
  /** 배송지 담당자 바꾸기. null 이면 엑셀·이력관리 값으로 */
  onContactChange: (id: string, name: string | null) => void;
  /** 관공서 표시 켜기 · 끄기 (혼자 가는 운행, 큰 차만) */
  onGovChange: (id: string, on: boolean) => void;
  /** 납품요청일 정하기 (그 날짜 목록으로). null 이면 대기 목록으로 */
  onDateChange: (s: Stop, date: string | null) => void;
  /** 고를 수 있는 가장 이른 날짜 (오늘) */
  minDate: string;
  /** 확인 필요 표시를 누르면 확인 필요 탭으로 */
  onOpenIssues?: () => void;
  /** 오른쪽 배차 목록 상자 맨 아래 ([다음: 배차 계획 →]). 상자가 화면에 붙어 있어 늘 보인다 */
  footer?: ReactNode;
}) {
  const [region, setRegion] = useState("");
  // [+ 넣기] 뒤: 오른쪽 배차 목록이 그 줄로 내려가고 2초 반짝 (합계도 반짝)
  const [flash, setFlash] = useState<string[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const add = (list: Stop[]) => {
    if (!list.length) return;
    onAdd(list);
    // 넣으면 왼쪽 '넣은 곳' 묶음은 접는다 (열어 둔 채면 줄이 길어져 다음 곳을 찾기 어렵다)
    setClosed((prev) => (prev.has("__picked") ? prev : new Set(prev).add("__picked")));
    setFlash(list.map((x) => x.id));
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash([]), 2000);
  };
  useEffect(() => {
    const el = flash[0] ? rowRefs.current[flash[0]] : null;
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [flash, picked]);
  // 왼쪽: 넣은 줄이 맨 위 묶음으로 올라가면, 바로 다음(아직 안 고른) 줄이 누른 자리에 오도록 부드럽게 스크롤
  const listBox = useRef<HTMLDivElement>(null);
  const leftRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const follow = useRef<{ id: string; top: number } | null>(null);
  const addOne = (s: Stop, next: Stop | undefined) => {
    const el = leftRefs.current[s.id];
    follow.current = next && el ? { id: next.id, top: el.getBoundingClientRect().top } : null;
    add([s]);
  };
  useEffect(() => {
    const f = follow.current;
    follow.current = null;
    const box = listBox.current;
    const el = f ? leftRefs.current[f.id] : null;
    if (!f || !box || !el) return;
    const dy = el.getBoundingClientRect().top - f.top;
    // 넓은 화면은 상자 안 스크롤이 없고 페이지가 스크롤된다
    if (box.scrollHeight > box.clientHeight + 1) box.scrollBy({ top: dy, behavior: "smooth" });
    else window.scrollBy({ top: dy, behavior: "smooth" });
  }, [picked]);
  const pickedIds = useMemo(() => new Set(picked.map((s) => s.id)), [picked]);
  const [query, setQuery] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  // '○/○에 넣은 곳' 묶음은 기본으로 접는다 (오른쪽 배차 목록에 같은 내용이 보임)
  const [closed, setClosed] = useState<Set<string>>(new Set(["__picked"]));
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
    return [...waiting, ...picked]
      .filter((s) => !region || region === GROUP_ALL || s.regionId === region)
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
  }, [waiting, picked, region, query, urgentOnly, from, to, urgency, orderDateOf]);

  // 넣은 곳은 맨 위 '넣은 곳' 묶음으로 모은다. 아래 권역 묶음에는 아직 안 넣은 곳만
  // 순서는 오른쪽 배차 목록과 같게 (권역 순 → 넣은 순)
  const pickedGroups = groupByRegion(picked);
  const pickedOrder = new Map(pickedGroups.flatMap((g) => g.list).map((x, i) => [x.id, i]));
  const pickedTop = filtered.filter((s) => pickedIds.has(s.id)).sort((a, b) => (pickedOrder.get(a.id) ?? 0) - (pickedOrder.get(b.id) ?? 0));
  // 기본은 권역으로 안 나누고 한 목록. [권역별로 보기]나 권역 하나를 고를 때만 권역 묶음
  const rest = filtered.filter((s) => !pickedIds.has(s.id));
  const groups: (Group & { isPicked?: boolean; flat?: boolean })[] = [
    ...(pickedTop.length ? [{ regionId: "__picked", name: `✓ ${dateLabel}에 넣은 곳`, color: "#1e7a3c", list: pickedTop, isPicked: true }] : []),
    ...(region ? groupByRegion(rest) : rest.length ? [{ regionId: "__all", name: "", color: "", list: rest, flat: true }] : []),
  ];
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
      <section className="flex min-w-0 flex-col overflow-clip rounded-card shadow-card border border-line bg-white">
        {/* 제목 줄: 오른쪽 배차 목록과 같은 모양 (연한 띠 · 이름 · 합계 · 버튼 하나) */}
        <header className="rounded-t-[10px] border-b border-line bg-[#f3f6fb] px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-body font-bold text-ink">대기 목록</h3>
            <span className="text-body font-semibold text-ink">
              {waiting.length}곳 · {formatKg(kgOf(waiting))}
            </span>
          </div>
        </header>
        {/* 찾기: 한 줄 (검색 · 권역 · 긴급만 · 발주일). 고른 것이 있으면 버튼이 남색 */}
        <div className="relative flex items-center gap-2 border-b border-line px-4 py-2.5">
          <input className={`${input} h-8 min-w-0 flex-1`} placeholder="아파트·주소 검색" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="아파트·주소 검색" />
          <select className={`${input} h-8 w-[130px] ${region ? "border-brand-navy font-semibold text-brand-navy" : ""}`} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="권역">
            <option value="">전체 보기</option>
            <option value={GROUP_ALL}>권역별로 보기</option>
            {regionsInWaiting.map((g) => (
              <option key={g.regionId} value={g.regionId}>
                {g.name} ({g.list.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={urgentOnly}
            onClick={() => setUrgentOnly((v) => !v)}
            className={`h-8 shrink-0 cursor-pointer rounded-md border px-3 text-body font-semibold ${
              urgentOnly ? "border-red-700 bg-red-50 text-red-700" : "border-line bg-white text-muted hover:bg-canvas"
            }`}
          >
            긴급만
          </button>
          <button
            type="button"
            aria-expanded={dateOpen}
            onClick={() => setDateOpen((v) => !v)}
            className={`h-8 shrink-0 cursor-pointer rounded-md border px-3 text-body font-semibold ${
              from || to ? "border-brand-navy bg-brand-sky-pale text-brand-navy" : "border-line bg-white text-muted hover:bg-canvas"
            }`}
            title={`${orderBasis}로 거르기`}
          >
            {from || to ? `${orderBasis} ${from ? formatDate(from) : ""} ~ ${to ? formatDate(to) : ""}` : `${orderBasis} ▾`}
          </button>
          {dateOpen && (
            <div className="absolute top-full right-4 z-20 mt-1 flex items-center gap-2 rounded-xl border border-line bg-white p-3 text-sub text-muted shadow-[0_8px_24px_rgba(16,24,40,0.14)]">
              <span className="shrink-0">{orderBasis}</span>
              <DateField className={`${input} h-8 w-[140px]`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label={`${orderBasis} 부터`} />
              <span>~</span>
              <DateField className={`${input} h-8 w-[140px]`} value={to} onChange={(e) => setTo(e.target.value)} aria-label={`${orderBasis} 까지`} />
              {(from || to) && (
                <button
                  type="button"
                  className="h-8 shrink-0 cursor-pointer rounded-md px-2 font-semibold text-muted hover:bg-canvas hover:text-ink"
                  onClick={() => {
                    setFrom("");
                    setTo("");
                  }}
                >
                  지우기
                </button>
              )}
              <button type="button" className={btn.small} onClick={() => setDateOpen(false)}>
                닫기
              </button>
            </div>
          )}
        </div>

        {/* 넓은 화면: 상자 안 스크롤 없이 페이지 스크롤 하나로 (내리면 제목·탭이 올라가 목록이 화면을 다 씀). 좁은 화면은 상자 안 스크롤 */}
        <div ref={listBox} className="max-h-[640px] overflow-y-auto xl:max-h-none xl:overflow-visible">
          {locked ? (
            <p className="py-16 text-center text-body text-muted">불러오는 중…</p>
          ) : (
            groups.length === 0 && <p className="py-10 text-center text-body text-muted">조건에 맞는 대기 건이 없습니다.</p>
          )}
          {groups.map((g) => {
            const open = g.flat || !closed.has(g.regionId);
            return (
              <div key={g.regionId} className="border-b border-line-soft last:border-b-0">
                {!g.flat && (
                <div className={`sticky top-0 z-[1] xl:top-16 flex cursor-pointer items-center gap-2 px-4 py-1.5 ${g.isPicked ? "bg-[#e6f6ec]" : "bg-[#f3f6fb]"}`} onClick={rowToggle(() => toggle(g.regionId))}>
                  <button type="button" className="flex cursor-pointer items-center gap-2" data-row-toggle aria-expanded={open}>
                    <span className="w-3 text-tag text-muted">{open ? "▼" : "▶"}</span>
                    <span className="size-2 rounded-full" style={{ background: g.color }} />
                    <b className="text-body">{g.name}</b>
                  </button>
                  <span className="text-sub text-muted">
                    {g.list.length}곳 · {formatKg(kgOf(g.list))}
                  </span>
                  {/* 넣은 곳 묶음은 보기만 (빼기는 오른쪽 배차 목록에서) */}
                  {g.isPicked ? null : (
                    <button type="button" className={`${btn.small} ml-auto`} disabled={locked || noDate} onClick={() => add(g.list.filter((s) => checks[s.id]?.status !== "blocked"))}>
                      전체 넣기
                    </button>
                  )}
                </div>
                )}
                {open &&
                  g.list.map((s, idx) => {
                    const c = checks[s.id];
                    const u = urgency[s.id];
                    const st = c && c.status !== "none" ? STATUS[c.status] : null;
                    const isIn = pickedIds.has(s.id);
                    return (
                      <div key={s.id} ref={(el) => { leftRefs.current[s.id] = el; }} className={`flex flex-col gap-1 border-t border-line-soft px-4 py-3 first:border-t-0 ${isIn ? "bg-canvas" : "hover:bg-canvas/60"}`}>
                        {/* 상자는 [+ 넣기] 하나만. 1줄: 발주일 · 표시 / 2줄: 아파트 (시·구) | 무게 · [+ 넣기] / 3줄: 품목 / 4줄: 글자 버튼 (날짜 · 희망 시간 · 담당자 · 자세히) */}
                        <div className={`flex flex-wrap items-center gap-1.5 ${isIn ? "opacity-50" : ""}`}>
                          <OrderDate u={u} />
                          {u?.urgent && <span className={badge.blocked}>긴급 {u.days}일</span>}
                          {returnedOf(s) && (
                            <span className={badge.differ} title="출발 뒤 일정이 바뀌어 관리자 모드에서 뺀 곳입니다. 배차 이력에는 '빠짐'으로 남아 있습니다.">
                              빠짐에서 돌아옴 ({md(returnedOf(s)!)})
                            </span>
                          )}
                          {/* 관공서는 아래 [관공서 ✓] 버튼이 보여 주므로 여기서는 지하·독차만 */}
                          <SoloTag stop={s} hideGov />
                          <NewAreaTag stop={s} />
                          <IssueBadge stop={s} />
                          <ExcelTag stop={s} />
                          <BorrowTag stop={s} />
                          {pendingOf(s) && <PendingTag />}
                          {st && (
                            <span className={st.cls} title={c!.reason}>
                              {st.text}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4">
                          <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${isIn ? "opacity-50" : ""}`}>
                            <div className="flex min-w-0 items-baseline gap-1.5">
                              <b className="truncate text-body font-bold text-ink" title={s.apartment}>
                                {s.apartment}
                              </b>
                              <span className="shrink-0 text-body text-muted" title={s.address}>
                                ({shortAddress(s.address)})
                              </span>
                            </div>
                            <span className="truncate text-body text-[#475467]" title={itemSummary(s)}>
                              {firstItem(s)}
                            </span>
                          </div>
                          <span className={`shrink-0 text-body font-bold text-ink tabular-nums ${isIn ? "opacity-50" : ""}`}>{formatKg(s.weightKg)}</span>
                          {isIn ? (
                            <span className="w-[84px] shrink-0 text-center text-body font-semibold text-[#1e7a3c]">✓ {dateLabel.split(" ")[0]}에 넣음</span>
                          ) : (
                            <button type="button" className="h-9 w-[84px] shrink-0 cursor-pointer rounded-lg bg-[#eef0f8] text-body font-bold text-brand-navy transition-colors hover:bg-brand-navy hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-not-allowed disabled:opacity-40" disabled={locked || noDate} onClick={() => addOne(s, g.list[idx + 1])} aria-label={`${s.apartment} ${dateLabel}에 넣기`}>
                              + 넣기
                            </button>
                          )}
                        </div>
                        {!isIn && (
                        <div className="flex flex-wrap items-center gap-1.5 text-body">
                          <span className={`relative ${PLAIN}`} title="납품요청일 (정하면 그 날짜 목록으로)">
                            날짜 정하기
                            <DateField
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              value=""
                              min={minDate}
                              onChange={(e) => e.target.value && onDateChange(s, e.target.value)}
                              aria-label={`${s.apartment} 납품요청일`}
                            />
                          </span>
                          <TimeWindowPicker name={s.apartment} value={s.timeWindow} source={s.windowSource} sheetValue={s.sheetWindow} onChange={(w) => onWindowChange(s.id, w)} boxClass={PLAIN_BOX} plain freeLabel="희망 시간" />
                          <ContactInput stop={s} onChange={(v) => onContactChange(s.id, v)} plain />
                          <GovToggle stop={s} onChange={(on) => onGovChange(s.id, on)} />
                          <button type="button" className={PLAIN} onClick={() => toggleShown(s.id)} aria-expanded={shown.has(s.id)}>
                            {shown.has(s.id) ? "자세히 ▴" : "자세히 ▾"}
                          </button>
                        </div>
                        )}
                        {!isIn && shown.has(s.id) && <StopDetail stop={s} />}
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>
      </section>

      {/* 오른쪽: 이 날 배차 목록 */}
      <section className="flex min-w-0 flex-col overflow-clip rounded-card shadow-card border-2 border-brand-navy bg-white xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start">
        <header className="rounded-t-[10px] border-b border-line bg-[#f3f6fb] px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-body font-bold text-brand-navy">{noDate ? "배차 목록" : `${dateLabel} 배차 목록`}</h3>
            <span className={`rounded px-1 text-body font-semibold text-ink transition-colors ${flash.length ? "bg-brand-sky-pale text-brand-navy" : ""}`}>
              {picked.length}곳 · {formatKg(kgOf(picked))}
            </span>
            {picked.some((s) => !sentOf(s)) && (
              <button type="button" className={`${btn.small} ml-auto`} onClick={() => onRemove(picked.filter((s) => !sentOf(s)))} title={picked.some(sentOf) ? "기사님께 보낸 곳은 빼지 않습니다" : undefined}>
                {picked.some(sentOf) ? "안 보낸 곳 모두 빼기" : "모두 빼기"}
              </button>
            )}
          </div>
        </header>
        <div className="max-h-[640px] overflow-y-auto xl:max-h-none xl:min-h-0 xl:flex-1">
          {picked.length === 0 && (
            <p className="px-6 py-12 text-center text-body leading-relaxed text-muted">
              비어 있음
            </p>
          )}
          {pickedGroups.map((g) => (
            <div key={g.regionId}>
              <div className="flex items-center gap-2 bg-canvas px-4 py-1">
                <span className="size-2 rounded-full" style={{ background: g.color }} />
                <b className="text-body">{g.name}</b>
                <span className="text-sub text-muted">
                  {g.list.length}곳 · {formatKg(kgOf(g.list))}
                </span>
              </div>
              {g.list.map((s) => {
                const open = shown.has(s.id);
                const sent = sentOf(s);
                return (
                  <div key={s.id} ref={(el) => { rowRefs.current[s.id] = el; }} className={`border-t border-line-soft transition-colors duration-500 ${flash.includes(s.id) ? "bg-brand-sky-pale" : open ? "bg-canvas/60" : ""}`}>
                    {/* 평소엔 이름만 한 줄: 아파트 · 표시 | 무게 · ✕. 이름을 누르면 아래에 날짜 · 희망 시간 · 현장 담당자 · 하차 시간 · 자세한 내용 */}
                    <div className="flex min-h-10 cursor-pointer items-center gap-2 px-4" onClick={rowToggle(() => toggleShown(s.id))}>
                      <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left" data-row-toggle aria-expanded={open}>
                        <span className="w-3 shrink-0 text-tag text-faint">{open ? "▼" : "▶"}</span>
                        <b className="truncate text-body font-bold text-ink" title={s.apartment}>
                          {s.apartment}
                        </b>
                        {urgency[s.id]?.urgent && <span className={badge.blocked}>긴급</span>}
                        <SoloTag stop={s} />
                        <NewAreaTag stop={s} />
                        {s.timeWindow && !open && <span className="shrink-0 text-body font-semibold text-brand-navy">{windowLabel(s.timeWindow)}</span>}
                        <ExcelTag stop={s} />
                        <BorrowTag stop={s} />
                        {pendingOf(s) && <PendingTag />}
                      </button>
                      <IssueBadge stop={s} onClick={onOpenIssues} />
                      <span className="shrink-0 text-body font-bold text-ink tabular-nums">{formatKg(s.weightKg)}</span>
                      {sent ? (
                        <span className="flex size-7 shrink-0 items-center justify-center text-body" title="기사님께 보낸 곳이라 잠겨 있습니다 (확정 목록에서 확정 취소 뒤 고침)" aria-label={`${s.apartment} 잠김`}>
                          🔒
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-sub text-muted hover:bg-red-50 hover:text-red-700"
                          onClick={() => onRemove([s])}
                          aria-label={`${s.apartment} 빼기`}
                          title="빼기 (대기 목록으로)"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                    {open && (
                      <div className="flex flex-col gap-1.5 px-4 pb-3 pl-9">
                        {sent && <p className="mt-1 text-body font-semibold text-[#b54708]">🔒 기사님께 보낸 곳이라 못 고쳐요 (고치려면 확정 목록에서 확정 취소)</p>}
                        {/* 보낸 곳: fieldset disabled 로 날짜 · 희망 시간 · 담당자 · 하차 시간을 한꺼번에 막는다 */}
                        <fieldset disabled={sent} className={`${FIELDS} min-w-0 disabled:opacity-60`}>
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
                          <GovToggle stop={s} onChange={(on) => onGovChange(s.id, on)} />
                        </fieldset>
                        <StopDetail stop={s} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {footer && <div className="rounded-b-[10px] border-t border-line bg-white px-4 py-3">{footer}</div>}
      </section>
    </div>
  );
}




/** 주소에서 시·군·구만 ("경기도 광주시 송정로 69" → "광주시"). 상세주소는 자세히에서 */
function shortAddress(addr: string): string {
  const parts = (addr ?? "").trim().split(/\s+/).filter(Boolean);
  const area = parts.filter((p) => /(시|군|구)$/.test(p) && !/(특별시|광역시|특별자치시)$/.test(p)).slice(0, 2);
  if (area.length) return area.join(" ");
  return parts.slice(0, 2).join(" ");
}

/** 품목 한 줄: 첫 품목 + '외 N건' (전체는 마우스를 올리면) */
function firstItem(s: Stop): string {
  const one = itemSummary({ ...s, orders: s.orders.slice(0, 1) });
  return s.orders.length > 1 ? `${one} 외 ${s.orders.length - 1}건` : one || "품목 없음";
}

/** 발주일(없으면 접수일) · 며칠 전. 올해가 아니면 연도도. 1년 넘으면 날 수 대신 '1년 넘음' */
function OrderDate({ u, onDark }: { u: Urgency | null; onDark?: boolean }) {
  if (!u) return null;
  const day = formatDate(u.baseDate);
  const ago = u.days > 365 ? " · 1년 넘음" : u.days > 0 ? ` · ${u.days}일 전` : u.days === 0 ? " · 오늘" : "";
  return (
    <span className={`shrink-0 text-body tabular-nums ${onDark ? (u.urgent ? "font-semibold text-[#ffb4ab]" : "text-white/85") : u.urgent ? "font-semibold text-red-700" : "text-muted"}`} title={`${u.basis} ${u.baseDate}`}>
      {u.basis === "발주일" ? "발주" : "접수"} {day}
      {ago}
    </span>
  );
}

const md = (d: string) => (d ? formatDate(d) : "");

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
    <div ref={box} className="mt-1.5 mb-0.5 flex flex-col gap-1 rounded-card border border-line-soft bg-canvas px-3 py-2 text-body">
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



/** 배송지 담당자: 적고 칸을 나가면(또는 Enter) 저장. 비우면 엑셀·이력관리 값으로 */
// 납품 일정 줄의 세 칸(납품요청일 · 희망 시간 · 배송지 담당자)을 같은 크기로
/** 카드 규격: 대기 목록 · 배차 목록 같이 쓴다 */
/** 테두리 없는 글자 버튼 (대기 목록 카드 아랫줄) */
/** 줄 아래 글자 버튼 모양 (누를 수 있게 보이도록 연한 칸). 색은 PLAIN 에 */
const PLAIN_BOX = "inline-flex h-7 cursor-pointer items-center rounded-md border px-2 font-semibold";
const PLAIN = `${PLAIN_BOX} border-[#d5dcea] bg-[#f5f7fb] text-brand-navy hover:border-brand-sky hover:bg-brand-sky-pale`;
const FIELDS = "mt-1.5 flex flex-wrap items-center gap-1.5";
const FIELD = "h-8 w-[132px] px-2 py-0 text-body";
/** 줄 오른쪽 버튼·고르기 칸도 같은 높이로 */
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
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-sub text-faint">분 (하차)</span>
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

function ContactInput({ stop, onChange, plain }: { stop: Stop; onChange: (name: string | null) => void; plain?: boolean }) {
  const commit = (v: string) => {
    const next = v.trim();
    if (next === stop.contactName) return;
    onChange(next || null);
  };
  return (
    <input
      key={stop.contactName}
      className={
        plain
          ? // 비어 있으면 칸 테두리를 보여 적을 곳임을 알리고, 이름이 있으면 이름만 (누르면 고칠 수 있게 칸이 보인다)
            `h-7 w-[170px] rounded-md border px-1.5 text-sub font-semibold text-brand-navy placeholder:font-normal placeholder:text-muted focus:border-brand-sky focus:bg-white focus:outline-none ${
              stop.contactName ? "border-transparent bg-transparent hover:border-line" : "border-line bg-white"
            }`
          : `${input} ${FIELD} ${stop.contactSource === "manual" ? "border-brand-sky" : ""}`
      }
      defaultValue={stop.contactName}
      placeholder={plain ? "현장 담당자(받는 분)" : "현장 담당자(받는 분)"}
      maxLength={40}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      aria-label={`${stop.apartment} 현장 담당자`}
      title={stop.contactSource === "manual" ? "직접 적은 현장 담당자(받는 분)" : "현장 담당자(받는 분)"}
    />
  );
}

/** 권역 목록에 없는 곳 (경북 등). 막지 않고 주소만 맞으면 배차에 들어간다 */
function NewAreaTag({ stop }: { stop: Stop }) {
  const label = newAreaLabel(stop);
  if (!label) return null;
  return (
    <span className={`${badge.info} shrink-0 cursor-help whitespace-nowrap`} title="평소 권역에 없는 곳이에요. 주소만 맞으면 그대로 배차돼요.">
      {label}
    </span>
  );
}

/** 지하(또는 메모에 독차) · 관공서: 다른 곳과 묶지 않고 혼자 가는 곳 */
function SoloTag({ stop, hideGov }: { stop: Stop; hideGov?: boolean }) {
  const solo = soloOf(stop);
  if (!solo || (hideGov && solo === "관공서")) return null;
  return (
    <span
      className={`${solo === "관공서" ? badge.gov : badge.solo} shrink-0`}
      title={solo === "관공서" ? "관공서: 혼자 가는 운행, 큰 차(25톤) 기사님만" : "지하(또는 메모에 독차)라 다른 곳과 섞지 않고 혼자 갑니다"}
    >
      {soloLabel(solo)}
    </span>
  );
}

/** [🏛 관공서] 켜기 · 끄기. 자동으로 고르지 않는다 (25톤 차라 담당자가 직접 확인) */
function GovToggle({ stop, onChange }: { stop: Stop; onChange: (on: boolean) => void }) {
  const on = !!stop.gov;
  return (
    <button
      type="button"
      className={on ? `${PLAIN_BOX} border-brand-navy bg-brand-navy text-white` : PLAIN}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      title={on ? "관공서 표시 끄기" : "관공서로 표시 (혼자 가는 운행, 큰 차(25톤) 기사님만)"}
    >
      {on ? "관공서 ✓" : "관공서"}
    </button>
  );
}

/** 확정 운행에 든 곳인데 지금 보기에 없어 다른 쪽에서 가져온 곳 (_lib/lock-rows.ts) */
export function BorrowTag({ stop }: { stop: Pick<Stop, "orders"> }) {
  const from = stop.orders.find((o) => o.borrowed)?.borrowed;
  if (!from) return null;
  return (
    <span
      className={`${from === "excel" ? badge.differ : badge.neutral} shrink-0`}
      title={from === "excel" ? "엑셀로 확정한 곳이라 지금 보기(이력관리)에 없어 남겨 둔 엑셀 내용으로 보여 줍니다" : "이력관리로 확정한 곳이라 지금 엑셀에 없어 이력관리 내용으로 보여 줍니다"}
    >
      {from === "excel" ? "엑셀에서 가져옴" : "이력관리에서 가져옴"}
    </span>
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

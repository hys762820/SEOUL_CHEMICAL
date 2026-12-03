"use client";

// 관련 법령 탭의 묶음 한 줄(law-groups.ts). 줄 어디를 눌러도(마우스) 펼치고, 키보드는 법령 이름 단추(aria-expanded)로 펼친다.
// 관련 품목 태그·원문 링크가 있어서 줄 전체를 button으로 감싸지 않는다(change-item.tsx와 같은 방식).
// 펼친 곳: 왼쪽 "법률 · 시행령 · 시행규칙"(각 판의 공포일·번호, 시행일, 상태 배지, 원문 ↗), 오른쪽 "2026년 개정 이력"(묶음 전체, 최신 순, 앞에 어느 것인지),
// 아래 "관련 품목"(전부, 번호·이름 + 이유 작게. 이름을 누르면 ?tab=items&item=번호).
// 줄의 관련 품목 "+N"은 그 자리에서 숨은 품목을 펼치고 "접기"로 접는다(줄 펼치기와 따로, RelatedTags).
// 홀수 줄 옅은 줄무늬, 펼친 줄은 옅은 하늘색 바탕. 휴대폰 폭에서는 칸이 세로로 쌓인다.

import Link from "next/link";
import { useState } from "react";
import type { LawGroup, LawStatus } from "../_lib/law-groups";
import { AppliesBadge } from "./applies-badge";
import { RelatedTags } from "./change-item";
import { LAWS_COLS_MD } from "./view";
import type { ViewState } from "./view";


export function LawGroupRow({ g, odd, tagView }: { g: LawGroup; odd: boolean; tagView: ViewState }) {
  const [open, setOpen] = useState(false);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <li className={`border-t border-line-soft ${open ? "bg-brand-sky-pale" : odd ? "bg-canvas/60" : "bg-white"}`}>
      <div
        onClick={() => setOpen((v) => !v)}
        className={`grid cursor-pointer grid-cols-1 gap-x-3 gap-y-1.5 px-3 py-3 text-[14px] md:items-start ${LAWS_COLS_MD}`}
      >
        {/* 법령 */}
        <div className="min-w-0">
          <button
            type="button"
            aria-expanded={open}
            onClick={(e) => {
              stop(e);
              setOpen((v) => !v);
            }}
            className="text-left text-[15px] leading-snug font-bold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            <span aria-hidden className="mr-1 inline-block w-3 text-ink">
              {open ? "⌄" : "›"}
            </span>
            {g.name}
          </button>
          <p className="pl-4 text-[13px] text-ink">{g.why}</p>
        </div>
        {/* 최근 공포 */}
        <div className="tabular-nums">
          <Label>최근 공포</Label>
          {g.latest ? (
            <>
              <b className="text-ink">{g.latest.date}</b>
              <span className="block text-[13px] text-ink">
                {g.latest.role}
                {g.latest.revisionType ? ` · ${g.latest.revisionType}` : ""}
              </span>
            </>
          ) : (
            <span className="text-ink">아직 확인 전</span>
          )}
        </div>
        {/* 시행 */}
        <div className="tabular-nums">
          <Label>시행</Label>
          <StatusBadge s={g.status} />
          {g.status.date && (
            <span className="mt-0.5 block text-ink">
              {g.status.kind === "partial" ? `일부 조항 ${g.status.date} · D-${g.status.dDay}` : g.status.date}
            </span>
          )}
        </div>
        {/* 적용 여부 */}
        <div>
          <Label>적용 여부</Label>
          <AppliesBadge applies={g.applies} />
          {g.appliesNote && <p className="mt-0.5 text-[13px] text-ink">{g.appliesNote}</p>}
        </div>
        {/* 관련 품목 */}
        <div className="min-w-0" onClick={stop}>
          <RelatedTags related={g.related} view={tagView} labelClass="md:hidden" />
        </div>
        {/* 원문 */}
        <div className="md:text-right">
          {/* 원문: 묶음 안에서 가장 최근 개정된 판(예: "개정 시행령 원문")으로. 개정 정보가 없으면 법률(고시) 원문 */}
          <a
            href={g.latest?.url ?? g.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={stop}
            className="text-[13.5px] font-semibold whitespace-nowrap text-brand-sky hover:underline"
          >
            {g.latest ? `개정 ${g.latest.role} 원문` : `${g.members[0]?.role ?? "법률"} 원문`} ↗
          </a>
        </div>
      </div>

      {open && (
        <div className="grid gap-3 px-3 pb-3 md:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h4 className="bg-canvas px-4 py-2 text-[14px] font-bold text-brand-navy">
              {g.members.map((m) => m.role).join(" · ")}
            </h4>
            <ul className="divide-y divide-line-soft px-4 text-[14px]">
              {g.members.map((m) => (
                <li key={m.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 tabular-nums">
                  <b className="w-16 shrink-0 text-ink">{m.role}</b>
                  <span className="text-ink">
                    공포 {m.promulgatedOn ?? "-"}
                    {m.promulgationNo ? ` 제${m.promulgationNo}호` : ""}
                  </span>
                  <span className="font-semibold text-ink">시행 {m.effectiveOn ?? "-"}</span>
                  <StatusBadge s={m.status.kind === "partial" ? { kind: "inForce", date: m.effectiveOn, dDay: null } : m.status} />
                  {/* 일부 조항 시행일(법 전체 시행일과 다른 날): 작게 */}
                  {m.partial.length > 0 && (
                    <span className="order-last basis-full pl-[76px] text-[12.5px] text-ink">
                      {m.partial.map((p) => `일부 조항 ${p.date}${p.upcoming ? ` 시행 예정 · D-${p.dDay}` : " 시행"}`).join(" / ")}
                    </span>
                  )}
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="ml-auto text-[13.5px] font-semibold text-brand-sky hover:underline">
                    {m.role} 원문 ↗
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h4 className="bg-canvas px-4 py-2 text-[14px] font-bold text-brand-navy">2026년 개정 이력</h4>
            {g.history.length === 0 ? (
              <p className="px-4 py-3 text-[14px] text-ink">불러온 개정 없음</p>
            ) : (
              <ul className="space-y-1.5 px-4 py-3 text-[14px]">
                {g.history.map((h, i) => (
                  <li key={i} className="tabular-nums">
                    <b className="mr-1.5 text-ink">{h.role}</b>
                    <span className="text-ink">{h.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {/* 관련 품목 전부(잘리지 않게). 이름을 누르면 품목별 현재 규제 탭의 그 품목 */}
          <section className="overflow-hidden rounded-xl border border-line bg-white md:col-span-2">
            <h4 className="bg-canvas px-4 py-2 text-[14px] font-bold text-brand-navy">
              관련 품목{g.related && !g.related.all && g.related.items.length > 0 ? ` ${g.related.items.length}` : ""}
            </h4>
            {!g.related || (!g.related.all && g.related.items.length === 0) ? (
              <p className="px-4 py-3 text-[14px] text-ink">관련 품목 없음</p>
            ) : g.related.all ? (
              <p className="px-4 py-3 text-[14px] text-ink">
                모든 품목{g.related.reason && <span className="ml-2 text-[13px] text-ink">{g.related.reason}</span>}
              </p>
            ) : (
              <ul className="grid gap-x-4 gap-y-1.5 px-4 py-3 text-[14px] sm:grid-cols-2 lg:grid-cols-3">
                {g.related.items.map((i) => (
                  <li key={i.no} className="min-w-0">
                    <Link
                      href={`/regulation?tab=items&item=${i.no}`}
                      title={`${i.no}. ${i.nameKo} 품목별 현재 규제 보기`}
                      className="font-semibold text-ink underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
                    >
                      {i.no}. {i.nameKo}
                    </Link>
                    {i.reason && <span className="block text-[12px] break-words text-ink">{i.reason}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </li>
  );
}

/** 휴대폰 폭에서만 보이는 칸 이름 */
function Label({ children }: { children: React.ReactNode }) {
  return <span className="mr-2 text-[12.5px] text-ink md:hidden">{children}</span>;
}

/** 시행 상태 표시(관련 법령 탭·바뀐 내역 탭 같이): 30일 안 "곧 시행 · D-N", 그 뒤 "시행 예정 · D-N", 시행 중, 확인 전 */
export function StatusBadge({ s }: { s: LawStatus }) {
  const base = "inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";
  if (s.kind === "soon") return <span className={`${base} bg-brand-navy text-white`}>곧 시행 · D-{s.dDay}</span>;
  if (s.kind === "upcoming") return <span className={`${base} border border-brand-sky text-brand-sky`}>시행 예정 · D-{s.dDay}</span>;
  if (s.kind === "partial")
    return <span className={`${base} border border-brand-sky text-brand-sky`}>시행 중 · 일부 조항 시행 예정</span>;
  if (s.kind === "inForce") return <span className={`${base} bg-canvas text-ink ring-1 ring-line`}>시행 중</span>;
  return <span className={`${base} text-ink`}>확인 전</span>;
}

"use client";

// 관련 법령 탭의 묶음 한 건(law-groups.ts). 2026-12-03 "칸 나눈 표"에서 두 줄 목록으로(국가법령정보센터 최신법령 목록처럼):
//   1줄 [품목 태그] 법령 묶음 이름(굵게) + 오른쪽 상태(곧 시행·시행 예정 · D-N, 시행 중 · 일부 조항 시행 예정, 시행 중)
//   2줄(작게) 최근 공포 2026.11.10 · 시행 2027.04.21 · 시행규칙 · 일부개정 · 적용 여부 ○○ · 개정 시행규칙 원문 ↗
// 건과 건 사이는 얇은 선 하나(laws-tab.tsx 의 ul divide-y). 상자·그림자 없음. 휴대폰 폭도 같은 모양(줄바꿈만).
// 줄 어디를 눌러도(마우스) 펼치고, 키보드는 이름 단추(aria-expanded). 품목 태그·원문 링크는 펼치기와 따로.
// 펼친 곳(옅은 바탕, 테두리 없음, 2026-12-04 순서 바꿈): 관련 품목 전부(이름을 누르면 품목 상세, + 감시 고시 안내 한 줄) →
// 법률·시행령·시행규칙(같은 두 줄 모양: 어느 것 제N호 + 상태 / 공포 · 시행 · 일부 조항 · 원문 ↗) → 입법예고·행정예고(2026-12-04) → 2026년 개정 이력.
// 진행 중인 예고가 있으면 접힌 줄 날짜 칸 위에 "예고 중 · 의견 마감 D-N"(notice-parts.tsx).
// 감시 까닭은 펼친 곳에 쓰지 않고 접힌 줄의 법 이름 옆 (i)에 "감시 까닭: …"(InfoTip).

import Link from "next/link";
import { useState } from "react";
import type { LawGroup, LawStatus } from "../_lib/law-groups";
import { AppliesBadge } from "./applies-badge";
import { InfoTip } from "./info-tip";
import { DateCell, ItemCell, ItemLead, Meta, SourceLink } from "./list-parts";
import { NoticeList, NoticeOpenLine } from "./notice-parts";
import { BillList, BillPendingLine } from "./bill-parts";
import { LIST_CELL, LIST_ROW, LIST_ROW_PLAIN } from "./view";
import { dotDate, dotDates } from "./view";
import type { ViewState } from "./view";


export function LawGroupRow({ g, tagView, today }: { g: LawGroup; odd?: boolean; tagView: ViewState; today: string }) {
  const [open, setOpen] = useState(false);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const leadItems = g.related && !g.related.all ? g.related.items : [];
  const leadAll = Boolean(g.related?.all);
  const hasLead = leadAll || leadItems.length > 0;
  // 2줄: 어느 것 · 제개정 · 원문 ↗ (날짜는 오른쪽 날짜 칸, 적용 여부는 날짜 칸 왼쪽)
  // 정보 줄: 어느 것 · 제개정(원문 링크는 제목 오른쪽)
  const meta: React.ReactNode[] = g.latest ? [g.latest.role, g.latest.revisionType] : ["아직 확인 전"];
  const srcLabel = g.latest ? `개정 ${g.latest.role} 원문` : `${g.members[0]?.role ?? "법률"} 원문`;
  return (
    <li className="py-4">
      {/* 한 건(2026-12-03): 왼쪽 1줄 "› 19. 글리세린 · 화장품법"(같은 색·굵기) / 2줄 어느 것 · 제개정 · 원문 ↗,
          가운데 적용 여부(+ 설명 (i)), 오른쪽 날짜 칸(시행 굵게 / 상태 / 최근 공포 작게) */}
      <div onClick={() => setOpen((v) => !v)} className={`cursor-pointer ${LIST_ROW}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${g.name} 자세히 보기`}
          title={g.why}
          onClick={(e) => {
            stop(e);
            setOpen((v) => !v);
          }}
          className="mt-px inline-block w-3 text-[15px] leading-snug font-bold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          {open ? "⌄" : "›"}
        </button>
        {/* 관련 품목이 없고 확인 필요 안내(note)가 있으면 "-" 대신 "확인 필요"(보통 굵기, 옅은 글씨). 품목이 채워지면 저절로 품목 이름 */}
        <ItemCell>
          {hasLead ? (
            <ItemLead items={leadItems} all={leadAll} view={tagView} />
          ) : g.related?.note ? (
            <span className="font-normal text-muted">확인 필요</span>
          ) : (
            "-"
          )}
        </ItemCell>
        <div className={`${LIST_CELL} min-w-0`}>
          <p className="text-[15px] leading-snug text-ink">
            {/* 구분 글자는 쓰지 않는다(관련 법령은 모든 줄이 법령) */}
            <b>{g.name}</b>
            {/* 감시 까닭은 펼친 곳 대신 이름 옆 (i)로(2026-12-04). 누름이 줄 펼치기로 이어지지 않게 */}
            <span onClick={stop}>
              <InfoTip label="감시 까닭" text={`감시 까닭: ${g.why}`} />
            </span>
            <SourceLink href={g.latest?.url ?? g.url} label={srcLabel} />
          </p>
          <Meta parts={meta} />
        </div>
        <div className={`${LIST_CELL} flex items-center`} onClick={stop}>
          <AppliesBadge applies={g.applies} />
          {/* 적용 여부 설명(예: "화학물질 취급 전반(MSDS 근거 법)에 적용")은 줄에 쓰지 않고 (i)로 */}
          {g.appliesNote && <InfoTip label={`적용 여부 ${g.applies}`} text={g.appliesNote} />}
        </div>
        <div className={`${LIST_CELL} flex flex-col items-start gap-1.5 md:items-end`}>
          {/* 진행 중인 입법·행정예고가 있으면 날짜 칸 위에 한 줄(2026-12-04, notice-parts.tsx) */}
          <NoticeOpenLine notices={g.notices} today={today} />
          {/* 국회 계류 중인 법률안(2026-12-04, 30단계) */}
          <BillPendingLine bills={g.bills} />
          <DateCell
            main={`시행 ${dotDate(g.shownEffective)}`}
            badge={<StatusBadge s={g.status} />}
            sub={g.latest ? `최근 공포 ${dotDate(g.latest.date)}` : null}
          />
        </div>
      </div>

      {open && (
        <div className="mt-2 ml-[26px] space-y-3 bg-canvas px-3 py-2.5 text-[13.5px]">
          {/* 맨 위: 관련 품목 전부(잘리지 않게). 이름을 누르면 품목 상세(2026-12-04 맨 아래에서 옮김) */}
          <div>
            <p className="font-bold text-brand-navy">
              관련 품목{g.related && !g.related.all && g.related.items.length > 0 ? ` ${g.related.items.length}` : ""}
            </p>
            {!g.related || (!g.related.all && g.related.items.length === 0) ? (
              // 확인 필요 안내(note)가 있으면 "관련 품목 없음" 대신 안내만(아래 note 줄, 2026-12-04)
              g.related?.note ? null : <p className="text-ink">관련 품목 없음</p>
            ) : g.related.all ? (
              <p className="text-ink">
                모든 품목{g.related.reason && <span className="ml-2 text-[13px] text-ink">{g.related.reason}</span>}
              </p>
            ) : (
              <ul className="mt-1 grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {g.related.items.map((i) => (
                  <li key={i.no} className="min-w-0">
                    <Link
                      href={`/regulation?tab=items&item=${i.no}`}
                      title={`${i.no}. ${i.nameKo} 품목 상세 보기`}
                      className="font-semibold text-ink underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
                    >
                      {i.no}. {i.nameKo}
                    </Link>
                    {i.reason && <span className="block text-[12px] break-words text-ink">{i.reason}</span>}
                  </li>
                ))}
              </ul>
            )}
            {/* 관련 품목을 확인하지 못한 부분 안내(감시 고시, 2026-12-04) */}
            {g.related?.note && <p className="mt-1 text-[12.5px] text-ink">{g.related.note}</p>}
          </div>
          {/* 법률·시행령·시행규칙: 같은 모양(왼쪽 어느 것 제N호 / 일부 조항 · 제개정 · 원문 ↗, 오른쪽 날짜 칸) */}
          <ul className="divide-y divide-line">
            {g.members.map((m) => (
              <li key={m.name} className={`py-2 ${LIST_ROW_PLAIN}`}>
                <div className="min-w-0">
                  <b className="text-ink">
                    {m.role}
                    {m.promulgationNo ? <span className="ml-1.5 font-normal">제{m.promulgationNo}호</span> : null}
                  </b>
                  <Meta
                    parts={[
                      // 일부 조항 시행일(법 전체 시행일과 다른 날): "일부 조항"은 한 번만
                      ...m.partial.map((pt, i) => `${i === 0 ? "일부 조항 " : ""}${dotDate(pt.date)} ${pt.upcoming ? `시행 예정 D-${pt.dDay}` : "시행"}`),
                      m.revisionType,
                      <a key="src" href={m.url} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-brand-sky hover:underline">
                        {m.role} 원문 ↗
                      </a>,
                    ]}
                  />
                </div>
                <div />
                <DateCell
                  main={`시행 ${dotDate(m.effectiveOn)}`}
                  badge={<StatusBadge s={m.status.kind === "partial" ? { kind: "inForce", date: m.effectiveOn, dDay: null } : m.status} />}
                  sub={`공포 ${dotDate(m.promulgatedOn)}`}
                />
              </li>
            ))}
          </ul>
          {/* 입법예고·행정예고(2026-12-04): 예고명 원문 ↗ · 예고 기간 · 소관부처·담당 부서 · 상태, 예고 내용은 [자세히 보기] */}
          <NoticeList notices={g.notices} today={today} />
          {/* 국회 법률안(2026-12-04, 30단계): 법률이 있는 묶음만(고시 묶음은 국회 의안이 아님) */}
          {g.members.some((m) => m.role === "법률") && <BillList bills={g.bills} />}
          <div>
            <p className="font-bold text-brand-navy">2026년 개정 이력</p>
            {g.history.length === 0 ? (
              <p className="text-ink">불러온 개정 없음</p>
            ) : (
              <ul className="mt-1 divide-y divide-line">
                {g.history.map((h, i) => (
                  <li key={i} className="py-1.5 tabular-nums">
                    <b className="mr-1.5 text-ink">{h.role}</b>
                    <span className="text-ink">{dotDates(h.text)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** 시행 상태 표시(관련 법령 탭·변경 내역 탭 같이): 30일 안 "곧 시행 · D-N", 그 뒤 "시행 예정 · D-N", 시행 중, 확인 전 */
export function StatusBadge({ s }: { s: LawStatus }) {
  const base = "inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";
  if (s.kind === "soon") return <span className={`${base} bg-brand-navy text-white`}>곧 시행 · D-{s.dDay}</span>;
  if (s.kind === "upcoming") return <span className={`${base} border border-brand-sky text-brand-sky`}>시행 예정 · D-{s.dDay}</span>;
  // 날짜 칸 위에 시행일(법 전체)이 이미 있으므로 "일부 시행 중"만(2026-12-03)
  if (s.kind === "startedPartly") return <span className={`${base} border border-brand-sky text-brand-sky`}>일부 시행 중</span>;
  if (s.kind === "partial")
    return <span className={`${base} border border-brand-sky text-brand-sky`}>시행 중 · 일부 조항 시행 예정</span>;
  if (s.kind === "inForce") return <span className={`${base} bg-canvas text-ink ring-1 ring-line`}>시행 중</span>;
  return <span className={`${base} text-ink`}>확인 전</span>;
}

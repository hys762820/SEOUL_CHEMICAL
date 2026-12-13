"use client";

// 관련 법령 탭의 묶음(law-groups.ts) 오른쪽 상세(2026-12-05 왼쪽 표 + 오른쪽 상세로 바꿈. 예전 LawGroupRow 펼친 곳 그대로):
//   태그 줄(법령 · 최근 판 "시행규칙 · 일부개정" + 시행 상태 + 예고 중) → 묶음 이름 + 개정 원문 ↗ + 감시 까닭 한 줄 → 날짜 상자(최근 공포 / 시행)
//   → 적용 여부(+ 설명) → 관련 품목 전부(+ 확인 필요 안내) → 법률·시행령·시행규칙 판 → 입법예고·행정예고 → 국회 법률안 → 2026년 개정 이력.
// 왼쪽 표 줄(품목 | 묶음 이름 + 최근 판 | 시행일)은 laws-tab.tsx 가 만든다.

import Link from "next/link";
import type { LawGroup, LawStatus } from "../_lib/law-groups";
import { AppliesExtra, AppliesValue } from "./applies-value";
import { DateCell, Meta } from "./list-parts";
import { NoticeList, NoticeOpenLine } from "./notice-parts";
import { BillList } from "./bill-parts";
import { DateBoxes, DetailSection, DetailTags, DetailTitle } from "./master-detail";
import { LIST_ROW_PLAIN } from "./view";
import { versionLines } from "../_lib/law-in-force";
import { dotDate, dotDates } from "./view";

/**
 * compact: 변경 내역 상세의 "이 법령 묶음 보기" 안(2026-12-12). 위쪽 상세와 겹치는 제목·날짜·적용·품목과 "2026년 개정 이력"을 빼고
 * 감시 까닭·예고 중 표시·품목 안내와 판·예고·법률안 목록만. 감시 중인 법령 보기는 전부
 */
export function LawGroupDetail({ g, today, compact = false }: { g: LawGroup; today: string; compact?: boolean }) {
  const srcLabel = g.latest ? `개정 ${g.latest.role} 원문` : `${g.members[0]?.role ?? "법률"} 원문`;
  return (
    <article className="space-y-3 text-body text-ink">
      {compact ? (
        <div>
          <p className="flex flex-wrap items-center gap-2">
            <b>{g.name}</b>
            <NoticeOpenLine notices={g.notices} today={today} />
          </p>
          <p className="mt-0.5 text-sub text-muted">감시 까닭: {g.why}</p>
          {g.related?.note && <p className="mt-0.5">{g.related.note}</p>}
        </div>
      ) : (
        <>
          <div>
            <DetailTags
              kind="법령"
              detail={g.latest ? `${g.latest.role} · ${g.latest.revisionType}` : "아직 확인 전"}
              badges={
                <>
                  <StatusBadge s={g.status} />
                  <NoticeOpenLine notices={g.notices} today={today} />
                </>
              }
            />
            <DetailTitle
              title={g.name}
              links={[{ label: srcLabel, url: g.latest?.url ?? g.url }]}
              note={<p className="mt-1 text-sub text-muted">감시 까닭: {g.why}</p>}
            />
            <DateBoxes
              boxes={[
                ...(g.latest ? [{ label: "최근 공포", value: dotDate(g.latest.date) }] : []),
                { label: "시행", value: dotDate(g.shownEffective) },
              ]}
            />
          </div>
          {/* 따로 적은 설명(appliesNote)은 (i)에 넣지 않고 예전처럼 글로 보인다 */}
          <DetailSection title="적용 여부" titleExtra={<AppliesExtra applies={g.applies} lawName={g.name} />}>
            <AppliesValue applies={g.applies} lawName={g.name} />
            {g.appliesNote && <p className="mt-0.5 text-ink">{g.appliesNote}</p>}
          </DetailSection>
          {/* 관련 품목 전부(잘리지 않게). 이름을 누르면 품목 상세 */}
          <div>
            <p className="font-semibold text-brand-navy">
              관련 품목{g.related && !g.related.all && g.related.items.length > 0 ? ` ${g.related.items.length}` : ""}
            </p>
            {!g.related || (!g.related.all && g.related.items.length === 0) ? (
              // 확인 필요 안내(note)가 있으면 "관련 품목 없음" 대신 안내만(아래 note 줄, 2026-12-04)
              g.related?.note ? null : <p className="text-ink">관련 품목 없음</p>
            ) : g.related.all ? (
              <p className="text-ink">
                모든 품목{g.related.reason && <span className="ml-2 text-body text-ink">{g.related.reason}</span>}
              </p>
            ) : (
              <ul className="mt-1 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                {g.related.items.map((i) => (
                  <li key={i.no} className="min-w-0">
                    <Link
                      href={`/regulation?tab=items&item=${i.no}`}
                      title={`${i.no}. ${i.nameKo} 품목 상세 보기`}
                      className="inline-block rounded bg-brand-sky-pale px-1.5 py-px text-body font-semibold text-brand-navy hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky"
                    >
                      {i.no}. {i.nameKo}
                    </Link>
                    {i.reason && <span className="mt-0.5 block text-body break-words text-ink">{i.reason}</span>}
                  </li>
                ))}
              </ul>
            )}
            {/* 관련 품목을 확인하지 못한 부분 안내(감시 고시, 2026-12-04) */}
            {g.related?.note && <p className="mt-1 text-body text-ink">{g.related.note}</p>}
          </div>
        </>
      )}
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
              {/* 107단계: 최근 공포 판이 아직 시행 전이면 지금 시행 중인 판 한 줄 */}
              {m.inForce && <p className="mt-0.5 text-body whitespace-pre-line text-ink">{dotDates(versionLines(m.inForce))}</p>}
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
      {!compact && (
        <div>
          <p className="font-semibold text-brand-navy">2026년 개정 이력</p>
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
      )}
    </article>
  );
}

/** 시행 상태 표시(관련 법령 탭·변경 내역 탭 같이): 30일 안 "곧 시행 · D-N", 그 뒤 "시행 예정 · D-N", 시행 중, 확인 전 */
export function StatusBadge({ s }: { s: LawStatus }) {
  const base = "inline-block rounded-full px-2 py-0.5 text-body font-semibold whitespace-nowrap";
  if (s.kind === "soon") return <span className={`${base} bg-brand-navy text-white`}>D-{s.dDay}</span>;
  if (s.kind === "upcoming") return <span className={`${base} border border-brand-sky text-brand-sky`}>D-{s.dDay}</span>;
  // 날짜 칸 위에 시행일(법 전체)이 이미 있으므로 "일부 시행 중"만(2026-12-03)
  if (s.kind === "startedPartly") return <span className={`${base} border border-brand-sky text-brand-sky`}>일부 시행 중</span>;
  if (s.kind === "partial")
    return <span className={`${base} border border-brand-sky text-brand-sky`}>시행 중 · 일부 조항 시행 예정</span>;
  if (s.kind === "inForce") return <span className={`${base} bg-canvas text-ink ring-1 ring-line`}>시행 중</span>;
  // 84단계: 적용시한이 지난 한시 고시(매점매석 고시 등)
  if (s.kind === "ended") return <span className={`${base} bg-line-soft text-muted`}>적용 끝남{s.date ? `(${s.date})` : ""}</span>;
  return <span className={`${base} text-ink`}>확인 전</span>;
}

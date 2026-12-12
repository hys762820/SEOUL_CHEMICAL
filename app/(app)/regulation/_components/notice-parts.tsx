"use client";

// 입법예고·행정예고 화면 조각(2026-12-04, 27단계). 관련 법령 탭(접힌 줄 한 줄, 펼친 곳 "입법예고·행정예고" 칸)과
// 변경 내역 탭 구분 "예고" 줄이 같이 쓴다. 우리가 요약하지 않는다: 예고명·기간·원문 링크, 예고 내용은 [자세히 보기]에서 원문 그대로.
// 색: 예고 중은 "시행 예정"과 같은 계열(하늘색 테두리), 종료는 "시행 중"과 같은 옅은 모양, 예고 취소는 회색. 빨간색은 쓰지 않는다.

import { useState, useTransition } from "react";
import type { LawItems } from "../_lib/change-words";
import { loadNoticeContent } from "../_lib/notice-actions";
import { noticeEvent, GAZETTE_DUE_TEXT, noticeState, noticeStateText } from "../_lib/notice-view";
import type { NoticeState, NoticeView } from "../_lib/notice-view";
import { AppliesBadge } from "./applies-badge";
import { APPLIES_MEANING } from "../_lib/applicability";
import { RelatedList } from "./change-item";
import { SourceLink } from "./list-parts";
import { DateBoxes, DetailSection, DetailSource, DetailTags, DetailTitle } from "./master-detail";
import { dotDate } from "./view";
import type { ViewState } from "./view";

const PILL = "inline-block rounded-full px-2 py-0.5 text-body font-semibold whitespace-nowrap";

export function NoticeStateBadge({ s }: { s: NoticeState }) {
  if (s.kind === "open") return <span className={`${PILL} border border-brand-sky text-brand-sky`}>{noticeStateText(s)}</span>;
  if (s.kind === "canceled") return <span className={`${PILL} bg-line-soft text-ink`}>예고 취소</span>;
  if (s.kind === "check") return <span className={`${PILL} border border-line text-ink`}>{noticeStateText(s)}</span>;
  return <span className={`${PILL} bg-canvas text-ink ring-1 ring-line`}>종료</span>;
}

/** 구분 배지 "예고" + 작은 글자 입법·행정(법령·규제 배지와 모양은 같고 색만 다르게: 흰 바탕 남색 테두리) */
export function NoticeKindBadge({ kind, agency = null }: { kind: "입법" | "행정"; agency?: string | null }) {
  return (
    <span className="mr-2.5 inline-flex items-baseline gap-1 whitespace-nowrap">
      <span className="inline-block rounded border border-brand-navy px-1.5 text-tag font-bold text-brand-navy">예고</span>
      <span className="text-sub font-semibold text-brand-navy">{agency ? `행정 · ${agency}` : kind}</span>
    </span>
  );
}

/** [자세히 보기]: 처음 펼칠 때 예고 내용 원문을 서버에서 읽는다. */
export function NoticeContent({ id, hasContent }: { id: number; hasContent: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!hasContent) return <p className="text-body text-ink">예고 내용은 원문 링크에서 볼 수 있습니다.</p>;
  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    const next = !open;
    setOpen(next);
    if (next && text == null && !pending) {
      startTransition(async () => {
        try {
          const r = await loadNoticeContent(id);
          setText(r.ok ? r.text : null);
          setFailed(!r.ok);
        } catch {
          setFailed(true);
        }
      });
    }
  }
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="text-body font-semibold text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        {open ? "예고 내용 접기" : "자세히 보기"}
      </button>
      {open && (
        <div className="relative mt-1 max-h-[420px] overflow-y-auto rounded-card border border-line-soft bg-white px-2.5 py-1.5 text-body leading-relaxed whitespace-pre-wrap text-ink">
          {pending ? "불러오는 중…" : failed ? "예고 내용을 불러오지 못했습니다. 원문 링크에서 보세요." : text}
        </div>
      )}
    </div>
  );
}

/** 한 예고의 정보 줄: 예고 기간 · 소관부처 · 담당 부서 · 공고일 (+ 사이트에서 수정됨) */
function NoticeMeta({ n }: { n: NoticeView }) {
  const parts = [
    // 83단계: 관보로만 받은 예고는 기간을 몰라 "원문 확인"
    n.status === "취소" ? "예고 취소" : !n.endsOn ? `예고 기간 ${GAZETTE_DUE_TEXT}` : `예고 기간 ${dotDate(n.startsOn)} ~ ${dotDate(n.endsOn)}`,
    [n.ministry, n.department].filter(Boolean).join(" "),
    `공고 ${dotDate(n.noticedOn)}`,
    n.status === "수정" ? "예고 내용 수정됨" : "",
  ].filter(Boolean);
  return <p className="mt-0.5 text-body text-ink tabular-nums">{parts.join(" · ")}</p>;
}

/** 관련 법령 탭 펼친 곳 "입법예고·행정예고" 칸 */
export function NoticeList({ notices, today }: { notices: NoticeView[]; today: string }) {
  return (
    <div>
      <p className="font-bold text-brand-navy">입법예고·행정예고</p>
      {notices.length === 0 ? (
        <p className="text-ink">올해 예고 없음</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {notices.map((n) => (
            <li key={n.id} className="py-2">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 text-ink">
                  <b className="mr-1.5">{n.role}</b>
                  <span className="font-semibold">{n.title}</span>
                  <SourceLink href={n.url} label={n.fromGazette ? "관보 원문" : "예고 원문"} />
                </p>
                <NoticeStateBadge s={noticeState(n, today)} />
              </div>
              <NoticeMeta n={n} />
              <div className="mt-1">
                <NoticeContent id={n.id} hasContent={n.hasContent} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 관련 법령 탭 접힌 줄의 한 줄: 진행 중 예고가 있으면 "예고 중 · 의견 마감 D-N"(마감이 가장 가까운 것) */
export function NoticeOpenLine({ notices, today }: { notices: NoticeView[]; today: string }) {
  const open = notices
    .map((n) => ({ n, s: noticeState(n, today) }))
    .filter((x): x is { n: NoticeView; s: { kind: "open"; dDay: number } } => x.s.kind === "open")
    .sort((a, b) => a.s.dDay - b.s.dDay);
  if (open.length === 0) return null;
  const first = open[0];
  return (
    <span
      className={`${PILL} border border-brand-sky text-brand-sky`}
      title={`${first.n.role} ${first.n.title} · 의견 마감 ${dotDate(first.n.endsOn)}${open.length > 1 ? ` 외 ${open.length - 1}건` : ""}`}
    >
      예고 중 · 의견 마감 D-{first.s.dDay}
      {open.length > 1 ? ` 외 ${open.length - 1}` : ""}
    </span>
  );
}

/**
 * 변경 내역 구분 "예고" 고른 줄의 오른쪽 상세(2026-12-05, 예전 NoticeItem 펼친 곳 그대로 + 제목·날짜·관련 품목을 위로):
 * 태그 줄(예고 입법·행정 + 상태) → 예고명 + 예고 원문 ↗ → 날짜 상자(공고 / 의견 마감) → 적용 여부 → 관련 품목 → 법령 → 예고 기간·부처 → 예고 내용 → 출처.
 */
export function NoticeDetailBody({ n, related, today, view }: { n: NoticeView; related: LawItems | null; today: string; view: ViewState }) {
  return (
    <article className="text-body text-ink">
      <DetailTags kind="예고" detail={n.agency ? `행정예고 · ${n.agency}` : `${n.kind}예고`} badges={
          <>
            <NoticeStateBadge s={noticeState(n, today)} />
            {n.status !== "취소" && (noticeEvent(n.title) || n.status) && <span className="text-tag font-semibold text-brand-navy">{noticeEvent(n.title) || n.status}</span>}
            {/* 70단계: 저장된 예고 내용에 우리 품목이 나오는지 */}
            {n.mentionNote && (
              <span className={`rounded px-1.5 py-px text-tag font-semibold whitespace-nowrap ${n.mentionNote === "품목 언급 없음" ? "border border-line text-muted" : "border border-brand-navy text-brand-navy"}`}>
                {n.mentionNote}
              </span>
            )}
          </>
        } />
      <DetailTitle title={n.title} links={[{ label: n.fromGazette ? "관보 원문" : "예고 원문", url: n.url }]} />
      <DateBoxes
        boxes={[
          { label: n.fromGazette ? "관보 발행" : "공고", value: dotDate(n.noticedOn) },
          { label: "의견 마감", value: n.status === "취소" ? "예고 취소" : !n.endsOn ? GAZETTE_DUE_TEXT : dotDate(n.endsOn) },
        ]}
      />
      {n.followUp && (
        <DetailSection title="후속 공포·발령 후보">
          <a className="underline text-brand-navy" href={n.followUp.url} target="_blank" rel="noopener noreferrer">
            {dotDate(n.followUp.date)} 제{n.followUp.no}호{n.followUp.effective && ` · 시행 ${dotDate(n.followUp.effective)}`} 원문 ↗
          </a>
          <p>마감 후 같은 이름으로 처음 공포·발령된 문서입니다. 이 예고가 확정됐는지는 두 원문을 대조하세요.</p>
        </DetailSection>
      )}
      <DetailSection title="적용 여부">
        <p>
          <AppliesBadge applies={n.applies} /> <span className="text-ink">{APPLIES_MEANING[n.applies]}</span>
        </p>
      </DetailSection>
      <DetailSection title="관련 품목">
        <RelatedList related={related} view={view} />
      </DetailSection>
      <DetailSection title="법령">
        <p>{n.lawName}</p>
        <NoticeMeta n={n} />
      </DetailSection>
      <DetailSection title="예고 내용">
        <NoticeContent id={n.id} hasContent={n.hasContent} />
      </DetailSection>
      <DetailSource>
        출처 {n.agency ? `${n.agency} 누리집 행정예고 게시판` : n.fromGazette ? "전자관보(행정안전부). 의견 마감일은 관보 원문에서 확인하세요" : "법제처 국민참여입법센터"}
      </DetailSource>
    </article>
  );
}

"use client";

// 입법예고·행정예고 화면 조각(2026-12-04, 27단계). 관련 법령 탭(접힌 줄 한 줄, 펼친 곳 "입법예고·행정예고" 칸)과
// 변경 내역 탭 구분 "예고" 줄이 같이 쓴다. 우리가 요약하지 않는다: 예고명·기간·원문 링크, 예고 내용은 [자세히 보기]에서 원문 그대로.
// 색: 예고 중은 "시행 예정"과 같은 계열(하늘색 테두리), 종료는 "시행 중"과 같은 옅은 모양, 예고 취소는 회색. 빨간색은 쓰지 않는다.

import { useState, useTransition } from "react";
import type { LawItems } from "../_lib/change-words";
import { loadNoticeContent } from "../_lib/notice-actions";
import { noticeState, noticeStateText } from "../_lib/notice-view";
import type { NoticeState, NoticeView } from "../_lib/notice-view";
import { AppliesBadge } from "./applies-badge";
import { DateCell, ItemCell, ItemLead, SourceLink } from "./list-parts";
import { LIST_CELL, LIST_ROW_CHANGES, dotDate } from "./view";
import type { ViewState } from "./view";

const PILL = "inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";

export function NoticeStateBadge({ s }: { s: NoticeState }) {
  if (s.kind === "open") return <span className={`${PILL} border border-brand-sky text-brand-sky`}>{noticeStateText(s)}</span>;
  if (s.kind === "canceled") return <span className={`${PILL} bg-line-soft text-ink`}>예고 취소</span>;
  return <span className={`${PILL} bg-canvas text-ink ring-1 ring-line`}>종료</span>;
}

/** 구분 배지 "예고" + 작은 글자 입법·행정(법령·규제 배지와 모양은 같고 색만 다르게: 흰 바탕 남색 테두리) */
export function NoticeKindBadge({ kind, agency = null }: { kind: "입법" | "행정"; agency?: string | null }) {
  return (
    <span className="mr-2.5 inline-flex items-baseline gap-1 whitespace-nowrap">
      <span className="inline-block rounded border border-brand-navy px-1.5 text-[11px] font-bold text-brand-navy">예고</span>
      <span className="text-[11.5px] font-semibold text-brand-navy">{agency ? `행정 · ${agency}` : kind}</span>
    </span>
  );
}

/** [자세히 보기]: 처음 펼칠 때 예고 내용 원문을 서버에서 읽는다. */
export function NoticeContent({ id, hasContent }: { id: number; hasContent: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!hasContent) return <p className="text-[12.5px] text-ink">예고 내용은 원문 링크에서 볼 수 있습니다.</p>;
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
        className="text-[12.5px] font-semibold text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        {open ? "예고 내용 접기" : "자세히 보기"}
      </button>
      {open && (
        <div className="mt-1 max-h-[420px] overflow-y-auto rounded-md border border-line-soft bg-white px-2.5 py-1.5 text-[12.5px] leading-relaxed whitespace-pre-wrap text-ink">
          {pending ? "불러오는 중…" : failed ? "예고 내용을 불러오지 못했습니다. 원문 링크에서 보세요." : text}
        </div>
      )}
    </div>
  );
}

/** 한 예고의 정보 줄: 예고 기간 · 소관부처 · 담당 부서 · 공고일 (+ 사이트에서 수정됨) */
function NoticeMeta({ n }: { n: NoticeView }) {
  const parts = [
    `예고 기간 ${dotDate(n.startsOn)} ~ ${dotDate(n.endsOn)}`,
    [n.ministry, n.department].filter(Boolean).join(" "),
    `공고 ${dotDate(n.noticedOn)}`,
    n.status === "수정" ? "예고 내용 수정됨" : "",
  ].filter(Boolean);
  return <p className="mt-0.5 text-[12.5px] text-ink tabular-nums">{parts.join(" · ")}</p>;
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
                  <SourceLink href={n.url} label="예고 원문" />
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

/** 변경 내역 탭 구분 "예고" 한 줄: › | 품목(그 법령 관련 품목) | 예고명 + 원문 ↗ | 구분 "예고 입법·행정" | 해당 여부 | 의견 마감 · 상태 · 공고 */
export function NoticeItem({ n, related, today, view }: { n: NoticeView; related: LawItems | null; today: string; view: ViewState }) {
  const [open, setOpen] = useState(false);
  const leadItems = related && !related.all ? related.items : [];
  const leadAll = Boolean(related?.all);
  return (
    <li className="py-4">
      <div onClick={() => setOpen((v) => !v)} className={`cursor-pointer ${LIST_ROW_CHANGES}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${n.title} 자세히 보기`}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
          className="mt-px inline-block w-3 text-[14.5px] leading-snug font-bold text-ink transition-transform focus-visible:outline-2 focus-visible:outline-brand-sky"
          style={{ transform: open ? "rotate(90deg)" : "none" }}
        >
          ›
        </button>
        <ItemCell>{leadAll || leadItems.length > 0 ? <ItemLead items={leadItems} all={leadAll} view={view} /> : "-"}</ItemCell>
        <div className={`${LIST_CELL} flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:contents`}>
          <p className="min-w-0 text-[14.5px] leading-snug text-ink">
            <b title={n.title}>{n.title}</b>
            <SourceLink href={n.url} label="예고 원문" />
          </p>
          <span>
            <NoticeKindBadge kind={n.kind} agency={n.agency} />
          </span>
        </div>
        <div className={LIST_CELL}>
          <AppliesBadge applies={n.applies} />
        </div>
        <div className={LIST_CELL}>
          <DateCell main={`의견 마감 ${dotDate(n.endsOn)}`} sub={`공고 ${dotDate(n.noticedOn)}`} />
        </div>
      </div>
      {open && (
        <div className="mt-2 ml-[26px] space-y-1.5 bg-canvas px-3 py-2.5 text-[12.5px] text-ink">
          <NoticeStateBadge s={noticeState(n, today)} />
          <p>
            <span className="mr-1.5 font-semibold">법령</span>
            {n.lawName}
          </p>
          <NoticeMeta n={n} />
          <NoticeContent id={n.id} hasContent={n.hasContent} />
          <p>
            <span className="mr-1.5 font-semibold">출처</span>
            {n.agency ? `${n.agency} 누리집 행정예고 게시판` : "법제처 국민참여입법센터"}
          </p>
        </div>
      )}
    </li>
  );
}

"use client";

// 변경 내역 조각(2026-12-05 왼쪽 목록 + 오른쪽 상세로 바꿈).
// - RelatedTags: 관련 품목 태그(변경 내역·관련 법령·해외 규제 상세가 같이 쓴다).
// - ChangeDetailBody: 고른 줄의 오른쪽 상세(예전 줄을 펼쳤을 때 보이던 내용 그대로, 순서만 위에서 아래로
//   태그 줄 → 제목 + 원문 링크 → 날짜 상자 → 변경 전·후 → 적용 여부 → 관련 품목 → 공식 개정 이유·고시·안내 → 출처).
//   원문 글(detail)은 page.tsx(서버)가 고른 줄만 읽어 넘긴다(changes-tab.tsx LoadedChangeDetail). 읽는 동안 pending, 못 읽으면 failed.
//   "감지"·"처음 확인" 시각은 상세에 쓰지 않는다(목록 거르기 기준으로만 쓴다).
// - 화면에 보이는 8자리 날짜(20200406)는 2020-04-06으로 보여 준다(view.ts prettyDates, DB 값은 그대로).
// 우리가 요약하지 않는다: 저장된 전·후 값과 공식 자료의 글을 그대로 보여주고 원문 링크를 준다.

import Link from "next/link";
import { useState } from "react";
import { APPLIES_MEANING } from "../_lib/applicability";
import { hazmatKind } from "../_lib/hazmat-view";
import { designationBasisText, isDesignationBasisField, isDesignationField } from "../_lib/designation-view";
/** "용도에 따라" 줄의 해당 품목(태그로 보여 주고 누르면 품목 상세). use 는 예전 질문 줄에 쓰던 값(지금 화면에는 안 씀) */
type UseItem = { no: number; nameKo: string; use: string };
import { StatusBadge } from "./law-group-row";
import type { LawItems } from "../_lib/change-words";
import type { ChangeDetail } from "../_lib/detail-actions";
import { diffLines, isLong } from "../_lib/line-diff";
import { billProgressParts } from "../_lib/bill-view";
import { versionPairLabels } from "../_lib/law-in-force";
import type { ChangeRow } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { changeInfo } from "./change-info";
import { DateBoxes, DetailSection, DetailSource, DetailTags, DetailTitle } from "./master-detail";
import { dotDate, dotDates, prettyDates, viewHref } from "./view";
import type { ViewState } from "./view";

const RELATED_MAX = 3; // 관련 품목 태그는 3개까지, 넘으면 "+N"

/**
 * 관련 품목 태그: 작은 글자 "관련 품목"(labelClass로 숨길 수 있음, 표 머리줄이 있는 곳은 휴대폰 폭에서만) + 품목마다 태그
 * (옅은 하늘색 바탕 + 진한 남색 글씨, 덜 둥근 네모, ✕ 없음). 태그(품목 이름)를 누르면 어디서든 그 품목 상세(?tab=items&item=번호, 2026-12-03 팀원 피드백).
 * 변경 내역을 품목으로 거르는 것은 변경 내역 위쪽 품목 선택으로 한다.
 * "+N"을 누르면 숨은 품목 태그가 그 자리에서 모두 펼쳐지고, 끝의 "접기"를 누르면 다시 3개로 접힌다. 줄 펼치기(자세히 보기)와는 따로 동작한다
 * (누를 때 줄의 펼치기·접기로 이어지지 않는다). 변경 내역·관련 법령·해외 규제 탭이 같이 쓴다.
 * "모든 품목"도 태그 하나(누를 품목이 없어 링크 아님). 한 줄에 들어가면 한 줄, 넘치면 줄바꿈.
 */
export function RelatedTags({
  related,
  view,
  labelClass = "",
  extra,
}: {
  related: Pick<LawItems, "all" | "items"> | { all: boolean; items: { no: number; nameKo: string }[] } | null | undefined;
  view: ViewState;
  labelClass?: string;
  extra?: React.ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const tag = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-[12px] leading-snug font-semibold text-brand-navy";
  const stop = (e: React.MouseEvent) => e.stopPropagation(); // 줄 펼치기와 따로
  let body: React.ReactNode;
  if (!related || (!related.all && related.items.length === 0)) body = <span className="text-[11.5px] text-ink">없음</span>;
  else if (related.all) body = <span className={tag}>모든 품목</span>;
  else {
    const rest = related.items.length - RELATED_MAX;
    const toggle = (e: React.MouseEvent) => {
      stop(e);
      setShowAll((v) => !v);
    };
    body = (
      <>
        {related.items.slice(0, showAll ? undefined : RELATED_MAX).map((i) => (
          <Link
            key={i.no}
            href={viewHref(view, { tab: "items", item: i.no })}
            onClick={stop}
            title={`${i.no}. ${i.nameKo} 품목 상세 보기`}
            className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky ${
              view.itemList.includes(i.no) ? "ring-1 ring-brand-navy" : ""
            }`}
          >
            {i.no}. {i.nameKo}
          </Link>
        ))}
        {rest > 0 && (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={showAll}
            aria-label={showAll ? "관련 품목 접기" : `관련 품목 ${rest}개 더 보기`}
            className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
          >
            {showAll ? "접기" : `+${rest}`}
          </button>
        )}
      </>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className={`mr-0.5 text-[11px] text-ink ${labelClass}`}>관련 품목</span>
      {body}
      {extra}
    </span>
  );
}

/** 상세의 관련 품목 목록: 품목 태그(누르면 품목 상세) + 까닭 한 줄. 모든 품목이면 "모든 품목 · 까닭" */
export function RelatedList({ related, view }: { related: LawItems | null | undefined; view: ViewState }) {
  const tag = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-[12.5px] leading-snug font-semibold text-brand-navy";
  if (!related || (!related.all && related.items.length === 0)) return <p className="text-ink">관련 품목 없음</p>;
  if (related.all)
    return (
      <p>
        <span className={tag}>모든 품목</span>
        {related.reason && <span className="ml-2 text-ink">{related.reason}</span>}
      </p>
    );
  return (
    <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
      {related.items.map((i) => (
        <li key={i.no} className="min-w-0">
          <Link
            href={viewHref(view, { tab: "items", item: i.no })}
            title={`${i.no}. ${i.nameKo} 품목 상세 보기`}
            className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
          >
            {i.no}. {i.nameKo}
          </Link>
          {i.reason && <span className="mt-0.5 block text-[12px] break-words text-ink">{i.reason}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 고른 변경 내역 한 줄의 오른쪽 상세 */
export function ChangeDetailBody({
  c,
  alertsOff,
  today,
  related,
  view,
  uses = [],
  sourceLink = null,
  detail,
  pending = false,
}: {
  c: ChangeRow;
  alertsOff: boolean; // 알림 꺼진 품목(규제 줄)
  today: string;
  related?: LawItems | null; // 법령 줄: 관련 품목(law-items.ts). 규제 줄은 undefined
  view: ViewState;
  uses?: UseItem[]; // "용도에 따라" 줄의 질문에 쓸 품목과 등록된 용도
  sourceLink?: { label: string; url: string } | null; // 원문 링크(도착지 이름, 예: "시행령 원문")
  detail: ChangeDetail | null; // 서버가 읽은 원문 글(못 읽으면 null)
  pending?: boolean; // 원문 글을 읽는 중
}) {
  const info = changeInfo(c, today);
  // 107단계: 국내 법령 판 줄(매일 비교 "개정"·올해 이력 "[과거 이력] 개정")만 칸 이름을 바꾼다
  const lawPair = c.source === "law" && (c.field === "개정" || c.field === "[과거 이력] 개정") ? versionPairLabels(c.beforeValue, c.afterValue) : null;
  const failed = !pending && (detail == null || !detail.ok);
  // 원문 링크: 줄의 원문 링크 + 상세의 링크(같은 주소는 한 번)
  const links = [...(sourceLink ? [sourceLink] : []), ...(detail?.ok ? detail.links : [])].filter(
    (l, i, all) => all.findIndex((x) => x.url === l.url) === i,
  );
  // 규제 줄의 관련 품목 = 그 품목 하나
  // 유해화학물질 지정 고시 줄(50단계 3)은 법령 줄이지만 품목 하나에 걸린다
  const desig = isDesignationField(c.field);
  const itemRelated: LawItems | null =
    (!info.isLaw || desig) && c.itemNo != null ? { all: false, reason: "", items: [{ no: c.itemNo, nameKo: c.nameKo ?? "", reason: "" }] } : null;
  const boxes = info.isBill
    ? [{ label: "의결", value: dotDate(c.revisedOn) }]
    : info.isGazette
      ? [{ label: "발행", value: dotDate(c.revisedOn) }]
      : info.isLaw
        ? [
            { label: info.versionWord, value: dotDate(info.promulgatedOn) },
            { label: "시행", value: dotDate(c.effectiveOn), badge: info.showStatus && info.status ? <StatusBadge s={info.status} /> : undefined },
          ]
        : [{ label: "적용", value: dotDate(c.revisedOn) }];

  return (
    <article className="text-[13.5px] text-ink">
      <DetailTags
        kind={info.kind}
        detail={`${info.role} · ${dotDates(info.what)}`}
        badges={
          !info.isLaw && hazmatKind(c.field, c.beforeValue, c.afterValue) ? (
            // 위험물 지정·해제(49단계): 남색 바탕(지정) / 테두리(해제·종류 변경·등급 변경, 53단계), 빨강 없음
            <span
              className={`rounded px-1.5 py-px text-[11px] font-semibold whitespace-nowrap ${
                hazmatKind(c.field, c.beforeValue, c.afterValue) === "지정" ? "bg-brand-navy text-white" : "border border-brand-navy text-brand-navy"
              }`}
            >
              {hazmatKind(c.field, c.beforeValue, c.afterValue) === "등급 변경" ? "해상 위험물 등급 변경" : `위험물 ${hazmatKind(c.field, c.beforeValue, c.afterValue)}`}
            </span>
          ) : info.isLaw && c.lawNote && /^별표/.test(c.lawNote) ? (
            // 80단계 사료검사기준·82단계 전략물자 별표를 못 연 개정 줄의 원문 확인 안내(긴 글이라 줄바꿈되는 안내 글로)
            <span className="text-[12px] text-ink">{c.lawNote}</span>
          ) : info.isLaw && c.lawNote ? (
            // 70단계: 개정 이유에 우리 품목이 나오면 "품목 직접 관련: ○○", 아니면 "법령 전체 개정"
            <span className={`rounded px-1.5 py-px text-[11px] font-semibold whitespace-nowrap ${c.lawNote === "법령 전체 개정" ? "border border-line text-muted" : "border border-brand-navy text-brand-navy"}`}>
              {c.lawNote}
            </span>
          ) : !info.isLaw && alertsOff ? (
            <span className="rounded-full bg-line-soft px-1.5 py-px text-[11px] font-semibold text-ink" title="이 품목은 알림이 꺼져 있어 메일과 위쪽 카드 숫자에서 빠집니다">
              알림 꺼짐
            </span>
          ) : null
        }
      />
      <DetailTitle title={info.name} links={links} />
      <DateBoxes boxes={boxes} />

      {isDesignationBasisField(c.field) ? (
        // 73단계: 유해화학물질 기준(농도) 변경 — 앞 기준 / 새 기준 / 판(번호·발령일·시행일). 시행 전이면 위 날짜 칸에 "시행 예정"
        <DetailSection title="기준 변경">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">앞 기준</dt>
            <dd>{designationBasisText(c.beforeValue)}</dd>
            <dt className="text-muted">새 기준</dt>
            <dd className="font-semibold">{designationBasisText(c.afterValue)}</dd>
            <dt className="text-muted">판</dt>
            <dd>{prettyDates((c.afterValue ?? "").match(/· (제[\d-]+호, .*)$/)?.[1] ?? "-")}</dd>
          </dl>
        </DetailSection>
      ) : info.isBill ? (
        // 95단계: 국회 본회의 가결 줄은 "변경 전 → 변경 후" 대신 법률안 진행(의안명·제안자·진행·공포) + 안내 한 줄
        <DetailSection title="법률안 진행">
          <BillProgress c={c} bill={pending ? undefined : detail?.ok ? (detail.bill ?? null) : null} view={view} />
        </DetailSection>
      ) : lawPair ? (
        // 107단계: 국내 법령 판 줄은 "바로 앞 공포 판 → 이번 공포 판"(같은 날 공포면 한 줄 안내) + "지금 시행 중" 한 줄(상세를 읽은 뒤, 못 고르면 숨김)
        <DetailSection title={`${lawPair.before} → ${lawPair.after}`}>
          <BeforeAfter c={c} labels={lawPair} />
          {lawPair.note && <p className="mt-1.5 text-[12.5px] text-ink">{lawPair.note}</p>}
          {detail?.ok && detail.inForce && <p className="mt-1.5 text-ink">{prettyDates(detail.inForce)}</p>}
        </DetailSection>
      ) : (
        <DetailSection title="변경 전 → 변경 후">
          <BeforeAfter c={c} />
        </DetailSection>
      )}
      {/* 95단계: 법률 "개정" 줄 ↔ 같은 법률·같은 공포일의 국회 법률안(가결 줄) */}
      {detail?.ok && (detail.lawBills?.length ?? 0) > 0 && (
        <DetailSection title="이 개정의 국회 법률안">
          <ul className="space-y-0.5">
            {detail.lawBills!.map((b) => (
              <li key={b.url}>
                {b.changeId != null ? (
                  <Link href={changeSelHref(view, b.changeId)} className="text-brand-sky underline underline-offset-2">
                    {b.billName}
                  </Link>
                ) : (
                  <a href={b.url} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
                    {b.billName} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      <DetailSection title="적용 여부">
        <p>
          <AppliesBadge applies={c.applies} />{" "}
          {c.applies === "용도에 따라" && uses.length > 0 ? null : <span className="text-ink">{APPLIES_MEANING[c.applies]}</span>}
        </p>
        {/* 용도에 따라(71단계 보완): 품목마다 질문·등록된 용도 줄 대신 한 줄 + 해당 품목 태그(누르면 품목 상세) */}
        {c.applies === "용도에 따라" && uses.length > 0 && (
          <div className="mt-1 text-[13px] text-ink">
            <p>이 법령은 용도에 따라 적용돼요(식품·의약품 원료 등)</p>
            <p className="mt-1 flex flex-wrap gap-1">
              {uses.map((u) => (
                <Link
                  key={u.no}
                  href={viewHref(view, { tab: "items", item: u.no, itemsView: "list", page: 1, q: "" })}
                  className="rounded bg-brand-sky-pale px-1.5 py-px text-[12.5px] font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
                  title={`${u.nameKo} 품목 상세 보기`}
                >
                  {u.no}. {u.nameKo}
                </Link>
              ))}
            </p>
          </div>
        )}
        {detail?.appliesNote && <p className="mt-0.5 text-ink">{detail.appliesNote}</p>}
      </DetailSection>

      <DetailSection title="관련 품목">
        <RelatedList related={info.isLaw && !desig ? related : itemRelated} view={view} />
      </DetailSection>

      {pending && <p className="mb-4 text-ink">원문을 불러오는 중…</p>}
      {failed && <p className="mb-4 text-ink">원문을 불러오지 못했습니다.</p>}
      {detail?.ok && (
        <>
          {detail.reason && (
            <DetailSection title={detail.reason.title}>
              <div className="rounded-md border border-line-soft bg-white px-3 py-2 whitespace-pre-wrap text-ink">{detail.reason.lines.join("\n")}</div>
            </DetailSection>
          )}
          {detail.reasonFailed && <p className="mb-4 text-ink">원문을 불러오지 못했습니다. 위 원문 링크에서 보세요.</p>}
          {detail.notice && (
            <DetailSection title="고시">
              <p>{detail.notice}</p>
            </DetailSection>
          )}
          {/* 법령 줄 안내(2026-12-05 40단계: 관세ㆍ통계통합품목분류표가 바뀌면 HS부호 목록 갱신 안내) */}
          {detail.hint && (
            <DetailSection title="안내">
              <p>{detail.hint}</p>
            </DetailSection>
          )}
          <DetailSource>출처 {detail.sourceName}</DetailSource>
        </>
      )}
    </article>
  );
}

/** 변경 내역의 다른 줄 하나를 바로 연다(거르기를 풀고 그 줄이 있는 쪽으로, screen-data.ts pageForSel) */
function changeSelHref(view: ViewState, id: number): string {
  return viewHref(view, { tab: "changes", sel: String(id), kind: null, period: "all", from: null, to: null, q: "", itemList: [], item: null, page: 1 });
}

/**
 * 국회 본회의 가결 줄의 "법률안 진행"(95단계). 저장값 after = "의안명 | 제안자 | 단계 날짜", before = 직전 단계(모르면 null).
 * 공포: regulation_law_bills 공포일(상세를 읽는 중이면 "확인 중"), 공포 판과 같으면 "공포됨: 날짜 (변경 내역의 공포 줄 보기)".
 */
function BillProgress({ c, bill, view }: { c: ChangeRow; bill: ChangeDetail["bill"] | undefined; view: ViewState }) {
  const { billName, proposer, progress } = billProgressParts(c.afterValue, c.beforeValue);
  const row = (label: string, value: React.ReactNode) => (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </>
  );
  const promulgated =
    bill === undefined ? (
      "확인 중…"
    ) : bill?.promulgatedOn ? (
      bill.matched ? (
        <>
          공포됨: {dotDate(bill.promulgatedOn)}
          {bill.changeId != null && (
            <>
              {" "}
              (
              <Link href={changeSelHref(view, bill.changeId)} className="text-brand-sky underline underline-offset-2">
                변경 내역의 공포 줄 보기
              </Link>
              )
            </>
          )}
        </>
      ) : (
        dotDate(bill.promulgatedOn)
      )
    ) : (
      "아직"
    );
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {row("의안명", billName || "-")}
        {row("제안자", proposer || "-")}
        {row("진행", prettyDates(progress || "-"))}
        {row("공포", promulgated)}
      </dl>
      <p className="mt-2 text-[12.5px] text-muted">법 내용은 공포되면 아래 &lsquo;이 법률의 최근 공포 판&rsquo;에 새 판으로 나오고, 변경 내역에도 따로 한 줄 생겨요.</p>
    </>
  );
}

/**
 * 변경 전 → 변경 후(2026-12-04 "바뀌기 전 → 바뀐 뒤"에서 바꿈). 저장된 값 그대로(우리가 요약하지 않음).
 * 긴 값(120자 넘음): 값 변경은 빠진 줄/추가 줄만 + [전체 보기], 추가·삭제는 [전체 보기]로 원문 전체(line-diff.ts, 메일과 같은 함수).
 */
function BeforeAfter({ c, labels }: { c: ChangeRow; labels?: { before: string; after: string } }) {
  const long = isLong(c.beforeValue, c.afterValue);
  const box = (label: string, value: string | null, white: boolean) =>
    value == null ? null : (
      <div className={`rounded-md border border-line-soft px-2.5 py-1.5 ${white ? "bg-white" : "bg-canvas"}`}>
        <p className="mb-0.5 text-[11px] font-semibold text-ink">{label}</p>
        <p className="whitespace-pre-wrap text-ink">{prettyDates(value)}</p>
      </div>
    );
  const both = (
    <div className="grid gap-2 md:grid-cols-2">
      {box(labels?.before ?? "변경 전", c.beforeValue, false)}
      {box(labels?.after ?? "변경 후", c.afterValue, true)}
    </div>
  );
  if (!long) return both;
  if (c.changeType !== "값 변경") {
    return (
      <details>
        <summary className="cursor-pointer text-brand-sky hover:underline">전체 보기</summary>
        <div className="mt-1">{both}</div>
      </details>
    );
  }
  const d = diffLines(c.beforeValue ?? "", c.afterValue ?? "");
  return (
    <>
      <p className="font-semibold text-ink">
        변경 부분: 빠짐 {d.removed.length}줄 / 추가 {d.added.length}줄
      </p>
      <ul className="mt-1 space-y-0.5">
        {d.removed.map((l, i) => (
          <li key={`r${i}`} className="text-ink line-through">
            <span className="mr-1 rounded bg-line-soft px-1 text-[10.5px] font-semibold text-ink no-underline">빠짐</span>
            {prettyDates(l)}
          </li>
        ))}
        {d.added.map((l, i) => (
          <li key={`a${i}`} className="font-semibold text-ink">
            <span className="mr-1 rounded bg-brand-sky-pale px-1 text-[10.5px] font-semibold text-brand-navy">추가</span>
            {prettyDates(l)}
          </li>
        ))}
      </ul>
      <details className="mt-1">
        <summary className="cursor-pointer text-brand-sky hover:underline">전체 보기</summary>
        <div className="mt-1">{both}</div>
      </details>
    </>
  );
}

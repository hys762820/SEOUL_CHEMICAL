"use client";

// 변경 내역 조각(2026-12-05 왼쪽 목록 + 오른쪽 상세로 바꿈).
// - RelatedTags: 관련 품목 태그(변경 내역·관련 법령·해외 규제 상세가 같이 쓴다).
// - ChangeDetailBody: 고른 줄의 오른쪽 상세(예전 줄을 펼쳤을 때 보이던 내용 그대로, 순서만 위에서 아래로
//   2026-12-12부터는 요약 칸 → 관련 품목 → 원문 링크까지만 펼치고 제개정 이유·판 비교·법령 묶음은 접는다, 아래 ChangeDetailBody 설명).
//   원문 글(detail)은 page.tsx(서버)가 고른 줄만 읽어 넘긴다(changes-tab.tsx LoadedChangeDetail). 읽는 동안 pending, 못 읽으면 failed.
//   "감지"·"처음 확인" 시각은 상세에 쓰지 않는다(목록 거르기 기준으로만 쓴다).
// - 화면에 보이는 8자리 날짜(20200406)는 2020-04-06으로 보여 준다(view.ts prettyDates, DB 값은 그대로).
// 우리가 요약하지 않는다: 저장된 전·후 값과 공식 자료의 글을 그대로 보여주고 원문 링크를 준다.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { REMOVED_LABEL, splitRemoved } from "../_lib/removed-item";
import { hazmatKind } from "../_lib/hazmat-view";
import { designationBasisText, isDesignationBasisField, isDesignationField } from "../_lib/designation-view";
import { StatusBadge } from "./law-group-row";
import { parseLawVersionText, type LawItems } from "../_lib/change-words";
import type { ChangeDetail } from "../_lib/detail-actions";
import { diffLines, isLong } from "../_lib/line-diff";
import { billProgressParts } from "../_lib/bill-view";
import { versionLines, versionPairLabels } from "../_lib/law-in-force";
import type { ChangeRow } from "../_lib/screen-data";
import { AppliesExtra, AppliesValue, BadgeExtra, ShortValue } from "./applies-value";
import { changeInfo } from "./change-info";
import { effectiveLabel, hasTransition, judgeDesignationChange, phaseOf } from "../_lib/reg-status";
import { Fold } from "./fold";
import { InfoTip } from "./info-tip";
import { DetailLinks, DetailSection, DetailSource, DetailTags, DetailTitle, SummaryBoxes } from "./master-detail";
import { dotDate, dotDates, prettyDates, viewHref } from "./view";
import type { ViewState } from "./view";

const RELATED_MAX = 3; // 관련 품목 태그는 3개까지(상세는 max 로 더), 넘으면 "+N"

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
  max = RELATED_MAX,
}: {
  max?: number;
  related: Pick<LawItems, "all" | "items"> | { all: boolean; items: { no: number; nameKo: string }[] } | null | undefined;
  view: ViewState;
  labelClass?: string;
  extra?: React.ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const tag = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-body leading-snug font-semibold text-brand-navy";
  const stop = (e: React.MouseEvent) => e.stopPropagation(); // 줄 펼치기와 따로
  let body: React.ReactNode;
  if (!related || (!related.all && related.items.length === 0)) body = <span className="text-sub text-ink">없음</span>;
  else if (related.all) body = <span className={tag}>모든 품목</span>;
  else {
    const rest = related.items.length - max;
    const toggle = (e: React.MouseEvent) => {
      stop(e);
      setShowAll((v) => !v);
    };
    body = (
      <>
        {related.items.slice(0, showAll ? undefined : max).map((i) => splitRemoved(i.nameKo).removed ? <RemovedItem key={i.no} text={i.nameKo} /> : (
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
      <span className={`mr-0.5 text-tag text-ink ${labelClass}`}>관련 품목</span>
      {body}
      {extra}
    </span>
  );
}

/** 뺀 품목: 품목 상세가 없어 링크가 아니라 글자로. 이름 옆 작은 회색 "(뺀 품목)" */
function RemovedItem({ text }: { text: string }) {
  return (
    <span className="text-body text-ink">
      {splitRemoved(text).name} <span className="text-sub text-muted">{REMOVED_LABEL}</span>
    </span>
  );
}

/** 상세의 관련 품목 목록: 품목 태그(누르면 품목 상세) + 까닭 한 줄. 모든 품목이면 "모든 품목 · 까닭" */
export function RelatedList({ related, view }: { related: LawItems | null | undefined; view: ViewState }) {
  const tag = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-body leading-snug font-semibold text-brand-navy";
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
          {splitRemoved(i.nameKo).removed ? (
            <RemovedItem text={i.nameKo} />
          ) : (
            <Link
              href={viewHref(view, { tab: "items", item: i.no })}
              title={`${i.no}. ${i.nameKo} 품목 상세 보기`}
              className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
            >
              {i.no}. {i.nameKo}
            </Link>
          )}
          {i.reason && <span className="mt-0.5 block text-body break-words text-ink">{i.reason}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 같은 법령의 공포 판 하나(changes-tab.tsx 가 만든다). url·compareUrl = 국가법령정보센터 그 판 원문·신구법 비교, inList = 지금 목록에 있는 판(없으면 거르기를 풀고 연다) */
export type VersionItem = { row: ChangeRow; url: string | null; compareUrl: string | null; inList: boolean };

/**
 * 고른 변경 내역 한 줄의 오른쪽 상세. 위에서 아래(2026-12-12):
 *   태그 줄·제목과 법령 원문 → 한눈에 보는 칸(공포·시행·적용 여부) → 관련 품목 칩 → 원문 링크 한 줄 → 접는 칸(제개정 이유 / 판 비교 / 법령 묶음, 기본 닫힘) → 출처.
 * 법령 "개정" 줄이 아닌 줄(규제 값·지정 고시·법률안 등)은 바뀐 내용이 본문이라 접지 않고 원문 링크 아래에 둔다.
 */
export function ChangeDetailBody({
  c,
  itemName = null,
  today,
  related,
  view,
  sourceLink = null,
  versionLinks = null,
  appliesLaw = null,
  detail,
  pending = false,
  versions,
  openVersion = false,
  groupFold = null,
}: {
  c: ChangeRow;
  itemName?: string | null; // 줄의 품목 이름(품목 목록에서). 지정 고시 줄은 c.nameKo 가 고시 이름이라 따로 받는다
  today: string;
  related?: LawItems | null; // 법령 줄: 관련 품목(law-items.ts). 규제 줄은 undefined
  view: ViewState;
  sourceLink?: { label: string; url: string } | null; // 원문 링크(도착지 이름, 예: "시행령 원문")
  /** 법령 판 줄: 제목 옆에 둘 그 공포 판 원문 + sourceLink 를 아래 줄에서 부를 이름(없으면 sourceLink 이름 그대로). 판 번호가 없으면 null */
  versionLinks?: { version: { label: string; url: string }; currentLabel: string | null } | null;
  appliesLaw?: string | null; // "용도에 따라" 문장을 찾을 법령 이름(applicability.ts conditionOfLaw)
  detail: ChangeDetail | null; // 서버가 읽은 원문 글(못 읽으면 null)
  pending?: boolean; // 원문 글을 읽는 중
  versions: VersionItem[]; // 법령 "개정" 줄의 판들(최근 판 먼저, 하나면 하나). 다른 줄은 빈 목록
  openVersion?: boolean; // 메일 링크로 지난 판을 열었을 때: "판 비교"를 펼친 채 이 판을 보인다
  groupFold?: { label: string; node: React.ReactNode } | null; // "이 법령 묶음" 접는 칸
}) {
  const info = changeInfo(c, today);
  const failed = !pending && (detail == null || !detail.ok);
  // 원문 링크: 줄의 원문 링크 + 상세의 링크(같은 주소는 한 번)
  // 제목 옆: 법령 판 줄은 "이번 개정 판"(그 공포 판), 판 번호가 없는 법령 줄은 원문 하나. 나머지는 아래 링크 줄(2026-12-13):
  //   지금 시행 중인 법 · 신구법 비교 · 바뀌게 한 법령 원문
  const titleLink = info.isLaw ? (versionLinks?.version ?? sourceLink) : null;
  const firstLink = sourceLink && versionLinks?.currentLabel ? { ...sourceLink, label: versionLinks.currentLabel } : sourceLink;
  const links = [...(firstLink ? [firstLink] : []), ...(detail?.ok ? detail.links : [])].filter(
    (l, i, all) => l.url !== titleLink?.url && all.findIndex((x) => x.url === l.url) === i,
  );
  // 규제 줄의 관련 품목 = 그 품목 하나
  // 유해화학물질 지정 고시 줄(50단계 3)은 법령 줄이지만 품목 하나에 걸린다
  const desig = isDesignationField(c.field);
  const itemRelated: LawItems | null =
    (!info.isLaw || desig) && c.itemNo != null ? { all: false, reason: "", items: [{ no: c.itemNo, nameKo: itemName ?? c.nameKo ?? "", reason: "" }] } : null;
  const shownRelated = info.isLaw && !desig ? related : itemRelated;
  const reasons = relatedReasons(shownRelated);
  const phase = phaseOf(c.effectiveOn, today);
  const effLabel = effectiveLabel(parseLawVersionText(c.afterValue)?.revisionType, c.effectiveOn, today);
  const dateBoxes = info.isBill
    ? [{ label: "의결", value: dotDate(c.revisedOn) }]
    : info.isGazette
      ? [{ label: "발행", value: dotDate(c.revisedOn) }]
      : info.isLaw
        ? [
            { label: info.versionWord, value: dotDate(info.promulgatedOn) },
            { label: effLabel, value: c.effectiveOn ? dotDate(c.effectiveOn) : <span className="font-normal text-muted">시행일 미확인</span>, badge: phase.kind === "today" ? <TodayBadge /> : info.showStatus && info.status ? <StatusBadge s={info.status} /> : undefined },
          ]
        : [{ label: "적용", value: dotDate(c.revisedOn) }];
  // 지정 고시 줄: "물질이 규제 물질인지"와 "우리 제품에 적용되는지"를 나눈다(reg-status.ts, 모든 품목 같은 규칙)
  const judged = desig
    ? judgeDesignationChange(designationBasisText(c.changeType === "삭제" ? c.beforeValue : c.afterValue), c.effectiveOn, today, c.changeType === "삭제" ? "해제" : c.changeType === "값 변경" ? "기준 변경" : "지정")
    : null;
  const boxes = [
    ...dateBoxes,
    judged ? {
      label: "우리 제품 적용",
      labelExtra: <BadgeExtra applies="확인 필요" label="우리 제품 적용" tip={judged.product.text} />,
      value: <ShortValue text={judged.product.short} />,
    } : {
      label: "적용 여부",
      labelExtra: <AppliesExtra applies={c.applies} lawName={appliesLaw} note={detail?.appliesNote} />,
      value: <AppliesValue applies={c.applies} lawName={appliesLaw} note={detail?.appliesNote} />,
    },
  ];

  return (
    <article className="text-body text-ink">
      <DetailTags
        kind={info.kind}
        detail={`${info.role} · ${dotDates(info.what)}`}
        badges={
          !info.isLaw && hazmatKind(c.field, c.beforeValue, c.afterValue) ? (
            // 위험물 지정·해제(49단계): 남색 바탕(지정) / 테두리(해제·종류 변경·등급 변경, 53단계), 빨강 없음
            <span
              className={`rounded px-1.5 py-px text-tag font-semibold whitespace-nowrap ${
                hazmatKind(c.field, c.beforeValue, c.afterValue) === "지정" ? "bg-brand-navy text-white" : "border border-brand-navy text-brand-navy"
              }`}
            >
              {hazmatKind(c.field, c.beforeValue, c.afterValue) === "등급 변경" ? "해상 위험물 등급 변경" : `위험물 ${hazmatKind(c.field, c.beforeValue, c.afterValue)}`}
            </span>
          ) : info.isLaw && c.lawNote ? (
            <LawNote note={c.lawNote} />
          ) : null
        }
      />
      <div className="flex flex-wrap items-baseline gap-x-3">
        <DetailTitle title={info.name} />
        {titleLink && <DetailLinks links={[titleLink]} />}
      </div>
      <SummaryBoxes boxes={boxes} wideLast={judged != null} />
      <div className="mb-3">
        <RelatedTags related={shownRelated} view={view} max={8} extra={reasons ? <InfoTip label="관련 품목" text={reasons} /> : null} />
      </div>
      <DetailLinks links={links} />

      {pending && <p className="mb-4 text-ink">원문을 불러오는 중…</p>}
      {failed && <p className="mb-4 text-ink">원문을 불러오지 못했습니다.</p>}

      {judged && (
        <DetailSection title="적용 판단">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">규제 물질</dt>
            <dd>
              <b>{judged.substance.status}</b> — {judged.substance.text}
            </dd>
            {judged.condition && (
              <>
                <dt className="text-muted">조건</dt>
                <dd>
                  <b>{judged.condition}</b> <span className="text-muted">(고시 별표 원문. 이 함량 이상 든 혼합물이 해당하는지 등 자세한 조건은 원문 확인)</span>
                </dd>
              </>
            )}
            <dt className="text-muted">우리 제품</dt>
            <dd>
              <b>{judged.product.status}</b> — {judged.product.text}
            </dd>
            {detail?.ok && hasTransition(detail.addendum) && (
              <>
                <dt className="text-muted">경과조치</dt>
                <dd>
                  <b>있음</b> — 이미 다루던 곳은 항목마다 지켜야 할 날이 다릅니다. 아래 부칙 원문을 확인해 주세요.
                </dd>
              </>
            )}
          </dl>
        </DetailSection>
      )}
      {detail?.ok && detail.addendum !== undefined && (
        <DetailSection title="시행일·경과조치(고시 부칙 원문)">
          {detail.addendum ? <p className="whitespace-pre-wrap">{detail.addendum.join("\n")}</p> : <p>부칙을 읽지 못했습니다. 경과조치가 있을 수 있으니 위 고시 원문에서 확인해 주세요.</p>}
        </DetailSection>
      )}

      {isDesignationBasisField(c.field) ? (
        // 73단계: 유해화학물질 기준(농도) 변경 — 앞 기준 / 새 기준 / 판(번호·발령일·시행일). 시행 전이면 위 날짜 칸에 "시행 예정"
        <DetailSection title="기준 변경">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">{phase.kind === "before" ? "현재 적용 기준" : "앞 기준"}</dt>
            <dd>{designationBasisText(c.beforeValue)}</dd>
            <dt className="text-muted">{phase.kind === "before" ? `${dotDate(c.effectiveOn)}부터` : phase.kind === "unknown" ? "새 기준(시행일 미확인)" : "현재 적용 기준"}</dt>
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
      ) : versions.length === 0 ? (
        <DetailSection title="변경 전 → 변경 후">
          <BeforeAfter c={c} />
        </DetailSection>
      ) : null}

      {detail?.ok && detail.notice && (
        <DetailSection title="고시">
          <p>{detail.notice}</p>
        </DetailSection>
      )}
      {/* 법령 줄 안내(2026-12-05 40단계: 관세ㆍ통계통합품목분류표가 바뀌면 HS부호 목록 갱신 안내) */}
      {detail?.ok && detail.hint && (
        <DetailSection title="안내">
          <p>{detail.hint}</p>
        </DetailSection>
      )}

      {/* 시행 전인 개정: 지금 적용되는 판과 앞으로 바뀔 판을 접지 않고 같이 보인다(1.5단계) */}
      {versions.length > 0 && phase.kind === "before" && detail?.ok && (
        <DetailSection title="지금 기준과 앞으로 바뀔 기준">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3">
            <dt className="text-muted">현재 적용</dt>
            <dd className="whitespace-pre-line">{detail.inForce ? `${prettyDates(versionLines(detail.inForce.replace(/^지금 시행 중:\s*/, "")))} (저장된 개정 이력 기준)` : "저장된 이력에서 지금 시행 중인 판을 찾지 못했습니다. 원문에서 확인해 주세요."}</dd>
            <dt className="text-muted">{effLabel === "폐지 예정" ? effLabel : "바뀔 기준"}</dt>
            <dd>
              <div>{info.versionWord} {dotDate(info.promulgatedOn)}</div>
              시행 {dotDate(c.effectiveOn)} (D-{phase.dDay}), 아직 효력 없음
              {(c.effectiveDates?.length ?? 0) > 1 && ` · 일부 조항은 시행일이 다름(${c.effectiveDates.map((d) => dotDate(d)).join(", ")})`}
            </dd>
          </dl>
        </DetailSection>
      )}

      {detail?.ok && (detail.reason || detail.reasonFailed) && (
        <Fold heading label="제개정 이유">
          <RevisionReason detail={detail} />
        </Fold>
      )}
      {versions.length > 0 && (
        <Fold heading label="판 비교" defaultOpen={openVersion}>
          <VersionList
            versions={versions}
            mainId={c.id}
            mainDetail={detail}
            openId={openVersion ? c.id : null}
            pending={pending}
            today={today}
            view={view}
          />
        </Fold>
      )}
      {groupFold && <Fold heading label={groupFold.label}>{groupFold.node}</Fold>}

      {detail?.ok && <DetailSource>출처 {detail.sourceName}</DetailSource>}
    </article>
  );
}

/** 시행일 당일 배지 */
function TodayBadge() {
  return <span className="inline-block rounded-full bg-brand-navy px-2 py-0.5 text-body font-semibold whitespace-nowrap text-white">오늘 시행</span>;
}

/** 품목마다의 까닭 글((i) 안). 까닭이 하나도 없으면 null */
function relatedReasons(related: LawItems | null | undefined): string | null {
  if (!related) return null;
  if (related.all) return related.reason || null;
  const lines = related.items.filter((i) => i.reason).map((i) => `${i.no}. ${i.nameKo}: ${i.reason}`);
  return lines.length ? lines.join("\n") : null;
}

/** 개정 줄의 표시(70단계 "품목 직접 관련: ○○"/"법령 전체 개정", 80·82단계 별표를 못 연 줄의 안내 글) */
function LawNote({ note }: { note: string }) {
  if (/^별표/.test(note)) return <span className="text-body text-ink">{note}</span>;
  return (
    <span className={`rounded px-1.5 py-px text-tag font-semibold whitespace-nowrap ${note === "법령 전체 개정" ? "border border-line text-muted" : "border border-brand-navy text-brand-navy"}`}>
      {note}
    </span>
  );
}

function RevisionReason({ detail }: { detail: ChangeDetail }) {
  return (
    <>
      {detail.reason && (
        <>
          <p className="mb-1 font-bold text-brand-navy">{detail.reason.title}</p>
          <p className="leading-relaxed whitespace-pre-wrap">{detail.reason.lines.join("\n")}</p>
        </>
      )}
      {detail.reasonFailed && <p>원문을 불러오지 못했습니다. 위 원문 링크에서 보세요.</p>}
    </>
  );
}

/** 95단계: 법률 "개정" 줄 ↔ 같은 법률·같은 공포일의 국회 법률안(가결 줄) */
function VersionBills({ detail, view }: { detail: ChangeDetail | null; view: ViewState }) {
  if (!detail?.ok || !detail.lawBills?.length) return null;
  return (
    <div className="mt-2">
      <p className="font-semibold text-brand-navy">이 개정의 국회 법률안</p>
      <ul className="space-y-0.5">
        {detail.lawBills.map((b) => (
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
    </div>
  );
}

/**
 * "판 비교" 안: 지금 시행 중 한 줄 + 판마다 바로 앞 공포 판 → 이번 공포 판(107단계, 최근 판 먼저).
 * 메일 링크로 연 지난 판(openId)은 옅은 하늘 바탕으로 두고 그 판의 제개정 이유까지 보이며, 상세 상자를 그 판까지 내린다.
 * 다른 판은 "이 판 자세히 보기"를 누르면 그 판의 줄이 열린다.
 */
function VersionList({
  versions,
  mainId,
  mainDetail,
  openId,
  pending,
  today,
  view,
}: {
  versions: VersionItem[];
  mainId: number;
  mainDetail: ChangeDetail | null;
  openId: number | null;
  pending: boolean;
  today: string;
  view: ViewState;
}) {
  const openRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = openRef.current;
    if (openId == null || !el || el.offsetParent == null) return; // 넓은 화면·좁은 화면에 하나씩 그려져 안 보이는 쪽은 건너뛴다
    const box = el.closest<HTMLElement>("[data-detail-box]");
    if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
    else el.scrollIntoView({ block: "start" });
  }, [openId]);
  const many = versions.length > 1;
  return (
    <>
      {mainDetail?.ok && mainDetail.inForce && <p className="mb-2 font-semibold whitespace-pre-line">{prettyDates(versionLines(mainDetail.inForce))}</p>}
      <ul className="space-y-3">
        {versions.map(({ row, url, compareUrl, inList }) => {
          const info = changeInfo(row, today);
          const pair = versionPairLabels(row.beforeValue, row.afterValue);
          const open = row.id === openId;
          return (
            <li key={row.id} ref={open ? openRef : undefined} className={open ? "rounded-md bg-brand-sky-pale/50 p-2" : undefined}>
              {many && (
                <p className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <b>
                    {info.versionWord} {dotDate(info.promulgatedOn)}
                  </b>
                  <span>시행 {dotDate(row.effectiveOn)}</span>
                  {info.showStatus && info.status && <StatusBadge s={info.status} />}
                  {row.id !== mainId && row.lawNote && <LawNote note={row.lawNote} />}
                </p>
              )}
              <BeforeAfter c={row} labels={pair ?? undefined} />
              {pair?.note && <p className="mt-1">{pair.note}</p>}
              {many && row.id !== mainId && (
                <p className="mt-1 flex flex-wrap gap-x-3 text-sub">
                  <Link href={inList ? viewHref(view, { sel: String(row.id) }) : changeSelHref(view, row.id)} scroll={false} className="font-semibold text-brand-sky hover:underline">
                    이 판 자세히 보기
                  </Link>
                  {url && (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="text-brand-sky hover:underline">
                      이 판 원문 ↗
                    </a>
                  )}
                  {compareUrl && (
                    <a href={compareUrl} target="_blank" rel="noopener noreferrer" className="text-brand-sky hover:underline">
                      신구법 비교 ↗
                    </a>
                  )}
                </p>
              )}
              {open && (
                <div className="mt-2">
                  {pending ? (
                    <p>원문을 불러오는 중…</p>
                  ) : mainDetail?.ok ? (
                    <RevisionReason detail={mainDetail} />
                  ) : (
                    <p>원문을 불러오지 못했습니다.</p>
                  )}
                </div>
              )}
              <VersionBills detail={row.id === mainId ? mainDetail : null} view={view} />
            </li>
          );
        })}
      </ul>
    </>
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
      <p className="mt-2 text-sub text-muted">법 내용은 공포되면 아래 &lsquo;이 법률의 최근 공포 판&rsquo;에 새 판으로 나오고, 변경 내역에도 따로 한 줄 생겨요.</p>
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
      <div className={`rounded-card border border-line-soft px-2.5 py-1.5 ${white ? "bg-white" : "bg-canvas"}`}>
        <p className="mb-0.5 text-tag font-semibold text-ink">{label}</p>
        <p className="leading-relaxed whitespace-pre-wrap text-ink">{prettyDates(versionLines(value))}</p>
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
            <span className="mr-1 rounded bg-line-soft px-1 text-tag font-semibold text-ink no-underline">빠짐</span>
            {prettyDates(l)}
          </li>
        ))}
        {d.added.map((l, i) => (
          <li key={`a${i}`} className="font-semibold text-ink">
            <span className="mr-1 rounded bg-brand-sky-pale px-1 text-tag font-semibold text-brand-navy">추가</span>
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

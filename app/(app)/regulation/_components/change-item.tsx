"use client";

// 변경 내역 한 줄(왼쪽부터 구분 · 대상 · 관련 품목 · 무엇이 바뀌었나 · 해당 여부 · 날짜). 누르면 아래로 자세히 보기를 펼친다(새 주소 없음).
//   대상: 법령 줄은 법령 이름, 규제 줄은 출처와 바뀐 칸("세관장확인 · 수입요건", "MSDS · 유해성·위험성 분류").
//   관련 품목: 법령 줄은 관련 품목 태그(3개 + "+N", 모든 품목은 태그 하나), 규제 줄은 그 품목 태그 하나(알림 꺼진 품목은 옆에 "알림 꺼짐").
//   화면에 보이는 8자리 날짜(20200406)는 2020-04-06으로 보여 준다(view.ts prettyDates, DB 값은 그대로).
// 자세히 보기의 원문 글·링크는 처음 펼칠 때 서버 동작(loadChangeDetail)으로 받는다. 키는 브라우저로 오지 않는다.
// 우리가 요약하지 않는다: 저장된 전·후 값과 공식 자료의 글을 짧게 보여주고 원문 링크를 준다.

import Link from "next/link";
import { useState, useTransition } from "react";
import { APPLIES_MEANING } from "../_lib/applicability";
import { GAZETTE_AD_FIELD, isGazetteField } from "../_lib/gazette-view";
import { UseQuestion, type UseItem } from "./use-question";
import { DateCell, ItemCell, ItemLead, KindBadge, SourceLink } from "./list-parts";
import { LIST_CELL, LIST_ROW_CHANGES } from "./view";
import { StatusBadge } from "./law-group-row";
import { versionStatus } from "../_lib/law-groups";
import { HISTORY_PREFIX, SOURCE_INFO, lawWhatText, parseLawVersionText, regulationWhatText } from "../_lib/change-words";
import type { LawItems } from "../_lib/change-words";
import { loadChangeDetail } from "../_lib/detail-actions";
import type { ChangeDetail } from "../_lib/detail-actions";
import { diffLines, isLong } from "../_lib/line-diff";
import type { ChangeRow } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { dotDate, dotDates, prettyDates, seoulDateTime, viewHref } from "./view";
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

export function ChangeItem({
  c,
  alertsOff,
  today,
  related,
  view,
  uses = [],
  sourceLink = null,
}: {
  c: ChangeRow;
  alertsOff: boolean;
  today: string;
  related?: LawItems | null; // 법령 줄: 관련 품목(law-items.ts). 규제 줄은 undefined
  view: ViewState; // 관련 품목 태그 주소(?item=번호, 다른 조건 유지)
  uses?: UseItem[]; // "용도에 따라" 줄의 질문에 쓸 품목(규제 줄은 그 품목, 법령 줄은 관련 품목)과 등록된 용도
  sourceLink?: { label: string; url: string } | null; // 3줄 끝 원문 링크(도착지 이름, 예: "시행령 원문"). 없으면 자세히 보기의 링크만
}) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ChangeDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const isLaw = c.source === "law";
  // 국회 법률안 본회의 가결 줄(2026-12-04, 30단계): 이름 = 법률, 날짜 칸 = 의결일, 바뀐 내용 = 의안명·제안자·결과(원문)
  const isBill = isLaw && c.field === "국회 본회의 가결";
  const loaded = c.field.startsWith(HISTORY_PREFIX); // 불러온 개정 이력(화면에는 따로 표시하지 않음)
  const version = parseLawVersionText(c.afterValue);
  const promulgatedOn = c.revisedOn ?? version?.promulgatedOn ?? null;
  // 법령 줄 시행 상태: 관련 법령 탭 펼친 줄과 같은 규칙(versionStatus). 관련 법령 표와 같은 판이면 그 표의 시행일·일부 조항 시행일로
  // (screen-data.ts withLawVersionDates). 표시는 시행 중이 아닐 때만: 곧 시행 · D-N / 시행 예정 · D-N / 일부 시행 중 / 시행 중 · 일부 조항 시행 예정
  const lawSt = isLaw ? versionStatus(c.effectiveOn, c.effectiveDates, today).status : null;
  const showStatus = lawSt != null && lawSt.kind !== "inForce" && lawSt.kind !== "unknown";
  // 대상: 법령 이름 / 규제는 "출처 · 바뀐 칸"(세관장확인은 늘 수입요건, 화학물질 출처는 분류 이름 = field의 첫 부분)
  const fieldHead = c.field.replace(HISTORY_PREFIX, "").split(" > ")[0];
  const name = isLaw
    ? (c.nameKo ?? c.key)
    : c.source === "customs"
      ? `${fieldHead} 수입요건`
      : `${SOURCE_INFO[c.source].short} · ${fieldHead || "값"}`;
  // 덤핑방지관세 종료(28단계): 법령 줄 중 "삭제"는 현행 목록에서 빠진 규칙(부과 기간 끝·폐지)
  // 관보 공고(2026-12-05, 37단계): 이름 = 공고 제목 원문, 무엇 = "무역위원회·덤핑 공고(관보)"/"정정 공고(관보)" + 발행기관·편집구분
  const isGazette = isLaw && isGazetteField(c.field);
  const what = prettyDates(
    isGazette
      ? `${c.field === GAZETTE_AD_FIELD ? "무역위원회·덤핑 공고(관보)" : "정정 공고(관보)"} · ${c.afterValue ?? ""}`
      : isLaw && c.changeType === "삭제"
      ? "부과 종료(현행 목록에서 빠짐)"
      : isBill
        ? "국회 본회의 가결"
        : isLaw
        ? lawWhatText(c.afterValue, c.effectiveOn, today)
        : regulationWhatText(c.field, c.changeType),
  );
  // 규제 줄의 관련 품목 = 그 품목 하나(태그 모양을 법령 줄과 같게)
  const itemTag: LawItems | null =
    !isLaw && c.itemNo != null ? { all: false, reason: "", items: [{ no: c.itemNo, nameKo: c.nameKo ?? "", reason: "" }] } : null;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !detail && !pending) {
      startTransition(async () => {
        try {
          const d = await loadChangeDetail(c.id);
          setDetail(d);
          setFailed(!d.ok);
        } catch {
          setFailed(true);
        }
      });
    }
  }

  // 한 줄 목록(2026-12-03): 출처는 펼친 상세에만, 원문 링크는 제목 오른쪽, 날짜는 오른쪽 날짜 칸, 무엇이 바뀌었나는 펼친 상세 맨 위
  // 품목 칸: 법령 줄은 관련 품목(모든 품목이면 "모든 품목"), 규제 줄은 그 품목
  const leadItems = isLaw ? (related && !related.all ? related.items : []) : itemTag ? itemTag.items : [];
  const leadAll = isLaw && Boolean(related?.all);

  return (
    <li className="py-4">
      {/* 한 건(2026-12-03 품목 칸 나누기): › | 품목 칸 | "법령 화장품법 시행령"(구분 작은 남색 + 이름 굵게) / 출처 · 원문 ↗ | 적용 여부 | 날짜 칸.
          줄 어디를 눌러도 펼친다, 키보드는 › 단추(aria-expanded) */}
      <div onClick={toggle} className={`cursor-pointer ${LIST_ROW_CHANGES}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${name} 자세히 보기`}
          className="mt-px inline-block w-3 text-[14.5px] leading-snug font-semibold text-ink transition-transform focus-visible:outline-2 focus-visible:outline-brand-sky"
          style={{ transform: open ? "rotate(90deg)" : "none" }}
        >
          ›
        </button>
        <ItemCell>{leadAll || leadItems.length > 0 ? <ItemLead items={leadItems} all={leadAll} view={view} /> : "-"}</ItemCell>
        {/* 이름(굵게 + 원문 링크) | 구분 배지: 메뉴 줄 "규제·법령"·"구분 ▾" 바로 아래 칸. 휴대폰 폭은 한 줄에 이어 쓰고 넘치면 줄바꿈.
            변경 내용(일부개정 등)은 목록에 쓰지 않고 펼친 상세 맨 위(감지 시각 옆)에만 */}
        <div className={`${LIST_CELL} flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:contents`}>
          <p className="min-w-0 text-[14.5px] leading-snug text-ink">
            <b title={name}>{name}</b>
            {sourceLink && <SourceLink href={sourceLink.url} label={sourceLink.label} />}
            {!isLaw && alertsOff && (
              <span
                className="ml-2 rounded-full bg-line-soft px-1.5 py-px align-middle text-[11px] font-semibold text-ink"
                title="이 품목은 알림이 꺼져 있어 메일과 위쪽 카드 숫자에서 빠집니다"
              >
                알림 꺼짐
              </span>
            )}
          </p>
          <span>
            <KindBadge law={isLaw} />
          </span>
        </div>
        <div className={LIST_CELL}>
          <AppliesBadge applies={c.applies} />
        </div>
        <div className={LIST_CELL}>
          {isBill ? (
            <DateCell main={`의결 ${dotDate(c.revisedOn)}`} sub="국회 본회의" />
          ) : isGazette ? (
            <DateCell main={`발행 ${dotDate(c.revisedOn)}`} sub="관보" />
          ) : isLaw ? (
            <DateCell
              main={`시행 ${dotDate(c.effectiveOn)}`}
              sub={`${version?.word ?? "공포"} ${dotDate(promulgatedOn)}`}
            />
          ) : (
            <DateCell main={`적용 ${dotDate(c.revisedOn)}`} />
          )}
        </div>
      </div>

      {open && (
        <div className="mt-2 ml-[26px] bg-canvas px-3 py-2.5 text-[12.5px] text-ink">
          {isLaw && showStatus && <div className="mb-2"><StatusBadge s={lawSt} /></div>}
          <p className="mb-1.5 text-[11.5px] text-ink tabular-nums">
            {loaded ? "공식 개정 이력에서 불러온 줄" : `감지 ${seoulDateTime(c.detectedAt)}`}
            {/* 무엇이 바뀌었나(예: "일부개정 공포")는 목록에서 빼고 여기(감지 시각 옆)에 */}
            <span className="font-semibold"> · {dotDates(what)}</span>
          </p>
          <BeforeAfter c={c} />
          <p className="mt-2">
            <span className="mr-1.5 font-semibold text-ink">적용 여부</span>
            <AppliesBadge applies={c.applies} />{" "}
            {c.applies === "용도에 따라" && uses.length > 0 ? null : <span className="text-ink">{APPLIES_MEANING[c.applies]}</span>}
          </p>
          {/* 용도에 따라: 공통 설명 대신 법령마다 맞는 질문(품목마다), 등록된 용도, 품목 수입요건 보기 */}
          {c.applies === "용도에 따라" && <UseQuestion lawName={isLaw ? (c.nameKo ?? c.key) : c.field} items={uses} />}
          {detail?.appliesNote && <p className="mt-0.5 pl-[62px] text-ink">{detail.appliesNote}</p>}
          {isLaw && (
            <div className="mt-2">
              <p className="font-semibold text-ink">관련 품목</p>
              {!related || (!related.all && related.items.length === 0) ? (
                <p className="text-ink">관련 품목 없음</p>
              ) : related.all ? (
                <p>모든 품목 <span className="text-ink">· {related.reason}</span></p>
              ) : (
                <ul className="mt-0.5 space-y-0.5">
                  {related.items.map((i) => (
                    <li key={i.no}>
                      {i.no}. {i.nameKo} <span className="text-ink">· {i.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {pending && <p className="mt-2 text-ink">원문을 불러오는 중…</p>}
          {failed && <p className="mt-2 text-ink">원문을 불러오지 못했습니다.</p>}
          {detail?.ok && (
            <>
              {detail.reason && (
                <div className="mt-2">
                  <p className="font-semibold text-ink">{detail.reason.title}</p>
                  <div className="mt-0.5 rounded-md border border-line-soft bg-white px-2.5 py-1.5 whitespace-pre-wrap text-ink">
                    {detail.reason.lines.join("\n")}
                  </div>
                </div>
              )}
              {detail.reasonFailed && <p className="mt-2 text-ink">원문을 불러오지 못했습니다. 아래 링크에서 보세요.</p>}
              {detail.notice && (
                <p className="mt-2">
                  <span className="mr-1.5 font-semibold text-ink">고시</span>
                  {detail.notice}
                </p>
              )}
              {/* 법령 줄 안내(2026-12-05 40단계: 관세ㆍ통계통합품목분류표가 바뀌면 HS부호 목록 갱신 안내) */}
              {detail.hint && (
                <p className="mt-2">
                  <span className="mr-1.5 font-semibold text-ink">안내</span>
                  {detail.hint}
                </p>
              )}
              <p className="mt-2">
                <span className="mr-1.5 font-semibold text-ink">출처</span>
                {detail.sourceName}
              </p>
              {detail.links.length > 0 && (
                <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
                  {detail.links.map((l) => (
                    <li key={l.url}>
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-brand-sky hover:underline">
                        {l.label} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * 변경 전 → 변경 후(2026-12-04 "바뀌기 전 → 바뀐 뒤"에서 바꿈). 저장된 값 그대로(우리가 요약하지 않음).
 * 긴 값(120자 넘음): 값 변경은 빠진 줄/추가 줄만 + [전체 보기], 추가·삭제는 [전체 보기]로 원문 전체(line-diff.ts, 메일과 같은 함수).
 */
function BeforeAfter({ c }: { c: ChangeRow }) {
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
      {box("변경 전", c.beforeValue, false)}
      {box("변경 후", c.afterValue, true)}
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

"use client";

// 바뀐 내역 한 줄(왼쪽부터 구분 · 대상 · 관련 품목 · 무엇이 바뀌었나 · 해당 여부 · 날짜). 누르면 아래로 자세히 보기를 펼친다(새 주소 없음).
//   대상: 법령 줄은 법령 이름, 규제 줄은 출처와 바뀐 칸("세관장확인 · 수입요건", "MSDS · 유해성·위험성 분류").
//   관련 품목: 법령 줄은 관련 품목 태그(3개 + "+N", 모든 품목은 태그 하나), 규제 줄은 그 품목 태그 하나(알림 꺼진 품목은 옆에 "알림 꺼짐").
//   화면에 보이는 8자리 날짜(20200406)는 2020-04-06으로 보여 준다(view.ts prettyDates, DB 값은 그대로).
// 자세히 보기의 원문 글·링크는 처음 펼칠 때 서버 동작(loadChangeDetail)으로 받는다. 키는 브라우저로 오지 않는다.
// 우리가 요약하지 않는다: 저장된 전·후 값과 공식 자료의 글을 짧게 보여주고 원문 링크를 준다.

import Link from "next/link";
import { useState, useTransition } from "react";
import { APPLIES_MEANING } from "../_lib/applicability";
import { UseQuestion, type UseItem } from "./use-question";
import { StatusBadge } from "./law-group-row";
import { lawStatus } from "../_lib/law-groups";
import { HISTORY_PREFIX, SOURCE_INFO, lawWhatText, parseLawVersionText, regulationWhatText } from "../_lib/change-words";
import type { LawItems } from "../_lib/change-words";
import { loadChangeDetail } from "../_lib/detail-actions";
import type { ChangeDetail } from "../_lib/detail-actions";
import { diffLines, isLong } from "../_lib/line-diff";
import type { ChangeRow } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { LIST_COLS_MD, LIST_GAP, prettyDates, seoulDateTime, viewHref } from "./view";
import type { ViewState } from "./view";

const RELATED_MAX = 3; // 관련 품목 태그는 3개까지, 넘으면 "+N"

/**
 * 관련 품목 태그: 작은 글자 "관련 품목"(labelClass로 숨길 수 있음, 표 머리줄이 있는 곳은 휴대폰 폭에서만) + 품목마다 태그
 * (옅은 하늘색 바탕 + 진한 남색 글씨, 덜 둥근 네모, ✕ 없음). 태그(품목 이름)를 누르면 어디서든 그 품목 상세(?tab=items&item=번호, 2026-12-03 팀원 피드백).
 * 바뀐 내역을 품목으로 거르는 것은 바뀐 내역 위쪽 품목 선택으로 한다.
 * "+N"을 누르면 숨은 품목 태그가 그 자리에서 모두 펼쳐지고, 끝의 "접기"를 누르면 다시 3개로 접힌다. 줄 펼치기(자세히 보기)와는 따로 동작한다
 * (누를 때 줄의 펼치기·접기로 이어지지 않는다). 바뀐 내역·관련 법령·해외 규제 탭이 같이 쓴다.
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
}: {
  c: ChangeRow;
  alertsOff: boolean;
  today: string;
  related?: LawItems | null; // 법령 줄: 관련 품목(law-items.ts). 규제 줄은 undefined
  view: ViewState; // 관련 품목 태그 주소(?item=번호, 다른 조건 유지)
  uses?: UseItem[]; // "용도에 따라" 줄의 질문에 쓸 품목(규제 줄은 그 품목, 법령 줄은 관련 품목)과 등록된 용도
}) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ChangeDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const isLaw = c.source === "law";
  const loaded = c.field.startsWith(HISTORY_PREFIX); // 불러온 개정 이력(화면에는 따로 표시하지 않음)
  const version = parseLawVersionText(c.afterValue);
  const promulgatedOn = c.revisedOn ?? version?.promulgatedOn ?? null;
  const upcoming = c.effectiveOn != null && c.effectiveOn > today;
  // 대상: 법령 이름 / 규제는 "출처 · 바뀐 칸"(세관장확인은 늘 수입요건, 화학물질 출처는 분류 이름 = field의 첫 부분)
  const fieldHead = c.field.replace(HISTORY_PREFIX, "").split(" > ")[0];
  const name = isLaw ? (c.nameKo ?? c.key) : `${SOURCE_INFO[c.source].short} · ${c.source === "customs" ? "수입요건" : fieldHead || "값"}`;
  const what = prettyDates(isLaw ? lawWhatText(c.afterValue, c.effectiveOn, today) : regulationWhatText(c.field, c.changeType));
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

  return (
    <li className="py-1.5">
      {/* 줄 어디를 눌러도 펼친다(마우스). 키보드는 이름 단추(aria-expanded)로. 관련 품목 태그는 링크라서 줄을 button으로 감싸지 않는다 */}
      <div
        onClick={toggle}
        className={`grid w-full cursor-pointer grid-cols-[52px_1fr_auto] items-start gap-y-1 rounded-md py-1 text-left text-[13.5px] hover:bg-canvas md:items-center ${LIST_GAP} ${LIST_COLS_MD}`}
      >
        {/* 1) 구분 */}
        <span className="row-span-4 md:order-1 md:row-span-1">
          <span
            className={`inline-block rounded px-1.5 py-px text-[11px] font-bold ${
              isLaw ? "bg-brand-navy text-white" : "bg-brand-sky-pale text-brand-navy"
            }`}
          >
            {isLaw ? "법령" : "규제"}
          </span>
        </span>
        {/* 2) 대상: 법령 이름 / 출처 · 바뀐 칸 */}
        <span className="min-w-0 md:order-2">
          <button
            type="button"
            aria-expanded={open}
            title={name}
            className="line-clamp-2 text-left font-bold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            <span className="mr-1 inline-block text-ink transition-transform" style={{ transform: open ? "rotate(90deg)" : "none" }}>
              ›
            </span>
            {name}
          </button>
        </span>
        {/* 5) 해당 여부: 좁은 화면에서는 대상 줄 오른쪽 */}
        <span className="justify-self-end md:order-5 md:justify-self-start">
          <AppliesBadge applies={c.applies} />
        </span>
        {/* 3) 관련 품목: 좁은 화면에서는 "관련 품목" 작은 글자와 함께 아래로 */}
        <span className="col-span-2 col-start-2 min-w-0 md:order-3 md:col-span-1 md:col-start-auto">
          <RelatedTags
            related={isLaw ? related : itemTag}
            view={view}
            labelClass="md:hidden"
            extra={
              !isLaw && alertsOff ? (
                <span
                  className="rounded-full bg-line-soft px-1.5 py-px text-[11px] font-semibold text-ink"
                  title="이 품목은 알림이 꺼져 있어 메일과 위쪽 카드 숫자에서 빠집니다"
                >
                  알림 꺼짐
                </span>
              ) : null
            }
          />
        </span>
        {/* 4) 무엇이 바뀌었나 */}
        <span className="col-span-2 col-start-2 line-clamp-2 text-ink md:order-4 md:col-span-1 md:col-start-auto">{what}</span>
        {/* 6) 날짜: 하나만 크게(법령 시행일, 규제 적용일). 법령은 아래 작게 공포(발령)일. 감지 시각은 자세히 보기 맨 위에만 */}
        <span className="col-span-2 col-start-2 leading-snug tabular-nums md:order-6 md:col-span-1 md:col-start-auto md:text-right">
          {isLaw ? (
            <>
              <span className="inline-flex flex-wrap items-center gap-1 text-[14px] font-bold whitespace-nowrap text-ink md:justify-end">
                시행 {c.effectiveOn ?? "-"}
                {/* 시행일이 미래면 관련 법령 탭과 같은 "곧 시행 · D-N" / "시행 예정 · D-N" */}
                {upcoming && <StatusBadge s={lawStatus(c.effectiveOn, today)} />}
              </span>
              <span className="block text-[12.5px] whitespace-nowrap text-ink">
                {version?.word ?? "공포"} {promulgatedOn ?? "-"}
              </span>
            </>
          ) : (
            <span className="block text-[14px] font-bold whitespace-nowrap text-ink">{c.revisedOn ? `적용 ${c.revisedOn}` : "-"}</span>
          )}
        </span>
      </div>

      {open && (
        <div className="mt-1 mb-2 ml-1 rounded-lg border border-line-soft bg-canvas px-3 py-2.5 text-[12.5px] text-ink md:ml-[78px]">
          <p className="mb-1.5 text-[11.5px] text-ink tabular-nums">
            {loaded ? "공식 개정 이력에서 불러온 줄" : `감지 ${seoulDateTime(c.detectedAt)}`}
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
 * 바뀌기 전 → 바뀐 뒤. 저장된 값 그대로(우리가 요약하지 않음).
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
      {box("바뀌기 전", c.beforeValue, false)}
      {box("바뀐 뒤", c.afterValue, true)}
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
        바뀐 부분: 빠짐 {d.removed.length}줄 / 추가 {d.added.length}줄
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

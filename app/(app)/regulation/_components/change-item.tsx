"use client";

// 바뀐 내역 한 줄(왼쪽부터 구분 · 이름(법령은 아래 관련 품목 태그) · 무엇이 바뀌었나 · 해당 여부 · 날짜). 누르면 아래로 자세히 보기를 펼친다(새 주소 없음).
// 자세히 보기의 원문 글·링크는 처음 펼칠 때 서버 동작(loadChangeDetail)으로 받는다. 키는 브라우저로 오지 않는다.
// 우리가 요약하지 않는다: 저장된 전·후 값과 공식 자료의 글을 짧게 보여주고 원문 링크를 준다.

import Link from "next/link";
import { useState, useTransition } from "react";
import { APPLIES_MEANING } from "../_lib/applicability";
import { HISTORY_PREFIX, SOURCE_INFO, lawWhatText, parseLawVersionText, regulationWhatText } from "../_lib/change-words";
import type { LawItems } from "../_lib/change-words";
import { loadChangeDetail } from "../_lib/detail-actions";
import type { ChangeDetail } from "../_lib/detail-actions";
import { diffLines, isLong } from "../_lib/line-diff";
import type { ChangeRow } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { LIST_COLS_MD, LIST_GAP, seoulDateTime, viewHref } from "./view";
import type { ViewState } from "./view";

const RELATED_MAX = 3; // 관련 품목 태그는 3개까지, 넘으면 "+N"

/**
 * 법령 줄의 관련 품목 태그: 작은 글자 "관련 품목" + 품목마다 태그(옅은 하늘색 바탕 + 진한 남색 글씨, 덜 둥근 네모, ✕ 없음).
 * 태그를 누르면 그 품목 거르기(?item=번호, 다른 조건 유지). "+N"을 누르면 자세히 보기를 펼친다(관련 품목 전부와 이유).
 * "모든 품목"도 태그 하나(누를 품목이 없어 링크 아님). 한 줄에 들어가면 한 줄, 넘치면 줄바꿈.
 */
function RelatedTags({ related, view, onMore }: { related: LawItems | null | undefined; view: ViewState; onMore: () => void }) {
  const tag = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-[12px] leading-snug font-semibold text-brand-navy";
  const stop = (e: React.MouseEvent) => e.stopPropagation(); // 줄 펼치기와 따로
  let body: React.ReactNode;
  if (!related || (!related.all && related.items.length === 0)) body = <span className="text-[11.5px] text-faint">없음</span>;
  else if (related.all) body = <span className={tag}>모든 품목</span>;
  else {
    const rest = related.items.length - RELATED_MAX;
    body = (
      <>
        {related.items.slice(0, RELATED_MAX).map((i) => (
          <Link
            key={i.no}
            href={viewHref(view, { item: i.no })}
            onClick={stop}
            title={`${i.no}. ${i.nameKo} 품목으로 거르기`}
            className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky ${
              view.item === i.no ? "ring-1 ring-brand-navy" : ""
            }`}
          >
            {i.no}. {i.nameKo}
          </Link>
        ))}
        {rest > 0 && (
          <button
            type="button"
            onClick={(e) => {
              stop(e);
              onMore();
            }}
            aria-label={`관련 품목 ${rest}개 더 보기(자세히 보기 펼치기)`}
            className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
          >
            +{rest}
          </button>
        )}
      </>
    );
  }
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-1">
      <span className="mr-0.5 text-[10.5px] text-faint">관련 품목</span>
      {body}
    </span>
  );
}

export function ChangeItem({
  c,
  alertsOff,
  today,
  related,
  view,
}: {
  c: ChangeRow;
  alertsOff: boolean;
  today: string;
  related?: LawItems | null; // 법령 줄: 관련 품목(law-items.ts). 규제 줄은 undefined
  view: ViewState; // 관련 품목 태그 주소(?item=번호, 다른 조건 유지)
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
  const name = isLaw ? (c.nameKo ?? c.key) : c.itemNo != null ? `${c.itemNo}. ${c.nameKo ?? ""}` : c.key;
  const what = isLaw ? lawWhatText(c.afterValue, c.effectiveOn, today) : regulationWhatText(c.field, c.changeType);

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
        className={`grid w-full cursor-pointer grid-cols-[52px_1fr_auto] items-start gap-y-0.5 rounded-md py-1 text-left text-[13.5px] hover:bg-canvas md:items-center ${LIST_GAP} ${LIST_COLS_MD}`}
      >
        {/* 1) 구분 */}
        <span className="row-span-2 md:row-span-1">
          <span
            className={`inline-block rounded px-1.5 py-px text-[11px] font-bold ${
              isLaw ? "bg-brand-navy text-white" : "bg-brand-sky-pale text-brand-navy"
            }`}
          >
            {isLaw ? "법령" : "규제"}
          </span>
          {!isLaw && <span className="block text-[10.5px] leading-tight text-faint">{SOURCE_INFO[c.source].short}</span>}
        </span>
        {/* 2) 대상 법령·품목 (법령 줄은 아래에 관련 품목 태그) */}
        <span className="min-w-0">
          <button
            type="button"
            aria-expanded={open}
            title={name}
            className="line-clamp-1 text-left font-bold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky md:line-clamp-2"
          >
            <span className="mr-1 inline-block text-faint transition-transform" style={{ transform: open ? "rotate(90deg)" : "none" }}>
              ›
            </span>
            {name}
            {alertsOff && (
              <span
                className="ml-1.5 rounded-full bg-line-soft px-1.5 py-px text-[10.5px] font-semibold text-faint"
                title="이 품목은 알림이 꺼져 있어 메일과 위쪽 카드 숫자에서 빠집니다"
              >
                알림 꺼짐
              </span>
            )}
          </button>
          {isLaw && <RelatedTags related={related} view={view} onMore={() => !open && toggle()} />}
        </span>
        {/* 4) 해당 여부: 좁은 화면에서는 이름 줄 오른쪽 */}
        <span className="justify-self-end md:order-4 md:justify-self-start">
          <AppliesBadge applies={c.applies} />
        </span>
        {/* 3) 무엇이 바뀌었나 */}
        <span className="col-start-2 line-clamp-2 text-ink md:order-3 md:col-start-auto">{what}</span>
        {/* 5) 날짜: 좁은 화면에서는 이름 아래로 */}
        <span className="col-span-2 col-start-2 text-[11.5px] leading-snug text-faint tabular-nums md:order-5 md:col-span-1 md:col-start-auto md:text-right">
          {isLaw ? (
            <>
              <span className="block whitespace-nowrap text-muted">
                {version?.word ?? "공포"} {promulgatedOn ?? "-"}
              </span>
              <span className="block whitespace-nowrap text-muted">
                시행 {c.effectiveOn ?? "-"}
                {upcoming && (
                  <span className="ml-1 rounded-full border border-brand-sky px-1 text-[10px] font-semibold text-brand-sky">시행 예정</span>
                )}
              </span>
            </>
          ) : c.revisedOn ? (
            <span className="block whitespace-nowrap text-muted">적용 {c.revisedOn}</span>
          ) : (
            <span className="block">-</span>
          )}
        </span>
      </div>

      {open && (
        <div className="mt-1 mb-2 ml-1 rounded-lg border border-line-soft bg-canvas px-3 py-2.5 text-[12.5px] text-ink md:ml-[78px]">
          <p className="mb-1.5 text-[11.5px] text-faint tabular-nums">
            {loaded ? "공식 개정 이력에서 불러온 줄" : `감지 ${seoulDateTime(c.detectedAt)}`}
          </p>
          <BeforeAfter c={c} />
          <p className="mt-2">
            <span className="mr-1.5 font-semibold text-muted">적용 여부</span>
            <AppliesBadge applies={c.applies} /> <span className="text-muted">{APPLIES_MEANING[c.applies]}</span>
          </p>
          {detail?.appliesNote && <p className="mt-0.5 pl-[62px] text-muted">{detail.appliesNote}</p>}
          {isLaw && (
            <div className="mt-2">
              <p className="font-semibold text-muted">관련 품목</p>
              {!related || (!related.all && related.items.length === 0) ? (
                <p className="text-faint">관련 품목 없음</p>
              ) : related.all ? (
                <p>모든 품목 <span className="text-muted">· {related.reason}</span></p>
              ) : (
                <ul className="mt-0.5 space-y-0.5">
                  {related.items.map((i) => (
                    <li key={i.no}>
                      {i.no}. {i.nameKo} <span className="text-muted">· {i.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {pending && <p className="mt-2 text-faint">원문을 불러오는 중…</p>}
          {failed && <p className="mt-2 text-muted">원문을 불러오지 못했습니다.</p>}
          {detail?.ok && (
            <>
              {detail.reason && (
                <div className="mt-2">
                  <p className="font-semibold text-muted">{detail.reason.title}</p>
                  <div className="mt-0.5 rounded-md border border-line-soft bg-white px-2.5 py-1.5 whitespace-pre-wrap text-ink">
                    {detail.reason.lines.join("\n")}
                  </div>
                </div>
              )}
              {detail.reasonFailed && <p className="mt-2 text-muted">원문을 불러오지 못했습니다. 아래 링크에서 보세요.</p>}
              {detail.notice && (
                <p className="mt-2">
                  <span className="mr-1.5 font-semibold text-muted">고시</span>
                  {detail.notice}
                </p>
              )}
              <p className="mt-2">
                <span className="mr-1.5 font-semibold text-muted">출처</span>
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
          <p className="mt-2.5 text-[11px] text-faint">참고용이며 법적 효력이 없습니다. 최종 확인은 원문과 담당 기관에서 하세요.</p>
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
        <p className="mb-0.5 text-[11px] font-semibold text-muted">{label}</p>
        <p className="whitespace-pre-wrap text-ink">{value}</p>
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
      <p className="font-semibold text-muted">
        바뀐 부분: 빠짐 {d.removed.length}줄 / 추가 {d.added.length}줄
      </p>
      <ul className="mt-1 space-y-0.5">
        {d.removed.map((l, i) => (
          <li key={`r${i}`} className="text-faint line-through">
            <span className="mr-1 rounded bg-line-soft px-1 text-[10.5px] font-semibold text-muted no-underline">빠짐</span>
            {l}
          </li>
        ))}
        {d.added.map((l, i) => (
          <li key={`a${i}`} className="font-semibold text-ink">
            <span className="mr-1 rounded bg-brand-sky-pale px-1 text-[10.5px] font-semibold text-brand-navy">추가</span>
            {l}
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

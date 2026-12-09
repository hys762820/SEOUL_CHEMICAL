"use client";

import { useState } from "react";
import type { ConditionCell, ConditionGroup } from "../_lib/conditions";

/** 두 값이 같을 때와 판정하지 못했을 때 조달청 값을 앞세우는 조건. 숫자라서 조달청 값이 더 또렷하다. */
const OFFICIAL_FIRST = new Set<ConditionCell["key"]>(["quantity", "floor_rate"]);

/** "과업내역에 따름", "공고서 참조"처럼 내용이 없는 조달청 값. 작은 글씨로도 보여 주지 않는다. */
const NO_CONTENT = /참조|따름|별도/;

const OFFICIAL_TAG = "rounded border border-brand-navy/30 bg-brand-sky-pale px-1 py-px text-[10.5px] font-bold whitespace-nowrap text-brand-navy";
const AI_TAG = "rounded border border-line bg-white px-1 py-px text-[10.5px] font-bold whitespace-nowrap text-muted";

function OfficialTag() {
  return <span className={OFFICIAL_TAG}>조달청</span>;
}

/** AI 표시. 공고서 문장이 있으면 눌러서 펼치는 단추가 된다. */
function AiTag({ open, onToggle }: { open: boolean; onToggle: (() => void) | null }) {
  if (!onToggle) return <span className={AI_TAG}>AI</span>;
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} title="공고서 문장 보기" className={`${AI_TAG} cursor-pointer hover:border-brand-navy/40 hover:text-brand-navy`}>
      AI <span aria-hidden>{open ? "▴" : "▾"}</span>
      <span className="sr-only"> 공고서 문장 {open ? "접기" : "보기"}</span>
    </button>
  );
}

function Row({ cell, last, compact }: { cell: ConditionCell; last: boolean; compact: boolean }) {
  const [open, setOpen] = useState(false);
  const toggle = cell.quote ? () => setOpen((value) => !value) : null;
  const border = last ? "" : "border-b border-line";
  const head = (
    <th scope="row" className={`${compact ? "w-[92px]" : "w-36"} border-r border-line-soft bg-canvas px-2.5 py-1.5 text-left align-top font-medium break-words text-muted ${border}`}>
      {cell.label}
    </th>
  );
  const quote = open && cell.quote && <div className="mt-1 border-l-2 border-line pl-2 text-[12.5px] font-normal text-muted">{cell.quote}</div>;

  // 두 값이 다르다: 둘 다 보여 주고 공고서를 확인하라고 알린다.
  if (cell.verdict === "diff") {
    return (
      <tr>
        {head}
        <td colSpan={2} className={`bg-amber-50 px-2.5 py-1.5 align-top break-words ${border}`}>
          <div className="flex items-start gap-1.5">
            <OfficialTag />
            <b className="min-w-0 text-ink">{cell.official}</b>
          </div>
          <div className="mt-1 flex items-start gap-1.5">
            <AiTag open={open} onToggle={toggle} />
            <b className="min-w-0 text-ink">{cell.read}</b>
          </div>
          <p className="mt-1 text-[12px] font-bold text-amber-900">두 값이 다릅니다. 공고서를 확인하세요.</p>
          {quote}
        </td>
      </tr>
    );
  }

  const both = !!cell.official && !!cell.read;
  const same = cell.verdict === "same";
  const officialFirst = !cell.read || (both && OFFICIAL_FIRST.has(cell.key));
  const value = officialFirst ? cell.official : cell.read;
  // 판정하지 못한 조건은 다른 쪽 값을 작은 글씨로 덧붙인다. 같으면 한 번만 적는다.
  let sub: { text: string; ai: boolean } | null = null;
  if (both && !same) {
    if (officialFirst) sub = { text: `공고서: ${cell.read}`, ai: true };
    else if (!NO_CONTENT.test(cell.official!)) sub = { text: `조달청: ${cell.official}`, ai: false };
  } else if (cell.officialEmpty && cell.read) {
    sub = { text: "조달청: 등록된 제한 없음", ai: false };
  }
  // 큰 글씨가 AI 값이면 그 공고서 문장을 펼치는 단추를 단다. 작은 글씨가 AI 값이면 그 줄의 AI 표시가 단추다.
  const quoteToggle = !!cell.read && (!officialFirst || same) && toggle;

  return (
    <tr>
      {head}
      <td colSpan={quoteToggle ? 1 : 2} className={`px-2.5 py-1.5 align-top break-words ${border}`}>
        {value ? <div className="font-bold text-ink">{value}</div> : <div className="text-muted">조달청에 등록된 제한 없음 · 공고서에서 확인하세요</div>}
        {sub && (
          <div className="mt-0.5 flex items-start gap-1.5 text-[12px] text-muted">
            {sub.ai && <AiTag open={open} onToggle={toggle} />}
            <span className="min-w-0">{sub.text}</span>
          </div>
        )}
        {quote}
      </td>
      {quoteToggle && (
        <td className={`w-px py-1.5 pr-2 align-top whitespace-nowrap ${border}`}>
          <button
            type="button"
            onClick={quoteToggle}
            aria-expanded={open}
            title="공고서 문장 보기"
            className="cursor-pointer text-[12px] text-faint hover:text-brand-navy"
          >
            원문 <span aria-hidden>{open ? "▴" : "▾"}</span>
            <span className="sr-only"> 공고서 문장 {open ? "접기" : "보기"}</span>
          </button>
        </td>
      )}
    </tr>
  );
}

/**
 * 조건 표. 한 조건이 한 줄이다. 공고 상세 전체 화면과 목록 옆 공고 상세가 함께 쓴다.
 * 조달청 값과 AI가 읽은 값이 같으면 한 번만 적는다. 다르면 둘 다 출처 표시와 함께 적고 알린다.
 * 같은지 판정하지 못한 조건은 한쪽을 크게, 다른 쪽을 작은 글씨로 적는다.
 * 조달청에 등록된 제한이 없는 칸(지역 제한, 인허가)은 '제한 없음'으로 단정하지 않고 공고서를 확인하라고 적는다.
 * 값이 없는 조건은 맨 아래에 이름만 모아 접어 둔다. emptyLabel 은 그 단추에 적는 말이다.
 * compact 는 좁은 자리(목록 옆 공고 상세)용이다. 글씨와 이름 칸이 조금 작고 묶음 설명을 뺀다.
 */
export function ConditionsTable({ groups, emptyLabel, compact = false }: { groups: ConditionGroup[]; emptyLabel: string; compact?: boolean }) {
  const [emptyOpen, setEmptyOpen] = useState(false);
  const isEmpty = (cell: ConditionCell) => !cell.official && !cell.read && !cell.officialEmpty;
  const shown = groups.map((group) => ({ ...group, cells: group.cells.filter((cell) => !isEmpty(cell)) })).filter((group) => group.cells.length > 0);
  const empty = groups.flatMap((group) => group.cells.filter(isEmpty));

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {shown.map((group) => (
        <div key={group.key}>
          {compact ? (
            <div className="mb-1 text-[12.5px] font-bold text-ink">{group.label}</div>
          ) : (
            <h3 className="mb-1 flex flex-wrap items-baseline gap-2 text-[13.5px] font-extrabold text-ink">
              {group.label}
              <span className="text-[12px] font-normal text-muted">{group.note}</span>
            </h3>
          )}
          <div className="overflow-hidden rounded-lg border border-line">
            <table className={`w-full border-collapse ${compact ? "text-[13px]" : "text-[13.5px]"}`}>
              <tbody>
                {group.cells.map((cell, index) => (
                  <Row key={cell.key} cell={cell} last={index === group.cells.length - 1} compact={compact} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {empty.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setEmptyOpen((value) => !value)}
            aria-expanded={emptyOpen}
            className="cursor-pointer rounded-full border border-line bg-canvas px-3 py-1 text-[12.5px] font-bold text-brand-navy hover:border-brand-navy/40"
          >
            {emptyLabel} {empty.length}개 {emptyOpen ? "접기" : "보기"}
          </button>
          {emptyOpen && <p className="mt-1.5 text-[12.5px] text-muted">{empty.map((cell) => cell.label).join(" · ")}</p>}
        </div>
      )}
    </div>
  );
}

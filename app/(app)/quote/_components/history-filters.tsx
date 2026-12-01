"use client";

// 이력관리의 검색 블록. 통합 검색, 접수일 기간, 출처, 진행 단계 버튼만 둔다.
// 항목별 필터는 목록 표의 머리글(ColumnFilterButton)에 있다.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonClass } from "./fields";
import { LONG_WAIT_DAYS, SOURCE_LABEL, STAGES, filtersToQuery, type Filters, type StageCounts } from "../_lib/history";

const controlClass =
  "h-10 min-w-0 rounded-lg border px-2.5 text-[13px] focus-visible:outline-3 focus-visible:outline-brand-sky";
/** 조건이 걸린 칸은 눈에 띄게 한다. */
export const stateClass = (active: boolean) =>
  active ? "border-brand-navy bg-brand-sky-pale font-bold text-brand-navy" : "border-line bg-white text-ink";

/** 조건을 주소로 바꾼다. 조건이 바뀌면 첫 페이지로 가고, 한 페이지에 보는 건수는 유지한다. */
export function historyHref(filters: Filters, size: number): string {
  const query = filtersToQuery(filters);
  if (size !== 10) query.set("size", String(size));
  return query.size ? `/quote/history?${query}` : "/quote/history";
}

/** 단계마다 다른 색. 흰 바탕에 위쪽 띠와 글자색으로만 구분한다. */
const STAGE_TONE = {
  toQuote: { border: "border-t-[#e0a100]", active: "border-[#e0a100] bg-[#fffaf0]", text: "text-[#8a5a00]", badge: "bg-[#c88a00]" },
  toOrder: { border: "border-t-brand-sky", active: "border-brand-sky bg-brand-sky-pale", text: "text-[#0b6f9f]", badge: "bg-brand-sky" },
  ordered: { border: "border-t-[#2e9d5b]", active: "border-[#2e9d5b] bg-[#f1fbf4]", text: "text-[#1f7a43]", badge: "bg-[#2e9d5b]" },
} as const;

export function HistoryFilters({ filters, counts, size }: { filters: Filters; counts: StageCounts; size: number }) {
  const router = useRouter();
  const [values, setValues] = useState(filters);
  const [pending, startSearch] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // 머리글 필터나 뒤로 가기처럼 이 칸 밖에서 조건이 바뀌면 칸도 맞춘다.
  // 입력하는 동안 늦게 도착한 결과가 글자를 되돌리지 않게, 직접 보낸 조건은 구분한다.
  const incoming = historyHref(filters, size);
  const [seen, setSeen] = useState(incoming);
  const [sent, setSent] = useState([incoming]);
  if (incoming !== seen) {
    setSeen(incoming);
    if (incoming === sent[sent.length - 1]) setSent([incoming]);
    else if (!sent.includes(incoming)) {
      setValues(filters);
      setSent([incoming]);
    }
  }

  function search(next: Filters) {
    clearTimeout(timer.current);
    const href = historyHref(next, size);
    setSent((list) => [...list, href]);
    startSearch(() => router.replace(href, { scroll: false }));
  }

  function change(next: Filters, wait = 0) {
    setValues(next);
    clearTimeout(timer.current);
    if (wait) timer.current = setTimeout(() => search(next), wait);
    else search(next);
  }

  const date = (key: "from" | "to", name: string) => (
    <input
      type="date"
      aria-label={name}
      className={`${controlClass} w-[118px] ${stateClass(Boolean(values[key]))}`}
      value={values[key] ?? ""}
      onChange={(e) => change({ ...values, [key]: e.target.value })}
    />
  );

  const status = values.columns.status;
  const empty = historyHref(values, size) === historyHref({ columns: {} }, size);

  return (
    <>
      {/* 진행 단계 카드. 이 화면에서 가장 먼저 보는 숫자라 크게 둔다. 누르면 그 단계만, 다시 누르면 전체를 본다. */}
      <div role="group" aria-label="진행 단계" className="mb-3 grid grid-cols-1 gap-3 min-[560px]:grid-cols-3">
        {STAGES.map((stage) => {
          const active = !status?.text && status?.only?.length === 1 && status.only[0] === stage.label;
          const tone = STAGE_TONE[stage.key];
          return (
            <button
              key={stage.key}
              type="button"
              aria-pressed={active}
              title={active ? "다시 누르면 모든 단계를 봅니다" : `${stage.note}만 봅니다`}
              className={`flex cursor-pointer flex-col items-start rounded-xl border-2 border-t-[6px] bg-white px-4 py-2.5 text-left transition-shadow hover:shadow-md focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${tone.border} ${
                active ? `${tone.active} shadow-md` : "border-x-line border-b-line"
              }`}
              onClick={() => {
                const columns = { ...values.columns };
                if (active) delete columns.status;
                else columns.status = { only: [stage.label] };
                change({ ...values, columns });
              }}
            >
              <span className="flex w-full items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className={`flex items-center gap-1.5 text-[16px] font-extrabold ${tone.text}`}>
                    {stage.label}
                    {active && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${tone.badge}`}>보는 중</span>}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-muted">{stage.note}</span>
                </span>
                <span className="flex-none text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
                  {counts[stage.key].toLocaleString("ko-KR")}
                  <span className="ml-0.5 text-[14px] font-bold text-muted">건</span>
                </span>
              </span>
              {stage.key === "toOrder" && counts.longWait > 0 && (
                <span className="mt-1 rounded border border-[#e0a100] bg-[#fff7e0] px-1.5 text-[11.5px] leading-[18px] font-bold text-[#7a5200]">
                  {LONG_WAIT_DAYS}일 넘게 기다리는 접수 {counts.longWait.toLocaleString("ko-KR")}건
                </span>
              )}
            </button>
          );
        })}
      </div>

    <form
      role="search"
      aria-busy={pending}
      className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        search(values);
      }}
    >
      {/* 맨 왼쪽의 돋보기로 검색창임을 바로 알 수 있게 한다. */}
      <span className="relative flex min-w-0 flex-[1_1_200px]">
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[15px]">
          🔍
        </span>
        <input
          type="search"
          aria-label="통합 검색"
          className={`${controlClass} w-full pl-9 ${stateClass(Boolean(values.q))}`}
          placeholder="견적번호, 아파트명, 전화번호, 주소, 품목, 담당자 등 아무 말이나 검색"
          value={values.q ?? ""}
          onChange={(e) => change({ ...values, q: e.target.value }, 300)}
        />
      </span>
      <span className="flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap text-muted">
        접수일
        {date("from", "접수일 시작")}~{date("to", "접수일 끝")}
      </span>
      <select
        aria-label="출처"
        className={`${controlClass} ${stateClass(Boolean(values.source))}`}
        value={values.source ?? ""}
        onChange={(e) => change({ ...values, source: (e.target.value || undefined) as Filters["source"] })}
      >
        <option value="">출처 전체</option>
        {Object.entries(SOURCE_LABEL).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={buttonClass}
        disabled={empty}
        title="검색어와 머리글 필터, 정렬을 모두 지웁니다"
        onClick={() => change({ columns: {} })}
      >
        {pending ? "검색 중" : "초기화"}
      </button>
    </form>
    </>
  );
}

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
  toQuote: {
    icon: "bg-[#fff1d6] text-[#d98200]",
    number: "text-[#b76b00]",
    active: "border-[#f0b24a] bg-[#fffaf0] ring-2 ring-[#f0b24a]/40",
  },
  toOrder: {
    icon: "bg-[#e3eeff] text-[#2f6fe4]",
    number: "text-[#2557b8]",
    active: "border-[#7fa8f2] bg-[#f5f9ff] ring-2 ring-[#7fa8f2]/40",
  },
  ordered: {
    icon: "bg-[#dff5ea] text-[#1e9e68]",
    number: "text-[#157a50]",
    active: "border-[#6ccb9e] bg-[#f3fbf7] ring-2 ring-[#6ccb9e]/40",
  },
} as const;

/** 단계 카드의 아이콘 */
function StageIcon({ stage }: { stage: keyof typeof STAGE_TONE }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, className: "size-6" };
  if (stage === "toQuote")
    return (
      <svg {...common} aria-hidden>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
    );
  if (stage === "toOrder")
    return (
      <svg {...common} aria-hidden>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </svg>
    );
  return (
    <svg {...common} aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12.3 2.4 2.4 4.6-5" />
    </svg>
  );
}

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
              title={active ? "다시 누르면 모든 단계를 봅니다" : `${stage.label}만 봅니다`}
              className={`flex cursor-pointer items-center gap-4 rounded-2xl border px-5 py-3.5 text-left shadow-[0_1px_2px_rgba(20,40,80,0.04)] transition hover:-translate-y-px hover:shadow-[0_6px_16px_rgba(20,40,80,0.08)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
                active ? tone.active : "border-line bg-white"
              }`}
              onClick={() => {
                const columns = { ...values.columns };
                if (active) delete columns.status;
                else columns.status = { only: [stage.label] };
                change({ ...values, columns });
              }}
            >
              <span className={`flex size-12 flex-none items-center justify-center rounded-2xl ${tone.icon}`}>
                <StageIcon stage={stage.key} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold text-muted">{stage.label}</span>
                <span className="mt-0.5 flex items-baseline gap-1">
                  <strong className={`text-[30px] leading-none font-extrabold tracking-[-0.03em] tabular-nums ${tone.number}`}>
                    {counts[stage.key].toLocaleString("ko-KR")}
                  </strong>
                  <span className="text-[13px] font-semibold text-faint">건</span>
                </span>
              </span>
              {stage.key === "toOrder" && counts.longWait > 0 && (
                <span
                  title={`발주를 ${LONG_WAIT_DAYS}일 넘게 기다리는 접수`}
                  className="flex-none rounded-full bg-[#fff1d6] px-2.5 py-1 text-[12px] font-bold whitespace-nowrap text-[#b76b00]"
                >
                  {LONG_WAIT_DAYS}일+ {counts.longWait.toLocaleString("ko-KR")}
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
          placeholder="견적번호, 아파트명, 전화번호, 주소, 품목, 담당자"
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

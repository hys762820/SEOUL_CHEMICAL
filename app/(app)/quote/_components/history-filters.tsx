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

/** 단계 색. 카드마다 옅은 바탕, 테두리, 동그란 아이콘, 숫자 글자색을 다르게 해 한눈에 구분한다. */
const STAGE_TONE = {
  toQuote: { color: "#f0a020", bg: "#fff7e8", border: "#f7dca6", ink: "#8a5a00" },
  toOrder: { color: "#3b7ddd", bg: "#eef4ff", border: "#c9daf6", ink: "#1f4f9a" },
  ordered: { color: "#22a06b", bg: "#eaf8f1", border: "#bfe6d2", ink: "#13683f" },
} as const;

/** 단계 아이콘: 견적 대기는 문서, 발주 대기는 시계, 발주 확정은 체크 */
function StageIcon({ stage }: { stage: keyof typeof STAGE_TONE }) {
  const paths = {
    toQuote: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
    toOrder: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2",
    ordered: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l2.8 2.8L16.5 9.5",
  };
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[stage]} />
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
      {/* 진행 단계 카드 세 장. 단계마다 색이 다르다. 누르면 그 단계만, 다시 누르면 전체를 본다. 막대는 전체 중 그 단계의 몫이다. */}
      <div role="group" aria-label="진행 단계" className="mb-3 grid grid-cols-1 gap-3 min-[560px]:grid-cols-3">
        {STAGES.map((stage) => {
          const active = !status?.text && status?.only?.length === 1 && status.only[0] === stage.label;
          const anyActive = !status?.text && status?.only?.length === 1;
          const tone = STAGE_TONE[stage.key];
          const total = counts.toQuote + counts.toOrder + counts.ordered;
          const share = total > 0 ? Math.round((counts[stage.key] / total) * 100) : 0;
          return (
            <button
              key={stage.key}
              type="button"
              aria-pressed={active}
              title={active ? "다시 누르면 모든 단계를 봅니다" : `${stage.label}만 봅니다`}
              className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
                active ? "shadow-[0_6px_18px_rgba(20,40,80,0.12)]" : anyActive ? "opacity-55 hover:opacity-100" : "hover:-translate-y-px hover:shadow-[0_4px_14px_rgba(20,40,80,0.08)]"
              }`}
              style={{ background: tone.bg, borderColor: active ? tone.color : tone.border }}
              onClick={() => {
                const columns = { ...values.columns };
                if (active) delete columns.status;
                else columns.status = { only: [stage.label] };
                change({ ...values, columns });
              }}
            >
              <span className="flex size-12 flex-none items-center justify-center rounded-full" style={{ background: tone.color }}>
                <StageIcon stage={stage.key} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-[14px] font-bold" style={{ color: tone.ink }}>
                    {stage.label}
                  </span>
                  {stage.key === "toOrder" && counts.longWait > 0 && (
                    <span
                      title={`발주를 ${LONG_WAIT_DAYS}일 넘게 기다리는 접수`}
                      className="rounded-full bg-[#fff1d6] px-2 py-0.5 text-[11.5px] font-bold whitespace-nowrap text-[#a86a00]"
                    >
                      {LONG_WAIT_DAYS}일+ {counts.longWait.toLocaleString("ko-KR")}
                    </span>
                  )}
                  <span className="ml-auto text-[12.5px] font-bold tabular-nums" style={{ color: tone.ink }}>
                    {share}%
                  </span>
                </span>
                <span className="mt-0.5 flex items-baseline gap-1">
                  <strong className="text-[28px] leading-tight font-extrabold tracking-[-0.03em] tabular-nums" style={{ color: tone.ink }}>
                    {counts[stage.key].toLocaleString("ko-KR")}
                  </strong>
                  <span className="text-[13px] font-semibold" style={{ color: tone.ink }}>
                    건
                  </span>
                </span>
                <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/80">
                  <span className="block h-full rounded-full" style={{ width: `${share}%`, background: tone.color }} />
                </span>
              </span>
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

"use client";

// 이력관리의 검색 블록. 통합 검색, 접수일 기간, 출처, 진행 단계 버튼만 둔다.
// 항목별 필터는 목록 표의 머리글(ColumnFilterButton)에 있다.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonClass, primaryButtonClass, secondaryButtonClass } from "./fields";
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

/** 단계 색. 규제 화면의 요약 카드처럼 흰 카드 위쪽 띠로 단계를 구분한다. 접수 상세의 단계 표시도 같은 색을 쓴다. */
export const STAGE_TONE = {
  // 신호등 톤을 채도를 낮춰 차분하게: 머스터드(기다림) · 스틸 블루(진행) · 올리브(완료). 숫자는 같은 계열의 짙은 색.
  toQuote: { color: "#e0a73a", soft: "#fbf1dc", ink: "#8a5f0e" },
  toOrder: { color: "#4f7cb8", soft: "#e8eff8", ink: "#2c4f80" },
  ordered: { color: "#5e9e6e", soft: "#e7f2ea", ink: "#356843" },
} as const;

/** 오늘(YYYY-MM-DD) 기준으로 기간 빠른 선택 값을 만든다. */
function presetRange(key: string, today: string): { from: string; to: string } | null {
  const [y, m] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const monthStart = (year: number, month: number) => {
    // month 가 0 이하이면 지난해로 넘어간다.
    const date = new Date(Date.UTC(year, month - 1, 1));
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-01`;
  };
  if (key === "month") return { from: monthStart(y, m), to: today };
  if (key === "3months") return { from: monthStart(y, m - 2), to: today };
  if (/^\d{4}$/.test(key)) return { from: `${key}-01-01`, to: `${key}-12-31` };
  return null;
}

export function HistoryFilters({
  filters,
  counts,
  size,
  years,
  today,
}: {
  filters: Filters;
  counts: StageCounts;
  size: number;
  /** 이력이 있는 연도(최근 것부터) */
  years: string[];
  /** 서울 기준 오늘(YYYY-MM-DD) */
  today: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState(filters);
  /** 고르는 중인 접수일 기간. '조회'를 눌러야 목록에 반영한다. */
  const [range, setRange] = useState({ from: filters.from ?? "", to: filters.to ?? "" });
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
      setRange({ from: filters.from ?? "", to: filters.to ?? "" });
      setSent([incoming]);
    }
  }

  function search(next: Filters) {
    clearTimeout(timer.current);
    const href = historyHref(next, size);
    setSent((list) => [...list, href]);
    startSearch(() => router.replace(href, { scroll: false }));
  }

  /** 검색어·출처·단계는 바로 반영한다. 기간은 지금 적용된 값(values)을 그대로 쓴다. */
  function change(next: Filters, wait = 0) {
    setValues(next);
    clearTimeout(timer.current);
    if (wait) timer.current = setTimeout(() => search(next), wait);
    else search(next);
  }

  /** '조회': 고른 기간까지 반영한다. 시작이 끝보다 늦으면 서로 바꾼다. */
  function applyRange() {
    let { from, to } = range;
    if (from && to && from > to) [from, to] = [to, from];
    setRange({ from, to });
    change({ ...values, from: from || undefined, to: to || undefined });
  }

  const rangeChanged = range.from !== (values.from ?? "") || range.to !== (values.to ?? "");
  const presetKey = years.find((y) => range.from === `${y}-01-01` && range.to === `${y}-12-31`) ?? "";

  const date = (key: "from" | "to", name: string) => (
    <input
      type="date"
      aria-label={name}
      className={`${controlClass} w-[132px] ${stateClass(Boolean(range[key]))}`}
      value={range[key]}
      onChange={(e) => setRange({ ...range, [key]: e.target.value })}
    />
  );

  const status = values.columns.status;
  const empty = historyHref(values, size) === historyHref({ columns: {} }, size) && !range.from && !range.to;
  const total = counts.toQuote + counts.toOrder + counts.ordered;

  return (
    <>
      {/* 진행 단계 카드 세 장. 규제 화면의 요약 카드와 같은 모양(흰 카드 + 위쪽 색 띠)이고 단계마다 색만 다르다.
          높이는 규제 카드보다 낮게 한다. 누르면 그 단계만, 다시 누르면 전체를 본다. */}
      <div role="group" aria-label="진행 단계" className="mb-3 grid grid-cols-1 gap-3 min-[560px]:grid-cols-3">
        {STAGES.map((stage) => {
          const active = !status?.text && status?.only?.length === 1 && status.only[0] === stage.label;
          const tone = STAGE_TONE[stage.key];
          const count = counts[stage.key];
          const share = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <button
              key={stage.key}
              type="button"
              aria-pressed={active}
              title={active ? "다시 누르면 모든 단계를 봅니다" : `${stage.label}만 봅니다`}
              className="cursor-pointer overflow-hidden rounded-xl border border-line bg-white text-left transition-[border-color,box-shadow] hover:border-[var(--tone)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
              style={
                {
                  "--tone": tone.color,
                  borderColor: active ? tone.color : undefined,
                  boxShadow: active ? `0 0 0 3px ${tone.soft}` : undefined,
                } as React.CSSProperties
              }
              onClick={() => {
                const columns = { ...values.columns };
                if (active) delete columns.status;
                else columns.status = { only: [stage.label] };
                change({ ...values, columns });
              }}
            >
              <span aria-hidden className="block h-1.5" style={{ background: count > 0 ? tone.color : tone.soft }} />
              <span className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[15px] leading-tight font-extrabold text-ink">{stage.label}</span>
                    {stage.key === "toOrder" && counts.longWait > 0 && (
                      <span
                        title={`발주를 ${LONG_WAIT_DAYS}일 넘게 기다리는 접수`}
                        className="rounded-full px-1.5 text-[11px] leading-[18px] font-bold whitespace-nowrap"
                        style={{ background: STAGE_TONE.toQuote.soft, color: STAGE_TONE.toQuote.ink }}
                      >
                        {LONG_WAIT_DAYS}일+ {counts.longWait.toLocaleString("ko-KR")}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <span className="block text-[24px] leading-none font-extrabold tracking-[-0.03em] tabular-nums" style={{ color: tone.ink }}>
                    {count.toLocaleString("ko-KR")}
                    <span className="ml-0.5 text-[14px] font-bold tracking-normal">건</span>
                  </span>
                  <span className="mt-1 block text-[11.5px] font-semibold text-faint tabular-nums">전체의 {share}%</span>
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
          applyRange();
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
        {/* 접수일 기간. 연도·빠른 선택이나 달력으로 고른 뒤 '조회'를 눌러야 반영한다. */}
        <span className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap text-muted">
          접수일
          <select
            aria-label="접수일 빠르게 고르기"
            className={`${controlClass} w-[104px] ${stateClass(false)}`}
            value={presetKey}
            onChange={(e) => {
              const next = presetRange(e.target.value, today);
              if (next) setRange(next);
            }}
          >
            <option value="">기간 선택</option>
            <option value="month">이번 달</option>
            <option value="3months">최근 3개월</option>
            <optgroup label="연도">
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}년
                </option>
              ))}
            </optgroup>
          </select>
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
          type="submit"
          className={rangeChanged ? primaryButtonClass : secondaryButtonClass}
          title={rangeChanged ? "고른 기간으로 목록을 봅니다" : "지금 조건으로 다시 봅니다"}
        >
          {pending ? "조회 중" : "조회"}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={empty}
          title="검색어, 기간, 머리글 필터, 정렬을 모두 지웁니다"
          onClick={() => {
            setRange({ from: "", to: "" });
            change({ columns: {} });
          }}
        >
          초기화
        </button>
      </form>
    </>
  );
}

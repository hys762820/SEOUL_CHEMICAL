"use client";

// 이력관리의 검색 블록. 통합 검색, 접수일 기간(빠른 선택 1주·1달·3달·1년·전체, 기본 1달), 출처, 진행 단계 버튼만 둔다.
// 항목별 필터는 목록 표의 머리글(ColumnFilterButton)에 있다.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { DateInput } from "./date-input";
import { smallButtonClass, smallPrimaryButtonClass, smallSecondaryButtonClass } from "./fields";
import {
  DEFAULT_PERIOD,
  LONG_WAIT_DAYS,
  PERIODS,
  SOURCE_LABEL,
  STAGES,
  STALE_QUOTE_DAYS,
  filtersToQuery,
  periodRange,
  type Filters,
  type StageCounts,
} from "../_lib/history";

// 검색 블록은 얇게(높이 32px, 화면이 1.1배라 실제로는 35px). 2026-12-05 담당자 요청.
const controlClass =
  "h-8 min-w-0 rounded-lg border px-2.5 text-body focus-visible:outline-3 focus-visible:outline-brand-sky";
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

/** 연도를 고르면 그해 1월 1일 ~ 12월 31일 */
function presetRange(key: string): { from: string; to: string } | null {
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

  /** '조회': 고른 기간까지 반영한다. 시작이 끝보다 늦으면 서로 바꾼다. 날짜를 모두 비우면 '전체'. */
  function applyRange() {
    let { from, to } = range;
    if (from && to && from > to) [from, to] = [to, from];
    setRange({ from, to });
    if (!from && !to) change({ ...values, period: "all", from: undefined, to: undefined });
    else change({ ...values, period: undefined, from: from || undefined, to: to || undefined });
  }


  const rangeChanged = range.from !== (values.from ?? "") || range.to !== (values.to ?? "");
  const presetKey = years.find((y) => range.from === `${y}-01-01` && range.to === `${y}-12-31`) ?? "";

  const date = (key: "from" | "to", name: string) => (
    <DateInput
      label={name}
      className={`${controlClass} w-[132px] pr-1.5 ${stateClass(Boolean(range[key]))}`}
      value={range[key]}
      onChange={(v) => setRange({ ...range, [key]: v })}
    />
  );

  const status = values.columns.status;
  // 처음 상태(기본 기간 1달, 다른 조건 없음)면 '초기화'를 막는다.
  const empty = historyHref(values, size) === historyHref({ columns: {}, period: DEFAULT_PERIOD }, size) && values.period === DEFAULT_PERIOD && !rangeChanged;
  const total = counts.toQuote + counts.toOrder + counts.ordered;
  /** 카드 아래 작은 글씨의 기준: '최근 1달의' · '전체의' · '기간 내' */
  const basis = values.period
    ? values.period === "all"
      ? "전체의"
      : `최근 ${PERIODS.find((p) => p.key === values.period)?.label}의`
    : "기간 내";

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
              className="cursor-pointer overflow-hidden rounded-card shadow-card border border-t-4 border-line bg-white text-left transition-[border-color,box-shadow] hover:border-[var(--tone)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
              style={
                {
                  "--tone": tone.color,
                  borderColor: active ? tone.color : undefined,
                  // UI 통일 2단계: 강조 띠 = 카드 위쪽 테두리 4px(예전 안쪽 6px 막대, 색 그대로). borderColor 뒤에 둬서 고른 카드에서도 띠 색 유지
                  borderTopColor: count > 0 ? tone.color : tone.soft,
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
              <span className="flex items-center gap-3 px-4 pt-[17px] pb-3.5">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-body leading-tight font-bold text-ink">{stage.label}</span>
                    {stage.key === "toQuote" && counts.staleQuote > 0 && (
                      <span
                        title={`접수일부터 ${STALE_QUOTE_DAYS}일 넘은 견적 대기 ${counts.staleQuote.toLocaleString("ko-KR")}건은 사실상 끝난 접수로 보고 카드에서 뺐습니다. 목록에는 그대로 있습니다.`}
                        className="rounded-full bg-[#f1f3f7] px-1.5 text-tag leading-[18px] font-semibold whitespace-nowrap text-faint"
                      >
                        {STALE_QUOTE_DAYS}일 지난 {counts.staleQuote.toLocaleString("ko-KR")}건 제외
                      </span>
                    )}
                    {stage.key === "toOrder" && counts.longWait > 0 && (
                      <span
                        title={`발주를 ${LONG_WAIT_DAYS}일 넘게 기다리는 접수`}
                        className="rounded-full px-1.5 text-tag leading-[18px] font-bold whitespace-nowrap"
                        style={{ background: STAGE_TONE.toQuote.soft, color: STAGE_TONE.toQuote.ink }}
                      >
                        {LONG_WAIT_DAYS}일+ {counts.longWait.toLocaleString("ko-KR")}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <span className="block text-num leading-none font-bold tracking-[-0.03em] tabular-nums" style={{ color: tone.ink }}>
                    {count.toLocaleString("ko-KR")}
                    <span className="ml-0.5 text-body font-bold tracking-normal">건</span>
                  </span>
                  <span className="mt-1 block text-sub font-semibold text-faint tabular-nums">
                    {basis} {share}%
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <form
        role="search"
        aria-busy={pending}
        className="mb-3 flex flex-wrap items-center gap-2 rounded-card shadow-card border border-line bg-white px-3 py-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          applyRange();
        }}
      >
        {/* 맨 왼쪽의 돋보기로 검색창임을 바로 알 수 있게 한다. */}
        <span className="relative flex min-w-0 flex-[1_1_200px]">
          {/* 회색 선 돋보기(이모지 대신, 2026-12-05 담당자 요청) */}
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            aria-label="통합 검색"
            className={`${controlClass} w-full pl-9 ${stateClass(Boolean(values.q))}`}
            placeholder="견적번호, 거래처명, 전화번호, 주소, 품목, 담당자"
            value={values.q ?? ""}
            onChange={(e) => change({ ...values, q: e.target.value }, 300)}
          />
        </span>
        {/* 접수일 기간을 직접 고르는 칸. 연도나 달력으로 고른 뒤 '조회'를 눌러야 반영한다. 빠른 선택(1주~전체)은 단계 카드 위 줄에 있다. */}
        <span className="flex flex-wrap items-center gap-1.5 text-sub font-semibold whitespace-nowrap text-muted">
          접수일
          <select
            aria-label="접수일 빠르게 고르기"
            className={`${controlClass} w-[104px] ${stateClass(false)}`}
            value={presetKey}
            onChange={(e) => {
              const next = presetRange(e.target.value);
              if (next) setRange(next);
            }}
          >
            <option value="">연도</option>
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
          className={rangeChanged ? smallPrimaryButtonClass : smallSecondaryButtonClass}
          title={rangeChanged ? "고른 기간으로 목록을 봅니다" : "지금 조건으로 다시 봅니다"}
        >
          {pending ? "조회 중" : "조회"}
        </button>
        <button
          type="button"
          className={smallButtonClass}
          disabled={empty}
          title="검색어, 머리글 필터, 정렬을 지우고 기간을 최근 1달로 되돌립니다"
          onClick={() => {
            const next = periodRange(DEFAULT_PERIOD, today);
            setRange({ from: next.from ?? "", to: next.to ?? "" });
            change({ columns: {}, period: DEFAULT_PERIOD, from: next.from, to: next.to });
          }}
        >
          초기화
        </button>
      </form>
    </>
  );
}

/**
 * 기간 빠른 선택(1주 · 1달 · 전체). '이력관리' 제목 바로 옆의 작은 알약 버튼 한 벌. 누르면 바로 목록·카드에 반영한다.
 * 직접 고른 날짜(검색 블록의 달력)로 보고 있으면 아무것도 켜지지 않는다.
 */
export function PeriodSwitch({ filters, size, today }: { filters: Filters; size: number; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label="접수일 기간" aria-busy={pending} className="inline-flex items-center rounded-full border border-line bg-white p-0.5">
      {PERIODS.map((p) => {
        const on = filters.period === p.key;
        return (
          <button
            key={p.key}
            type="button"
            aria-pressed={on}
            title={p.key === "all" ? "모든 접수를 봅니다" : `최근 ${p.label} 접수를 봅니다`}
            className={`h-6 cursor-pointer rounded-full px-2.5 text-sub transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-sky ${
              on ? "bg-brand-navy font-bold text-white" : "font-semibold text-muted hover:text-brand-navy"
            }`}
            onClick={() => {
              const range = periodRange(p.key, today);
              start(() => router.replace(historyHref({ ...filters, period: p.key, from: range.from, to: range.to }, size), { scroll: false }));
            }}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}

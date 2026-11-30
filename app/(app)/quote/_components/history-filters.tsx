"use client";

// 접수 이력의 검색 칸. 고르거나 입력하면 바로 결과가 바뀐다.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SOURCE_LABEL, readFilters, type FilterOptions, type Filters } from "../_lib/history";

const controlClass =
  "h-8 min-w-0 rounded-md border px-2 text-[12.5px] focus-visible:outline-3 focus-visible:outline-brand-sky";
/** 조건이 걸린 칸은 눈에 띄게 한다. */
const stateClass = (active: boolean) => (active ? "border-brand-navy bg-brand-sky-pale font-bold text-brand-navy" : "border-line bg-white text-ink");

const queryOf = (values: Filters) => new URLSearchParams(readFilters(values) as Record<string, string>).toString();

export function HistoryFilters({ filters, options }: { filters: Filters; options: FilterOptions }) {
  const router = useRouter();
  const [values, setValues] = useState(filters);
  /** 좁은 화면에서는 고르는 칸을 접어 둔다. */
  const [more, setMore] = useState(false);
  const [pending, startSearch] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // 메뉴 이동이나 뒤로 가기처럼 이 칸 밖에서 조건이 바뀌면 칸도 맞춘다.
  // 입력하는 동안 늦게 도착한 결과가 글자를 되돌리지 않게, 직접 보낸 조건은 구분한다.
  const incoming = queryOf(filters);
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
    const query = queryOf(next);
    setSent((list) => [...list, query]);
    startSearch(() => router.replace(query ? `/quote/history?${query}` : "/quote/history", { scroll: false }));
  }

  function change(key: keyof Filters, value: string, wait = 0) {
    const next = { ...values, [key]: value };
    setValues(next);
    clearTimeout(timer.current);
    if (wait) timer.current = setTimeout(() => search(next), wait);
    else search(next);
  }

  const select = (key: keyof Filters, name: string, choices: (string | [string, string])[]) => (
    <select
      aria-label={name}
      className={`${controlClass} ${stateClass(Boolean(values[key]))}`}
      value={values[key] ?? ""}
      onChange={(e) => change(key, e.target.value)}
    >
      <option value="">{name} 전체</option>
      {choices.map((choice) => {
        const [value, label] = typeof choice === "string" ? [choice, choice] : choice;
        return (
          <option key={value} value={value}>
            {label}
          </option>
        );
      })}
    </select>
  );

  const date = (key: "from" | "to", name: string) => (
    <input
      type="date"
      aria-label={name}
      className={`${controlClass} w-[104px] flex-1 ${stateClass(Boolean(values[key]))}`}
      value={values[key] ?? ""}
      onChange={(e) => change(key, e.target.value)}
    />
  );

  const chosen = Object.keys(readFilters(values)).filter((key) => !["q", "from", "to"].includes(key)).length;

  return (
    <form
      role="search"
      aria-busy={pending}
      className="@container mb-3 rounded-xl border border-line bg-white p-3"
      onSubmit={(e) => {
        e.preventDefault();
        search(values);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="통합 검색"
          className={`${controlClass} flex-[2_1_170px] ${stateClass(false)}`}
          placeholder="견적번호, 아파트명, 전화번호, 주소, 품목, 담당자 등 아무 말이나 검색"
          value={values.q ?? ""}
          onChange={(e) => change("q", e.target.value, 300)}
        />
        <span className="flex flex-[1_1_270px] items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap text-muted">
          접수일
          {date("from", "접수일 시작")}~{date("to", "접수일 끝")}
        </span>
        {/* 결과가 늦게 와도 검색이 되고 있다는 것을 알 수 있게 한다. */}
        <span aria-live="polite" className="w-12 text-center text-[12px] font-bold text-brand-sky">
          {pending && "검색 중"}
        </span>
        <button
          type="button"
          className={`${controlClass} cursor-pointer border-line bg-white px-3 font-semibold text-muted disabled:cursor-default disabled:opacity-50`}
          disabled={queryOf(values) === ""}
          onClick={() => {
            setValues({});
            search({});
          }}
        >
          초기화
        </button>
        <button
          type="button"
          aria-expanded={more}
          className={`${controlClass} cursor-pointer px-3 font-semibold @min-[600px]:hidden ${stateClass(chosen > 0)}`}
          onClick={() => setMore(!more)}
        >
          필터{chosen > 0 && ` ${chosen}`} {more ? "▲" : "▼"}
        </button>
      </div>
      <div className={`mt-2 grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-2 @min-[600px]:grid ${more ? "grid" : "hidden"}`}>
        {select("product", "품목", options.products)}
        {select("spec", "규격", options.specs)}
        {select("quoted", "발송", [["yes", "발송 체크"], ["no", "발송 안 함"]])}
        {select("ordered", "발주", [["yes", "발주 체크"], ["no", "발주 안 함"]])}
        {select("payment", "결제일", options.payments)}
        {select("contact", "담당자", options.contacts)}
        {select("region", "지역", options.regions)}
        {select("source", "출처", Object.entries(SOURCE_LABEL))}
      </div>
    </form>
  );
}

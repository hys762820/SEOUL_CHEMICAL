"use client";

// 기간 고르기(2026-12-13, 기간 고르기 통일 시안을 입찰에 먼저 적용). 규제·뉴스의 기간 단추와 같은 모양이다.
//   [이름표] [1개월][3개월]…[전체][기간 설정]
//   - 빠른 선택은 누르면 바로 그 주소로 간다. 켜진 단추는 남색 바탕 흰 글자. 높이 32px.
//   - [기간 설정]을 누르면 그 자리에서 상자: 시작일·종료일 + [적용]. Esc 또는 바깥을 누르면 닫힌다.
//   - 직접 고른 기간이면 단추가 남색이고 "12.01~12.10"(해가 다르면 "25.12.01~26.01.10")처럼 보인다. 옆 ✕ 는 기본 기간으로.
//   - 시작이 끝보다 늦으면 서로 바꿔 적용한다(화면도 같은 규칙으로 읽는다). 날짜를 모두 비우면 기본 기간.
//   - 날짜 칸은 2000~2099년(연도 4자리). 범위 밖이면 [적용]을 막고 한 줄 안내.
// 주소는 화면(page.tsx)이 만들어 넘긴다. 다른 메뉴 폴더 파일은 불러 쓰지 않는다.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

const DATE_MIN = "2000-01-01";
const DATE_MAX = "2099-12-31";
const outOfRange = (d: string) => d !== "" && (d < DATE_MIN || d > DATE_MAX);

const BTN = "flex h-8 cursor-pointer items-center px-3 text-body font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-sky";
const on = (active: boolean) => (active ? "bg-brand-navy text-white" : "bg-white text-ink hover:bg-canvas");

type Preset = { label: string; href: string; active: boolean };

/** 단추에 보이는 짧은 날짜. 두 날짜의 해가 같으면 "12.01", 다르면 "25.12.01" */
function rangeText(from: string, to: string): string {
  const sameYear = !from || !to || from.slice(0, 4) === to.slice(0, 4);
  const short = (d: string) => (sameYear ? d.slice(5) : d.slice(2)).replaceAll("-", ".");
  return `${from ? short(from) : "처음"}~${to ? short(to) : "오늘"}`;
}

export function PeriodPicker({
  label = "기간",
  presets,
  custom,
}: {
  label?: string;
  presets: Preset[];
  /** 직접 고르기. 없으면 빠른 선택만 둔다 */
  custom?: {
    /** 지금 적용된 날짜(없으면 "") */
    from: string;
    to: string;
    /** 날짜를 붙일 주소. 끝에 &from=&to= 를 붙인다 */
    applyHref: string;
    /** ✕ 와 날짜를 모두 비웠을 때 갈 주소(기본 기간) */
    resetHref: string;
  };
}) {
  const active = custom ? custom.from !== "" || custom.to !== "" : false;
  return (
    <div className="flex min-w-0 max-w-full items-center gap-2">
      <span className="text-sub font-semibold text-faint">{label}</span>
      <div role="group" aria-label={label} className="inline-flex min-w-0 flex-wrap rounded-lg border border-line bg-white">
        {presets.map((p, i) => (
          <Link
            key={p.label}
            href={p.href}
            scroll={false}
            prefetch={false}
            aria-current={p.active ? "true" : undefined}
            className={`${BTN} ${i === 0 ? "rounded-l-lg" : "border-l border-line"} ${!custom && i === presets.length - 1 ? "rounded-r-lg" : ""} ${on(p.active)}`}
          >
            {p.label}
          </Link>
        ))}
        {custom && <CustomButton custom={custom} active={active} />}
      </div>
    </div>
  );
}

function CustomButton({ custom, active }: { custom: NonNullable<Parameters<typeof PeriodPicker>[0]["custom"]>; active: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative flex">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        title={active ? `기간 ${custom.from || "처음"} ~ ${custom.to || "오늘"} (누르면 고치기)` : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`${BTN} border-l border-line tabular-nums ${active ? "" : "rounded-r-lg"} ${on(active)}`}
      >
        {active ? rangeText(custom.from, custom.to) : "기간 설정"}
      </button>
      {active && (
        <Link
          href={custom.resetHref}
          scroll={false}
          prefetch={false}
          aria-label="기간 풀기(기본 기간)"
          title="기간 풀기(기본 기간)"
          className="flex h-8 items-center rounded-r-lg border-l border-white/30 bg-brand-navy px-2 text-tag text-white hover:bg-brand-navy-hover focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          ✕
        </Link>
      )}
      {open && (
        <div id={id} role="dialog" aria-label="기간 설정" className="absolute top-10 right-0 z-30 w-[272px] rounded-lg border border-line bg-white p-3 shadow-md">
          <RangeForm
            from={custom.from}
            to={custom.to}
            onApply={(from, to) => {
              setOpen(false);
              if (!from && !to) router.push(custom.resetHref, { scroll: false });
              else router.push(`${custom.applyHref}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`, { scroll: false });
            }}
          />
        </div>
      )}
    </div>
  );
}

function RangeForm({ from: from0, to: to0, onApply }: { from: string; to: string; onApply: (from: string, to: string) => void }) {
  const [from, setFrom] = useState(from0);
  const [to, setTo] = useState(to0);
  const bad = outOfRange(from) || outOfRange(to);
  const field = "h-8 w-[154px] rounded-lg border border-line px-2";

  return (
    <form
      noValidate // 브라우저 기본 말풍선 대신 아래 한 줄 안내를 쓴다
      onSubmit={(e) => {
        e.preventDefault();
        if (bad) return;
        // 시작이 끝보다 늦으면 서로 바꾼다
        if (from && to && from > to) onApply(to, from);
        else onApply(from, to);
      }}
      className="text-body font-normal text-ink"
    >
      <label className="mb-2 flex items-center justify-between gap-2">
        <span>시작일</span>
        <input type="date" value={from} min={DATE_MIN} max={DATE_MAX} aria-invalid={outOfRange(from) || undefined} onChange={(e) => setFrom(e.target.value)} className={field} />
      </label>
      <label className="mb-2 flex items-center justify-between gap-2">
        <span>종료일</span>
        <input type="date" value={to} min={DATE_MIN} max={DATE_MAX} aria-invalid={outOfRange(to) || undefined} onChange={(e) => setTo(e.target.value)} className={field} />
      </label>
      <p className="mb-2 text-sub break-keep text-muted">시작일을 비우면 처음부터, 종료일을 비우면 오늘까지</p>
      {bad && (
        <p role="alert" className="mb-2 text-sub font-semibold text-red-700">
          2000년부터 2099년 사이 날짜를 넣어 주세요.
        </p>
      )}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={bad}
          className="h-8 cursor-pointer rounded-lg bg-brand-navy px-3.5 font-semibold text-white hover:bg-brand-navy-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          적용
        </button>
      </div>
    </form>
  );
}

"use client";

// 관세환율 네 칸 + 칸을 누르면 뜨는 팝업(2026-12-06 담당자 요청).
//   칸: 둥근 국기 · 통화 · 통화 이름, 오른쪽 큰 환율 · 지난주 대비(▲ 빨강 / ▼ 파랑, 원 · %). 마우스를 올리면 '추이 보기 ›'.
//   팝업: 이번 주 환율 · 적용 기간 · 지난주 대비, 최근 12주 추이 선 그림(점에 마우스를 올리면 그 주 값), 12주 최고 · 최저 · 평균,
//         '주별 값 보기'(누르면 팝업이 옆으로 넓어지며 오른쪽에 표), 관세청 화면 바로가기. Esc · 바깥 · 닫기 버튼으로 닫는다.
// 값은 서버(fx-strip.tsx)가 넘겨준 것만 쓴다.

import { useEffect, useMemo, useRef, useState } from "react";
import type { FxCode, FxRate, FxWeek } from "../_adapters/customs-fx/types";
import { formatDate, formatDateRange, formatDateWeekday } from "@/lib/shared/date-format";
import { Flag } from "./flags";
import { FX_BOARD, FX_CELL } from "./fx-layout";
import { CountUp } from "./motion";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

/** 통화 이름 */
const CURRENCY: Record<FxCode, string> = { USD: "미국 달러", CNY: "중국 위안", INR: "인도 루피", VND: "베트남 동" };

const UP = "text-[#d0352b]";
const DOWN = "text-[#1f5fbf]";

/** 1 통화당 원. 1원 아래(베트남 동 등)는 소수 넷째 자리까지. base = 자릿수를 정하는 값 */
function fmt(value: number, base: number = value): string {
  const digits = base < 1 ? 4 : 2;
  return value.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** "2026-11-29" → "11.29": 그래프 축 글자 전용(자리가 좁아 짧게 둔다, UI 통일 3단계 예외) */
const md = (d: string) => `${d.slice(5, 7)}.${d.slice(8, 10)}`;
/** 적용 시작일(일) → 그 주 토요일 */
const weekEnd = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);

function Change({ diff, pct, base, className = "" }: { diff: number | null; pct: number | null; base: number; className?: string }) {
  if (diff === null) return <span className={`text-faint ${className}`}>지난주 값 없음</span>;
  if (diff === 0) return <span className={`text-faint ${className}`}>변동 없음</span>;
  return (
    <span className={`${diff > 0 ? UP : DOWN} ${className}`}>
      {diff > 0 ? "▲" : "▼"} {fmt(Math.abs(diff), base)}
      <span className="ml-1 font-semibold opacity-80">({Math.abs(pct ?? 0).toFixed(1)}%)</span>
    </span>
  );
}

/** 국기: 각진 직사각형으로 국기 전체가 보이게(2026-12-08 담당자 요청: 동그라미 안에서 잘려 보임 → 모서리도 각지게). size 는 너비(높이는 2:3 비율) */
function RoundFlag({ code, size }: { code: FxCode; size: string }) {
  return (
    <span className={`flex ${size} flex-none overflow-hidden rounded-none shadow-[0_0_0_1px_rgba(31,42,97,0.12),0_1px_3px_rgba(31,42,97,0.12)] [&>svg]:h-auto [&>svg]:w-full [&>svg]:rounded-none [&>svg]:shadow-none`}>
      <Flag code={code} />
    </span>
  );
}

export function FxBoard({ rates, appliedFrom, isSample, history }: { rates: FxRate[]; appliedFrom: string | null; isSample: boolean; history: FxWeek[] | null }) {
  const [open, setOpen] = useState<FxCode | null>(null);
  const current = rates.find((r) => r.code === open) ?? null;
  return (
    <>
      <div className={FX_BOARD}>
        {rates.map((r, i) => {
          const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
          const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
          return (
            <button
              key={r.code}
              type="button"
              onClick={() => setOpen(r.code)}
              aria-haspopup="dialog"
              aria-label={`${CURRENCY[r.code]} 관세환율 자세히 보기`}
              className={`group home-reveal flex min-w-0 cursor-pointer items-center gap-2 rounded-lg px-3.5 py-1.5 text-left transition-colors duration-200 hover:bg-white hover:shadow-[0_1px_3px_rgba(16,24,64,0.08)] focus-visible:outline-2 focus-visible:outline-brand-sky ${FX_CELL}`}
              style={{ animationDelay: `${120 + i * 70}ms` }}
            >
              <RoundFlag code={r.code} size="w-[24px]" />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sub leading-tight font-semibold tracking-[0.06em] text-muted">
                  {r.code}
                  {isSample && <span className="rounded bg-[#f1f3f7] px-1 text-tag font-semibold tracking-normal text-faint">샘플</span>}
                </span>
                {/* 통화 이름 작은 글씨는 뺐다(2026-12-08 담당자 요청). 이름은 버튼 설명(aria-label)과 팝업에 있다 */}
              </span>
              {/* 칸에는 오름 · 내림 표시와 환율만(2026-12-08 담당자 요청: 변동 폭 · % 는 눌러서 보는 자세히 보기에) */}
              <span className="flex flex-none items-center gap-1 whitespace-nowrap">
                {diff !== null && diff !== 0 && (
                  <span
                    className={`text-tag leading-none ${diff > 0 ? "text-[#d0352b]" : "text-[#2f6fd0]"}`}
                    aria-label={`지난주보다 ${diff > 0 ? "오름" : "내림"}${pct !== null ? ` ${Math.abs(pct).toFixed(1)}%` : ""}`}
                    title={`지난주보다 ${fmt(Math.abs(diff), r.rate ?? 0)}원 ${diff > 0 ? "오름" : "내림"}`}
                  >
                    {diff > 0 ? "▲" : "▼"}
                  </span>
                )}
                <span className="text-card leading-none font-semibold tracking-[-0.02em] text-ink tabular-nums">
                  {r.rate !== null ? <CountUp value={r.rate} decimals={r.rate < 1 ? 4 : 2} /> : "—"}
                  <span className="ml-0.5 text-sub font-normal tracking-normal text-faint">원</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {current && <FxDialog rate={current} appliedFrom={appliedFrom} isSample={isSample} history={history} onClose={() => setOpen(null)} />}
    </>
  );
}

function FxDialog({ rate, appliedFrom, isSample, history, onClose }: { rate: FxRate; appliedFrom: string | null; isSample: boolean; history: FxWeek[] | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const series = useMemo(
    () => (history ?? []).flatMap((w) => (w.rates[rate.code] !== undefined ? [{ date: w.appliedFrom, value: w.rates[rate.code]! }] : [])),
    [history, rate.code],
  );
  const diff = rate.rate !== null && rate.prevRate !== null ? rate.rate - rate.prevRate : null;
  const pct = diff !== null && rate.prevRate ? (diff / rate.prevRate) * 100 : null;
  const base = rate.rate ?? series.at(-1)?.value ?? 1;
  const values = series.map((p) => p.value);
  const hi = series.length ? series.reduce((a, b) => (b.value > a.value ? b : a)) : null;
  const lo = series.length ? series.reduce((a, b) => (b.value < a.value ? b : a)) : null;
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const [showTable, setShowTable] = useState(false);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="fx-dialog-title"
      className={`m-auto rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_24px_64px_-16px_rgba(16,24,64,0.35)] transition-[width] duration-200 backdrop:bg-[#1b2140]/30 backdrop:backdrop-blur-[2px] ${
        showTable ? "w-[min(1000px,calc(100vw-24px))]" : "w-[min(600px,calc(100vw-24px))]"
      }`}
    >
      <div className={showTable ? "grid min-[860px]:grid-cols-[600px_minmax(0,1fr)]" : ""}>
      <div className="px-6 pt-5 pb-6 max-[560px]:px-4">
        {/* 머리: 국기 · 통화 · 이름 · 닫기 */}
        <div className="flex items-center gap-3">
          <RoundFlag code={rate.code} size="w-[44px]" />
          <div className="min-w-0">
            <h2 id="fx-dialog-title" className="text-card leading-tight font-bold tracking-[-0.02em]">
              {rate.code} <span className="font-semibold text-muted">{CURRENCY[rate.code]}</span>
            </h2>
            <p className="mt-0.5 text-sub text-faint">
              수입 관세환율 · 1 {rate.code}당 원{isSample && " · 샘플 값(인증키 없음)"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="닫기"
            className="ml-auto grid size-9 flex-none cursor-pointer place-items-center rounded-lg text-faint transition-colors hover:bg-[#f1f4f9] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 이번 주 값 */}
        <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-1">
          <p className="text-num leading-none font-bold tracking-[-0.03em] tabular-nums">
            {rate.rate !== null ? fmt(rate.rate) : "—"}
            <span className="ml-1 text-body font-semibold tracking-normal text-faint">원</span>
          </p>
          <Change diff={diff} pct={pct} base={base} className="pb-1 text-body font-bold tabular-nums" />
          <p className="w-full text-sub text-faint tabular-nums">
            {appliedFrom ? `${formatDateWeekday(appliedFrom)} ~ ${formatDateWeekday(weekEnd(appliedFrom))} 적용` : "이번 주 적용"}
            {rate.prevRate !== null && ` · 지난주 ${fmt(rate.prevRate)}원`}
          </p>
        </div>

        {/* 추이 */}
        <div className="mt-5 rounded-card border border-line-soft px-3 pt-3 pb-2">
          <p className="px-1 text-sub font-bold text-muted">최근 {series.length || 12}주 추이</p>
          {series.length >= 2 ? (
            <TrendChart series={series} base={base} />
          ) : (
            <p className="py-10 text-center text-sub text-faint">{history === null ? "추이를 불러오지 못했습니다." : "추이를 그릴 값이 아직 부족합니다."}</p>
          )}
        </div>

        {/* 12주 최고 · 최저 · 평균 */}
        {hi && lo && avg !== null && (
          <dl className="mt-3 grid grid-cols-3 divide-x divide-line-soft rounded-card bg-[#f6f8fb] py-3 text-center tabular-nums">
            {[
              { label: "최고", value: fmt(hi.value, base), sub: `${formatDate(hi.date)} 주` },
              { label: "최저", value: fmt(lo.value, base), sub: `${formatDate(lo.date)} 주` },
              { label: "평균", value: fmt(avg, base), sub: `${series.length}주` },
            ].map((s) => (
              <div key={s.label} className="min-w-0 px-2">
                <dt className="text-sub font-semibold text-muted">{s.label}</dt>
                <dd className="mt-1 text-body font-bold">{s.value}</dd>
                <dd className="text-tag text-faint">{s.sub}</dd>
              </div>
            ))}
          </dl>
        )}

        {/* 주별 값: 누르면 팝업이 옆으로 넓어지며 오른쪽에 표가 나온다(2026-12-08 담당자 요청: 아래로 길어지지 않게) */}
        {series.length > 0 && (
          <button
            type="button"
            aria-expanded={showTable}
            // 2026-12-09 담당자 요청: 더 눈에 띄게 · 더 깔끔한 말로('주별 값 보기' → '주간 내역')
            className={`mt-3 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-body font-bold transition-colors select-none focus-visible:outline-2 focus-visible:outline-brand-sky ${
              showTable ? "border-brand-navy bg-brand-navy text-white hover:bg-[#2a3775]" : "border-[#cfd8e6] bg-white text-brand-navy hover:border-brand-navy hover:bg-[#f2f6fc]"
            }`}
            onClick={() => setShowTable((v) => !v)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 2v3M16 2v3" />
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M3 9h18M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" />
            </svg>
            {showTable ? "주간 내역 닫기" : "주간 내역"}
            <span className={`text-body leading-none transition-transform ${showTable ? "rotate-180" : ""}`} aria-hidden="true">
              ›
            </span>
          </button>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3 text-sub text-faint">
          <span className="min-w-0 flex-1">관세환율: 수입신고 때 과세가격을 원화로 바꾸는 환율. 매주 일요일~토요일 적용.</span>
          <a href={CUSTOMS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-brand-navy hover:underline">
            관세청 주간환율 ↗
          </a>
        </div>
      </div>
      {/* 오른쪽: 주별 값 표(왼쪽과 같은 높이, 넘치면 표 안에서 내림). 좁은 화면에서는 아래에 */}
      {showTable && series.length > 0 && (
        // 넓은 화면에서는 높이를 왼쪽에 맞춘다(h-0 + min-h-full: 표가 길어도 팝업 높이를 늘리지 않는다)
        <div className="flex min-h-0 flex-col border-line-soft px-5 pt-5 pb-6 min-[860px]:h-0 min-[860px]:min-h-full min-[860px]:border-l max-[859px]:border-t">
          <p className="flex items-baseline justify-between text-body font-bold text-muted">
            주간 내역<span className="text-sub font-semibold text-faint">최근 {series.length}주 · 위가 최신</span>
          </p>
          {/* 2026-12-09 담당자 요청: 보기 좋게. 이번 주 줄 강조, 전주 대비는 색 배지(▲ 빨강 · ▼ 파랑) + 옅은 %, 줄마다 환율 크기 막대 */}
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto max-[859px]:max-h-[260px]">
            <ul className="grid gap-1">
              {[...series].reverse().map((p, i, arr) => {
                const prev = arr[i + 1]?.value;
                const d = prev !== undefined ? p.value - prev : null;
                const pct = d !== null && prev ? (d / prev) * 100 : null;
                const cur = i === 0;
                const span = hi && lo && hi.value !== lo.value ? (p.value - lo.value) / (hi.value - lo.value) : 0.5;
                return (
                  <li key={p.date} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-3 py-2 tabular-nums ${cur ? "bg-[#eaf4fb] ring-1 ring-[#cfe6f5]" : "hover:bg-[#f6f8fb]"}`}>
                    <span className="text-sub whitespace-nowrap text-muted">
                      {formatDateRange(p.date, weekEnd(p.date))}
                      {cur && <span className="ml-1.5 rounded bg-brand-sky px-1 text-tag font-bold text-white">이번 주</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="h-1 flex-1 overflow-hidden rounded-full bg-[#e8edf4]" aria-hidden="true">
                        <span className={`block h-full rounded-full ${cur ? "bg-brand-sky" : "bg-[#b7c6db]"}`} style={{ width: `${20 + span * 80}%` }} />
                      </span>
                      <b className="w-[64px] text-right text-body font-bold text-ink">{fmt(p.value, base)}</b>
                    </span>
                    <span className="flex w-[96px] items-center justify-end gap-1">
                      {d === null ? (
                        <span className="text-sub text-faint">—</span>
                      ) : d === 0 ? (
                        <span className="text-sub text-faint">변동 없음</span>
                      ) : (
                        <>
                          <span className={`rounded px-1.5 py-px text-sub font-bold ${d > 0 ? "bg-[#fdeeee] text-[#d0352b]" : "bg-[#eaf1fc] text-[#2f6fd0]"}`}>
                            {d > 0 ? "▲" : "▼"} {fmt(Math.abs(d), base)}
                          </span>
                          {pct !== null && <span className="text-tag text-faint">{Math.abs(pct).toFixed(1)}%</span>}
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      </div>
    </dialog>
  );
}

/** 최근 주 추이 선 그림(한 줄, 축 하나). 점에 마우스를 올리면(또는 키보드로) 그 주 값 */
function TrendChart({ series, base }: { series: { date: string; value: number }[]; base: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560;
  const H = 200;
  // 위쪽 여백은 말풍선 자리(선을 가리지 않게)
  const PAD = { l: 58, r: 14, t: 46, b: 26 };
  const values = series.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.abs(max) * 0.01 || 1;
  const lo = min - span * 0.2;
  const hi = max + span * 0.2;
  const round = (v: number) => Math.round(v * 100) / 100;
  const x = (i: number) => round(PAD.l + (i * (W - PAD.l - PAD.r)) / (series.length - 1));
  const y = (v: number) => round(PAD.t + ((hi - v) * (H - PAD.t - PAD.b)) / (hi - lo));
  const ticks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * k) / 3);
  const line = series.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const area = `${line} L${x(series.length - 1)},${H - PAD.b} L${x(0)},${H - PAD.b} Z`;
  const last = series.length - 1;
  const shown = hover ?? last;
  const step = series.length > 8 ? 2 : 1;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`최근 ${series.length}주 관세환율 추이, ${fmt(values[0], base)}원에서 ${fmt(values[last], base)}원`}>
        <defs>
          <linearGradient id="fx-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1c96cc" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#1c96cc" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* 가로 눈금(옅게) */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#eef1f6" strokeWidth="1" />
            <text x={PAD.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize="10.5" fill="#8a90a6">
              {fmt(t, base)}
            </text>
          </g>
        ))}
        {/* 주 날짜 */}
        {series.map((p, i) =>
          i % step === (last % step) ? (
            <text key={p.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#8a90a6">
              {md(p.date)}
            </text>
          ) : null,
        )}
        <path d={area} fill="url(#fx-area)" />
        <path d={line} fill="none" stroke="#1f2a61" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {/* 마우스를 올린 주 세로선 */}
        <line x1={x(shown)} x2={x(shown)} y1={PAD.t} y2={H - PAD.b} stroke="#c9d3e3" strokeWidth="1" strokeDasharray="3 3" />
        {series.map((p, i) => (
          <circle key={p.date} cx={x(i)} cy={y(p.value)} r={i === shown ? 5 : 3} fill={i === shown ? "#1c96cc" : "#ffffff"} stroke={i === shown ? "#ffffff" : "#1f2a61"} strokeWidth="2" />
        ))}
        {/* 마우스 받는 칸(점보다 넓게) */}
        {series.map((p, i) => (
          <rect
            key={`hit-${p.date}`}
            x={x(i) - (W - PAD.l - PAD.r) / (series.length - 1) / 2}
            y={0}
            width={(W - PAD.l - PAD.r) / (series.length - 1)}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {/* 말풍선: 고른 주(기본은 이번 주) */}
      <div
        className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-line bg-white px-2.5 py-1 text-center whitespace-nowrap shadow-[0_6px_18px_rgba(31,42,97,0.14)] tabular-nums"
        style={{ left: `${Math.min(Math.max((x(shown) / W) * 100, 12), 88)}%` }}
      >
        <span className="text-tag font-semibold text-faint">{formatDate(series[shown].date)} 주{shown === last ? " · 이번 주" : ""}</span>
        <span className="ml-1.5 text-body font-bold text-ink">{fmt(series[shown].value, base)}원</span>
      </div>
    </div>
  );
}

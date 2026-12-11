"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type MouseEvent } from "react";
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Scatter, XAxis, YAxis } from "recharts";
import { MONTH_MIN_COUNT, monthlyMedians, type MonthMedian } from "../_lib/season";

export type ChartPoint = { t: number; price: number; label: string; tons?: number | null; /** 누르면 갈 공고 화면 */ href?: string };
/** y 는 그래프에 찍는 높이 */
type Plotted = ChartPoint & { y: number; floor: boolean; i: number };

/** 커서에서 이 거리(픽셀) 안에 있는 점만 고른다 */
const HOVER_RADIUS = 20;

/** 점 하나. 하한율 있는 공고는 파란 동그라미, 없는 공고는 회색 네모. 마우스를 올린 점은 진한 테두리를 두른다. */
function Dot(props: { cx?: number; cy?: number; payload?: Plotted; active?: boolean }) {
  const { cx, cy, payload, active } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const outline = active ? { stroke: payload.floor ? "#1e3a8a" : "#1f2937", strokeWidth: 2 } : {};
  const opacity = active ? 1 : 0.7;
  // data-dot: 커서에서 가장 가까운 점을 찾을 때 화면 위치를 읽는다.
  return payload.floor ? (
    <circle data-dot={payload.i} cx={cx} cy={cy} r={4.5} fill={CHART_BLUE} fillOpacity={opacity} {...outline} />
  ) : (
    <rect data-dot={payload.i} x={cx - 4} y={cy - 4} width={8} height={8} fill={CHART_GRAY} fillOpacity={opacity} {...outline} />
  );
}

/** 월별 중앙값 선 위의 점. 커서가 가까우면 커진다. */
function MonthDot(props: { cx?: number; cy?: number; index?: number; payload?: { y: number | null }; active?: boolean }) {
  const { cx, cy, index, payload, active } = props;
  if (cx === undefined || cy === undefined || index === undefined || payload?.y == null) return <g />;
  // data-month: 커서에서 가장 가까운 것을 찾을 때 화면 위치를 읽는다.
  return <circle data-month={index} cx={cx} cy={cy} r={active ? 5.5 : 3.5} fill="#fff" stroke={CHART_LINE} strokeWidth={2.5} />;
}

/** 월별 중앙값 선 색 */
const CHART_LINE = "#1e2f6b";

/** 그래프 색. 업체 그래프도 같은 색을 쓴다. */
export const CHART_BLUE = "#2f66c4";
export const CHART_ORANGE = "#e0701c";
export const CHART_OUTSIDE = "#dc2626";
/** 하한율 없는 공고의 점 */
export const CHART_GRAY = "#6b7280";

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

function quantile(sorted: number[], q: number): number {
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

/**
 * 세로축 범위. 극단값 한두 개가 나머지 점을 바닥에 눌러 붙이지 않게,
 * 가운데 절반(1사분위~3사분위) 폭의 3배를 넘게 벗어난 값은 범위에서 뺀다.
 */
export function axisRange(prices: number[]): { min: number; max: number } | null {
  if (prices.length === 0) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const spread = Math.max(q3 - q1, q3 * 0.05, 1);
  const inside = sorted.filter((price) => price >= q1 - spread * 3 && price <= q3 + spread * 3);
  const low = inside[0];
  const high = inside[inside.length - 1];
  const pad = Math.max((high - low) * 0.08, high * 0.02);
  return { min: Math.max(0, Math.floor((low - pad) / 1000) * 1000), max: Math.ceil((high + pad) / 1000) * 1000 };
}

/** 가로축 눈금: 매달 1일(서울). 달이 많으면 2·3·6개월마다 하나씩 둔다. */
export function monthTicks(from: number, to: number): number[] {
  const months: number[] = [];
  const first = new Date(from + 9 * 3600 * 1000);
  for (let year = first.getUTCFullYear(), month = first.getUTCMonth() + 1; ; month += 1) {
    if (month > 11) {
      year += Math.floor(month / 12);
      month %= 12;
    }
    const t = Date.UTC(year, month, 1) - 9 * 3600 * 1000;
    if (t > to) break;
    months.push(t);
  }
  const step = [1, 2, 3, 6, 12].find((one) => months.length / one <= 12) ?? 12;
  return months.filter((_, index) => index % step === 0);
}

export const monthLabel = (t: number) => {
  const date = new Date(t + 9 * 3600 * 1000);
  return `${String(date.getUTCFullYear()).slice(2)}년 ${date.getUTCMonth() + 1}월`;
};

/** 눈 오는 달(11월~이듬해 3월) 구간. 그래프 범위 안에 든 부분만 준다. */
function snowSpans(from: number, to: number): Array<{ x1: number; x2: number }> {
  const spans: Array<{ x1: number; x2: number }> = [];
  for (let year = new Date(from).getUTCFullYear() - 1; year <= new Date(to).getUTCFullYear(); year += 1) {
    const x1 = Math.max(from, Date.parse(`${year}-11-01T00:00:00+09:00`));
    const x2 = Math.min(to, Date.parse(`${year + 1}-04-01T00:00:00+09:00`));
    if (x1 < x2) spans.push({ x1, x2 });
  }
  return spans;
}

/**
 * 고른 기간의 공고를 하나도 빼지 않고 점으로 찍는다. 세로축은 톤당 낙찰 단가(부가세 제외).
 * 그 위에 월별 중앙값 선을 하나 얹는다(공고 MONTH_MIN_COUNT 건 이상인 달만, 모자라거나 빈 달은 흐린 점선으로 건너뛴다).
 * 세로축은 모든 점이 들어가게 잡는다. 하한율 없는 공고(희망수량경쟁 등)는 회색 네모로 구분한다.
 */
export function TrendChart({
  floorPoints,
  noFloorPoints,
  from,
  to,
}: {
  /** 하한율 있는 공고 */
  floorPoints: ChartPoint[];
  /** 하한율 없는 공고 */
  noFloorPoints: ChartPoint[];
  /** 가로축 시작(고른 기간의 시작). 없으면 가장 이른 공고 */
  from: number | null;
  /** 가로축 끝(오늘) */
  to: number;
}) {
  const [showSnow, setShowSnow] = useState(false);
  const [hover, setHover] = useState<{ kind: "dot" | "month"; i: number; x: number; y: number; width: number; top: number; bottom: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const all = [...floorPoints, ...noFloorPoints];
  const prices = all.map((point) => point.price);
  const low = prices.length ? Math.min(...prices) : 0;
  const high = prices.length ? Math.max(...prices) : 1;
  const pad = Math.max((high - low) * 0.08, high * 0.03);
  const min = Math.max(0, Math.floor((low - pad) / 10000) * 10000);
  const max = Math.ceil((high + pad) / 10000) * 10000;
  const start = from ?? (all.length ? Math.min(...all.map((point) => point.t)) : to);
  const spans = showSnow ? snowSpans(start, to) : [];
  // 두 종류를 한 묶음으로 그린다. 묶음을 둘로 나누면 마우스를 올린 점을 차트가 제대로 찾지 못한다.
  const plotted: Plotted[] = [
    ...floorPoints.map((point) => ({ ...point, y: point.price, floor: true })),
    ...noFloorPoints.map((point) => ({ ...point, y: point.price, floor: false })),
  ].map((point, i) => ({ ...point, i }));
  const months: MonthMedian[] = monthlyMedians(all, start, to);
  const monthLine = months.map((month) => ({ t: month.t, y: month.median }));

  // 차트는 커서의 가로 위치(날짜)로만 점을 골라, 같은 날짜 줄에 점이 여럿이면 엉뚱한 점이 잡혔다.
  // 그래서 커서에서 가로·세로 거리가 가장 가까운 점을 직접 고른다. HOVER_RADIUS 안에 없으면 아무것도 고르지 않는다.
  const pickNearest = (event: MouseEvent<HTMLDivElement>) => {
    const box = boxRef.current;
    if (!box) return;
    const frame = box.getBoundingClientRect();
    let best: { kind: "dot" | "month"; i: number; x: number; y: number; distance: number } | null = null;
    for (const [kind, selector] of [["dot", "[data-dot]"], ["month", "[data-month]"]] as const) {
      for (const dot of box.querySelectorAll<SVGElement>(selector)) {
        const rect = dot.getBoundingClientRect();
        const x = rect.left + rect.width / 2 - frame.left;
        const y = rect.top + rect.height / 2 - frame.top;
        const distance = Math.hypot(x - (event.clientX - frame.left), y - (event.clientY - frame.top));
        const i = Number(kind === "dot" ? dot.dataset.dot : dot.dataset.month);
        if (distance <= HOVER_RADIUS && (!best || distance < best.distance)) best = { kind, i, x, y, distance };
      }
    }
    // 세로 점선은 그래프 칸(격자) 높이만큼 긋는다.
    const grid = box.querySelector(".recharts-cartesian-grid")?.getBoundingClientRect();
    const top = grid ? grid.top - frame.top : 0;
    const bottom = grid ? grid.bottom - frame.top : frame.height;
    setHover(best ? { kind: best.kind, i: best.i, x: best.x, y: best.y, width: frame.width, top, bottom } : null);
  };
  // 차트가 자기 칸에 기본 커서를 박아 두므로, 점을 골랐을 때는 그 칸까지 손가락 커서로 덮어쓴다.
  const row = hover?.kind === "dot" ? plotted[hover.i] : null;
  const month = hover?.kind === "month" ? months[hover.i] : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-[12.5px] text-muted">점 하나가 낙찰된 공고 하나이고, 선은 달마다 낙찰 단가의 가운데 값(중앙값)입니다. 점을 누르면 그 공고의 개찰 결과로 갑니다.</span>
        <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
          <input type="checkbox" checked={showSnow} onChange={(event) => setShowSnow(event.target.checked)} className="h-3.5 w-3.5 accent-brand-navy" />
          눈 오는 달(11~3월) 칠하기
        </label>
      </div>

      <div ref={boxRef} className={`relative h-[360px] w-full ${row?.href ? "cursor-pointer [&_.recharts-wrapper]:cursor-pointer!" : ""}`} onMouseMove={pickNearest} onMouseLeave={() => setHover(null)} onClick={() => row?.href && router.push(row.href)}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 16, right: 20, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={[start, to]} ticks={monthTicks(start, to)} tickFormatter={monthLabel} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
            {spans.map((span) => (
              <ReferenceArea key={span.x1} x1={span.x1} x2={span.x2} y1={min} y2={max} fill={CHART_BLUE} fillOpacity={0.08} stroke="none" ifOverflow="visible" />
            ))}
            <Scatter data={plotted} dataKey="y" shape={(props: { payload?: Plotted }) => <Dot {...props} active={hover?.kind === "dot" && props.payload?.i === hover.i} />} isAnimationActive={false} />
            {/* 공고가 적거나 없는 달을 건너는 부분은 흐린 점선으로 잇는다. 실선이 그 위에 겹쳐 그려져 값이 있는 구간은 실선으로 보인다. */}
            <Line data={monthLine.filter((row) => row.y !== null)} dataKey="y" stroke={CHART_LINE} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} isAnimationActive={false} />
            <Line data={monthLine} dataKey="y" stroke={CHART_LINE} strokeWidth={2.5} connectNulls={false} isAnimationActive={false} activeDot={false} dot={(props: { index?: number }) => <MonthDot key={`m${props.index}`} {...props} active={hover?.kind === "month" && props.index === hover.i} />} />
          </ComposedChart>
        </ResponsiveContainer>
        {hover && (
          <div className="pointer-events-none absolute border-l border-dashed border-gray-400" style={{ left: hover.x, top: hover.top, height: hover.bottom - hover.top }} />
        )}
        {row && hover && (
          // 고른 점의 정보 상자. 오른쪽 끝에 가까우면 점의 왼쪽에 둔다.
          <div
            className="pointer-events-none absolute z-10 max-w-[280px] rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm"
            style={{ top: Math.max(0, hover.y - 20), ...(hover.x > hover.width - 300 ? { right: hover.width - hover.x + 14 } : { left: hover.x + 14 }) }}
          >
            <div className="font-semibold text-ink">{row.label}</div>
            <div className="whitespace-nowrap text-muted">
              {day(row.t)} · {row.tons ? `${Math.round(row.tons).toLocaleString("ko-KR")}톤` : "톤수 모름"} · 톤당 <b className="text-ink">{won(row.price)}</b>
            </div>
          </div>
        )}
        {month && hover && month.median !== null && (
          <div
            className="pointer-events-none absolute z-10 rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm"
            style={{ top: Math.max(0, hover.y - 20), ...(hover.x > hover.width - 300 ? { right: hover.width - hover.x + 14 } : { left: hover.x + 14 }) }}
          >
            <div className="font-semibold text-ink">{month.label} 중앙값</div>
            <div className="whitespace-nowrap text-muted">
              공고 {month.count}건 · 톤당 <b className="text-ink">{won(month.median)}</b>
            </div>
          </div>
        )}
      </div>
      <div className="mt-1 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[12.5px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CHART_BLUE }} />
          하한율 있는 공고 {floorPoints.length}건
        </span>
        {noFloorPoints.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5" style={{ background: CHART_GRAY }} />
            하한율 없는 공고(희망수량경쟁 등) {noFloorPoints.length}건
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[3px] w-4" style={{ background: CHART_LINE }} />
          월별 중앙값(공고 {MONTH_MIN_COUNT}건 미만인 달은 점선으로 건너뜀)
        </span>
      </div>
    </div>
  );
}

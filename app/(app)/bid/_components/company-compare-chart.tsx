"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type MouseEvent } from "react";
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, XAxis, YAxis } from "recharts";
import { MONTH_MIN_COUNT, monthlyMedians, type MonthMedian } from "../_lib/season";
import { axisRange, CHART_BLUE, CHART_ORANGE, CHART_OUTSIDE, monthLabel, monthTicks } from "./trend-chart";

export const CHART_GREEN = "#1f9d7a";

export type BidPoint = { t: number; price: number; label: string; won: boolean; tons?: number | null; /** 누르면 갈 개찰 결과 */ resultId?: number };
/** 품목 낙찰 단가 선을 그릴 낙찰 공고 하나(톤당 낙찰 단가) */
export type MarketPoint = { t: number; price: number };
/** 한 업체의 그래프 자료. 점 하나가 투찰 하나다. */
export type CompanySeries = { name: string; points: BidPoint[] };
export type ChartShow = { them: boolean; us: boolean; mkt: boolean };

/** 커서에서 이 거리(픽셀) 안에 있는 점만 고른다(단가 추세와 같다) */
const HOVER_RADIUS = 20;

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 그래프에 찍는 투찰 하나. y 는 찍는 높이(세로축 밖이면 가장자리), i 는 커서로 고를 때 쓰는 번호. */
type Plotted = BidPoint & { y: number; series: string; color: string; outside: boolean; i: number };

/** 투찰 점. 낙찰받은 투찰은 진한 동그라미, 받지 못한 투찰은 흐린 세모, 세로축 밖은 빨간 마름모. 마우스를 올린 점은 진한 테두리를 두른다. */
function Dot(props: { cx?: number; cy?: number; payload?: Plotted; active?: boolean }) {
  const { cx, cy, payload, active } = props;
  if (cx === undefined || cy === undefined || !payload) return <g />;
  const outline = active ? { stroke: "#1f2937", strokeWidth: 2 } : { stroke: "#fff", strokeWidth: payload.won ? 1 : 0 };
  if (payload.outside) {
    return <path data-dot={payload.i} d={`M${cx},${cy - 5.5}L${cx + 5.5},${cy}L${cx},${cy + 5.5}L${cx - 5.5},${cy}Z`} fill={CHART_OUTSIDE} {...outline} />;
  }
  if (payload.won) return <circle data-dot={payload.i} cx={cx} cy={cy} r={5} fill={payload.color} fillOpacity={active ? 1 : 0.85} {...outline} />;
  return <path data-dot={payload.i} d={`M${cx},${cy - 5}L${cx + 5},${cy + 4}L${cx - 5},${cy + 4}Z`} fill={payload.color} fillOpacity={active ? 0.9 : 0.3} {...outline} />;
}

/** 시장 낙찰 단가 선 위의 달 점. 커서가 가까우면 커진다. */
function MonthDot(props: { cx?: number; cy?: number; index?: number; payload?: { y: number | null }; active?: boolean }) {
  const { cx, cy, index, payload, active } = props;
  if (cx === undefined || cy === undefined || index === undefined || payload?.y == null) return <g />;
  return <circle data-month={index} cx={cx} cy={cy} r={active ? 5.5 : 3.5} fill="#fff" stroke={CHART_ORANGE} strokeWidth={2.5} />;
}

/**
 * 업체 상세의 그래프. 상대 업체와 우리 회사가 쓴 톤당 투찰 단가(점), 그 품목의 시장 낙찰 단가(월별 중앙값 선)를 따로 켜고 끈다.
 * 선은 단가 추세와 같은 규칙이다: 달마다 낙찰 단가의 중앙값, 공고 MONTH_MIN_COUNT 건 미만인 달은 흐린 점선으로 건너뛴다.
 * 커서에서 가장 가까운 점 하나를 골라 정보와 세로 점선을 보여 주고, 투찰 점을 누르면 그 개찰 결과로 간다(단가 추세와 같다).
 * 업체 투찰은 단위를 잘못 쓴 듯한 동떨어진 값이 있어, 세로축은 가운데 값들로 잡고 밖의 투찰은 가장자리에 빨간 마름모로 둔다.
 * 가로축과 세로축은 켜고 끄는 것과 상관없이 세 그래프 전체로 잡아, 단추를 눌러도 점이 제자리에 있다.
 */
export function CompanyCompareChart({ them, us, market, marketName, show }: { them: CompanySeries; us: CompanySeries | null; market: MarketPoint[]; marketName: string; show: ChartShow }) {
  const [hover, setHover] = useState<{ kind: "dot" | "month"; i: number; x: number; y: number; width: number; top: number; bottom: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const companyPoints = [...them.points, ...(us?.points ?? [])];
  const times = (companyPoints.length > 0 ? companyPoints : market).map((row) => row.t);
  if (times.length === 0) return <p className="py-10 text-center text-muted">톤당 단가를 계산할 수 있는 유효 투찰이 없습니다.</p>;
  const from = Math.min(...times);
  const to = Math.max(...times);
  // 시장 선은 두 업체가 투찰한 기간만 그린다.
  const months: MonthMedian[] = monthlyMedians(market, from, to);
  const monthValues = months.flatMap((month) => (month.median === null ? [] : [month.median]));

  const range = axisRange([...companyPoints.map((point) => point.price), ...monthValues]);
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;

  const visible = [show.them ? { ...them, color: CHART_BLUE } : null, show.us && us ? { ...us, color: CHART_GREEN } : null].filter((one) => one !== null);
  if (visible.length === 0 && !show.mkt) return <p className="py-16 text-center text-muted">위 단추에서 볼 그래프를 고르세요.</p>;
  // 떨어진 투찰을 먼저 그려 낙찰받은 투찰이 위에 오게 한다. 여러 묶음으로 나누면 커서가 점을 제대로 찾지 못해 한 묶음으로 그린다.
  const plotted: Plotted[] = [false, true]
    .flatMap((wonFirst) =>
      visible.flatMap((one) =>
        one.points
          .filter((point) => point.won === wonFirst)
          .map((point) => {
            const outside = point.price < min || point.price > max;
            return { ...point, series: one.name, color: one.color, outside, y: outside ? (point.price > max ? max : min) : point.price };
          }),
      ),
    )
    .map((point, i) => ({ ...point, i }));
  const outsideCount = plotted.filter((point) => point.outside).length;
  const monthLine = months.map((month) => ({ t: month.t, y: month.median === null ? null : Math.min(max, Math.max(min, month.median)) }));
  const lineShown = show.mkt && monthValues.length > 0;

  // 차트는 커서의 가로 위치(날짜)로만 점을 골라 같은 날짜 줄의 엉뚱한 점이 잡힌다. 그래서 가로·세로 거리가 가장 가까운 점을 직접 고른다.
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
    const grid = box.querySelector(".recharts-cartesian-grid")?.getBoundingClientRect();
    const top = grid ? grid.top - frame.top : 0;
    const bottom = grid ? grid.bottom - frame.top : frame.height;
    setHover(best ? { kind: best.kind, i: best.i, x: best.x, y: best.y, width: frame.width, top, bottom } : null);
  };
  const row = hover?.kind === "dot" ? plotted[hover.i] : null;
  const month = hover?.kind === "month" ? months[hover.i] : null;
  const href = row?.resultId ? `/bid/result/detail?id=${row.resultId}` : null;
  const boxAt = hover ? { top: Math.max(0, hover.y - 20), ...(hover.x > hover.width - 300 ? { right: hover.width - hover.x + 14 } : { left: hover.x + 14 }) } : undefined;

  return (
    <div>
      <div
        ref={boxRef}
        // 차트가 자기 칸에 기본 커서를 박아 두므로, 누를 수 있는 점을 골랐을 때는 그 칸까지 손가락 커서로 덮어쓴다.
        className={`relative h-[360px] w-full ${href ? "cursor-pointer [&_.recharts-wrapper]:cursor-pointer!" : ""}`}
        onMouseMove={pickNearest}
        onMouseLeave={() => setHover(null)}
        onClick={() => href && router.push(href)}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 16, right: 20, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={[from, to]} ticks={monthTicks(from, to)} tickFormatter={monthLabel} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
            {plotted.length > 0 && (
              <Scatter data={plotted} dataKey="y" shape={(props: { payload?: Plotted }) => <Dot {...props} active={hover?.kind === "dot" && props.payload?.i === hover.i} />} isAnimationActive={false} />
            )}
            {/* 공고가 적거나 없는 달을 건너는 부분은 흐린 점선으로 잇는다. 실선이 그 위에 겹쳐 그려져 값이 있는 구간은 실선으로 보인다. */}
            {lineShown && (
              <Line data={monthLine.filter((row) => row.y !== null)} dataKey="y" stroke={CHART_ORANGE} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} isAnimationActive={false} />
            )}
            {lineShown && (
              <Line
                data={monthLine}
                dataKey="y"
                stroke={CHART_ORANGE}
                strokeWidth={2.5}
                connectNulls={false}
                isAnimationActive={false}
                activeDot={false}
                dot={(props: { index?: number }) => <MonthDot key={`m${props.index}`} {...props} active={hover?.kind === "month" && props.index === hover.i} />}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
        {hover && (row || (month && month.median !== null)) && (
          <div className="pointer-events-none absolute border-l border-dashed border-gray-400" style={{ left: hover.x, top: hover.top, height: hover.bottom - hover.top }} />
        )}
        {row && (
          <div className="pointer-events-none absolute z-10 max-w-[300px] rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm" style={boxAt}>
            <div className="font-semibold text-ink">{row.label}</div>
            <div className="whitespace-nowrap text-muted">
              {day(row.t)} · {row.tons ? `${Math.round(row.tons).toLocaleString("ko-KR")}톤` : "톤수 모름"} · 톤당 <b className="text-ink">{won(row.price)}</b>
            </div>
            <div className="whitespace-nowrap text-muted">
              {row.series} · {row.won ? "낙찰" : "낙찰받지 못함"}
              {row.outside && " · 세로축 밖"}
            </div>
          </div>
        )}
        {month && month.median !== null && (
          <div className="pointer-events-none absolute z-10 rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm" style={boxAt}>
            <div className="font-semibold text-ink">
              {month.label} {marketName} 낙찰 단가 중앙값
            </div>
            <div className="whitespace-nowrap text-muted">
              공고 {month.count}건 · 톤당 <b className="text-ink">{won(month.median)}</b>
            </div>
          </div>
        )}
      </div>
      <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
        <span>● 낙찰받은 투찰</span>
        {visible.length > 0 && <span>▲ 낙찰받지 못한 투찰</span>}
        {lineShown && (
          <span style={{ color: CHART_ORANGE }}>
            ━ {marketName} 낙찰 단가(월별 중앙값, 공고 {MONTH_MIN_COUNT}건 미만인 달은 점선)
          </span>
        )}
        {outsideCount > 0 && <span style={{ color: CHART_OUTSIDE }}>◆ 세로축 밖 {outsideCount}건</span>}
      </div>
      {outsideCount > 0 && <p className="mt-1 text-[12.5px] text-muted">다른 투찰과 크게 동떨어진 투찰은 세로축 가장자리에 빨간 마름모로 표시했습니다. 점에 마우스를 올리면 실제 값이 보입니다. 통계에는 그대로 들어 있습니다.</p>}
    </div>
  );
}

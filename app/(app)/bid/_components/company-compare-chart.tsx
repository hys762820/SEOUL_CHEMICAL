"use client";

import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { axisRange, CHART_BLUE, CHART_ORANGE, CHART_OUTSIDE } from "./trend-chart";

export const CHART_GREEN = "#1f9d7a";

export type BidPoint = { t: number; price: number; label: string; won: boolean };
/** 품목 낙찰 단가 선의 한 자리: 그 개찰까지 최근 count 건의 중앙값 */
export type MarketPoint = { t: number; median: number; count: number };
/** 한 업체의 그래프 자료. 점 하나가 투찰 하나다. */
export type CompanySeries = { name: string; points: BidPoint[] };
export type ChartShow = { them: boolean; us: boolean; mkt: boolean };

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const year = (t: number) => `${new Date(t + 9 * 60 * 60 * 1000).getUTCFullYear()}년`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 선의 마지막 자리에만 값을 오른쪽에 적는다. */
function lastLabel(values: number[], color: string) {
  function LastLabel(props: { x?: number | string; y?: number | string; index?: number }) {
    if (props.index !== values.length - 1) return <g />;
    const x = Number(props.x);
    const y = Number(props.y);
    return (
      <text x={x + 7} y={y + 4} textAnchor="start" fontSize={12} fontWeight={700} fill={color} stroke="#fff" strokeWidth={3} paintOrder="stroke">
        {Math.round(values[values.length - 1]).toLocaleString("ko-KR")}
      </text>
    );
  }
  return LastLabel;
}

type TipRow = { t: number; y?: number; series: string; label?: string; price?: number; won?: boolean; median?: number; count?: number };

/**
 * 업체 상세의 그래프. 상대 업체와 우리 회사가 쓴 톤당 투찰 단가(점), 그 품목의 낙찰 단가(최근 N건 이동 중앙값 선)를 따로 켜고 끈다.
 * 업체마다 투찰이 몇 건 안 되는 달이 많아 업체 쪽은 선을 긋지 않고 점만 찍는다.
 * 낙찰받은 투찰은 진한 동그라미, 받지 못한 투찰은 흐린 세모다.
 * 가로축과 세로축은 켜고 끄는 것과 상관없이 세 그래프 전체로 잡아, 단추를 눌러도 점이 제자리에 있다.
 */
export function CompanyCompareChart({ them, us, market, marketName, show }: { them: CompanySeries; us: CompanySeries | null; market: MarketPoint[]; marketName: string; show: ChartShow }) {
  const companyPoints = [...them.points, ...(us?.points ?? [])];
  const times = (companyPoints.length > 0 ? companyPoints : market).map((row) => row.t);
  if (times.length === 0) return <p className="py-10 text-center text-muted">톤당 단가를 계산할 수 있는 유효 투찰이 없습니다.</p>;
  const from = Math.min(...times);
  const to = Math.max(...times);
  // 품목 낙찰 단가는 두 업체가 투찰한 기간만 그린다.
  // 가로축 눈금은 해마다 1월 1일(서울)에 둔다. 한 해가 안 되는 기간이면 날짜 눈금을 그대로 쓴다.
  const yearTicks: number[] = [];
  for (let y = new Date(from).getUTCFullYear(); y <= new Date(to).getUTCFullYear() + 1; y += 1) {
    const t = Date.parse(`${y}-01-01T00:00:00+09:00`);
    if (t >= from && t <= to) yearTicks.push(t);
  }
  const marketIn = market.filter((row) => row.t >= from && row.t <= to);

  const range = axisRange([...companyPoints.map((point) => point.price), ...marketIn.map((row) => row.median)]);
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;
  const clamp = (value: number) => Math.min(max, Math.max(min, value));

  const visible = [show.them ? { ...them, color: CHART_BLUE } : null, show.us && us ? { ...us, color: CHART_GREEN } : null].filter((one) => one !== null);
  if (visible.length === 0 && !show.mkt) return <p className="py-16 text-center text-muted">위 단추에서 볼 그래프를 고르세요.</p>;
  const marketSeries = `${marketName} 낙찰 단가`;
  const marketValues = marketIn.map((row) => row.median);
  const marketData = marketIn.map((row) => ({ ...row, y: clamp(row.median), series: marketSeries }));

  const scatter = (one: (typeof visible)[number], pick: (point: BidPoint) => boolean): TipRow[] =>
    one.points.filter((point) => pick(point) && point.price >= min && point.price <= max).map((point) => ({ ...point, y: point.price, series: one.name }));
  const outside: TipRow[] = visible.flatMap((one) =>
    one.points.filter((point) => point.price < min || point.price > max).map((point) => ({ ...point, y: point.price > max ? max : min, series: one.name })),
  );

  return (
    <div>
      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 16, right: 58, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={[from, to]} ticks={yearTicks.length > 0 ? yearTicks : undefined} tickFormatter={yearTicks.length > 0 ? year : day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as TipRow | undefined) : undefined;
                if (!row) return null;
                return (
                  <div className="max-w-[280px] rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm">
                    <div className="font-semibold text-ink">{row.series}</div>
                    {row.label ? (
                      <div className="text-muted">
                        {row.label}
                        <br />
                        {day(row.t)} · 톤당 <b className="text-ink">{won(row.price ?? 0)}</b> · {row.won ? "낙찰" : "낙찰받지 못함"}
                      </div>
                    ) : (
                      <div className="text-muted">
                        {day(row.t)}까지 최근 {row.count}건 중앙값 <b className="text-ink">{won(row.median ?? 0)}</b>
                      </div>
                    )}
                  </div>
                );
              }}
            />
            {visible.map((one) => (
              <Scatter key={`${one.name}-lost`} data={scatter(one, (point) => !point.won)} dataKey="y" fill={one.color} fillOpacity={0.3} shape="triangle" isAnimationActive={false} />
            ))}
            {show.mkt && marketData.length > 0 && <Line data={marketData} dataKey="y" stroke={CHART_ORANGE} strokeWidth={2.5} dot={false} label={lastLabel(marketValues, CHART_ORANGE)} isAnimationActive={false} />}
            {visible.map((one) => (
              <Scatter key={one.name} data={scatter(one, (point) => point.won)} dataKey="y" fill={one.color} stroke="#fff" isAnimationActive={false} />
            ))}
            {outside.length > 0 && <Scatter data={outside} dataKey="y" fill={CHART_OUTSIDE} shape="diamond" isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
        <span>● 낙찰받은 투찰</span>
        {visible.length > 0 && <span>▲ 낙찰받지 못한 투찰</span>}
        {show.mkt && marketData.length > 0 && <span style={{ color: CHART_ORANGE }}>━ {marketName} 낙찰 단가(최근 {marketData[0].count}건 중앙값)</span>}
        {outside.length > 0 && <span style={{ color: CHART_OUTSIDE }}>◆ 세로축 밖 {outside.length}건</span>}
      </div>
      {outside.length > 0 && <p className="mt-1 text-[12.5px] text-muted">다른 투찰과 크게 동떨어진 투찰은 세로축 가장자리에 빨간 점으로 표시했습니다. 점에 마우스를 올리면 실제 값이 보입니다. 통계에는 그대로 들어 있습니다.</p>}
    </div>
  );
}

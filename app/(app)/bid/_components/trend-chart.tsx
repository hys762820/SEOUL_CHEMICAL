"use client";

import { useState } from "react";
import { CartesianGrid, ComposedChart, Legend, Line, ReferenceArea, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

export type ChartPoint = { t: number; price: number; label: string };
export type ChartMedian = { t: number; median: number; count: number };
/** y 는 그래프에 찍는 높이. 세로축을 벗어난 점은 가장자리 값이 들어간다. */
type Plotted = ChartPoint & { y: number };

/** 그래프 색. 선이 주인공이고 점은 흐리게 깐다. 업체 그래프도 같은 색을 쓴다. */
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

/** 선 위에 값을 적을 자리: 가장 높은 달, 가장 낮은 달, 마지막 달 */
export function labelIndexes(values: number[]): Set<number> {
  const marks = new Set<number>();
  if (values.length === 0) return marks;
  marks.add(values.indexOf(Math.max(...values)));
  marks.add(values.indexOf(Math.min(...values)));
  marks.add(values.length - 1);
  return marks;
}

/** 선 위 값 표시. marks 에 든 자리에만 글자를 그린다. */
export function valueLabel(marks: Set<number>, values: number[], color: string) {
  function ValueLabel(props: { x?: number | string; y?: number | string; index?: number }) {
    const index = props.index ?? -1;
    if (!marks.has(index)) return <g />;
    const x = Number(props.x);
    const y = Number(props.y);
    // 가장 낮은 달은 선 아래에, 나머지는 선 위에 적는다.
    const below = values[index] === Math.min(...values) && values.length > 1;
    return (
      <text x={x} y={below ? y + 16 : y - 9} textAnchor={index === values.length - 1 ? "end" : "middle"} fontSize={12} fontWeight={700} fill={color} stroke="#fff" strokeWidth={3} paintOrder="stroke">
        {Math.round(values[index]).toLocaleString("ko-KR")}
      </text>
    );
  }
  return ValueLabel;
}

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
 * 공고마다의 점과, 최근 몇 건의 중앙값을 이은 선. 세로축은 톤당 단가(부가세 제외).
 * 달마다 공고 수가 들쭉날쭉해 월 중앙값 대신 '최근 N건 중앙값'을 선으로 긋는다.
 * 하한율 없는 공고(희망수량경쟁 등)는 회색 네모로 구분한다. 선 위 숫자는 마지막 값만 적는다.
 */
export function TrendChart({
  contractPoints,
  awardPoints,
  noFloorPoints,
  line,
  lineCount,
}: {
  /** 하한율 있는 공고 중 계약 금액 기준 */
  contractPoints: ChartPoint[];
  /** 하한율 있는 공고 중 계약 전(낙찰 금액 기준) */
  awardPoints: ChartPoint[];
  /** 하한율 없는 공고 */
  noFloorPoints: ChartPoint[];
  line: ChartMedian[];
  lineCount: number;
}) {
  const [showPoints, setShowPoints] = useState(true);
  const [showSnow, setShowSnow] = useState(false);

  const all = [...contractPoints, ...awardPoints, ...noFloorPoints];
  const range = axisRange(all.map((point) => point.price));
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;
  const isOutside = (point: ChartPoint) => point.price < min || point.price > max;
  const plot = (points: ChartPoint[]): Plotted[] => points.filter((point) => !isOutside(point)).map((point) => ({ ...point, y: point.price }));
  const outside: Plotted[] = all.filter(isOutside).map((point) => ({ ...point, y: point.price > max ? max : min }));
  const lineData = line.map((row) => ({ ...row, y: Math.min(max, Math.max(min, row.median)) }));
  const lineValues = line.map((row) => row.median);
  const lastOnly = new Set(line.length ? [line.length - 1] : []);
  const times = [...all, ...line].map((row) => row.t);
  const spans = showSnow && times.length > 0 ? snowSpans(Math.min(...times), Math.max(...times)) : [];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
          <input type="checkbox" checked={showPoints} onChange={(event) => setShowPoints(event.target.checked)} className="h-3.5 w-3.5 accent-brand-navy" />
          공고 점 보기
        </label>
        <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
          <input type="checkbox" checked={showSnow} onChange={(event) => setShowSnow(event.target.checked)} className="h-3.5 w-3.5 accent-brand-navy" />
          눈 오는 달(11~3월) 칠하기
        </label>
      </div>

      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 16, right: 20, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
            {spans.map((span) => (
              <ReferenceArea key={span.x1} x1={span.x1} x2={span.x2} y1={min} y2={max} fill={CHART_BLUE} fillOpacity={0.08} stroke="none" ifOverflow="visible" />
            ))}
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as Partial<ChartPoint & ChartMedian> | undefined) : undefined;
                if (!row || row.t === undefined) return null;
                return (
                  <div className="max-w-[280px] rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm">
                    {row.label ? (
                      <>
                        <div className="font-semibold text-ink">{row.label}</div>
                        <div className="text-muted">
                          {day(row.t)} · 톤당 {won(row.price ?? 0)}
                        </div>
                      </>
                    ) : (
                      <div className="text-muted">
                        {day(row.t)}까지 최근 {row.count}건 중앙값 <b className="text-ink">{won(row.median ?? 0)}</b>
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12.5 }} />
            {showPoints && <Scatter name="실제 공급 업체(계약)" data={plot(contractPoints)} dataKey="y" fill={CHART_BLUE} fillOpacity={0.28} isAnimationActive={false} />}
            {showPoints && <Scatter name="최종 낙찰자(계약 전)" data={plot(awardPoints)} dataKey="y" fill={CHART_ORANGE} fillOpacity={0.45} shape="triangle" isAnimationActive={false} />}
            {showPoints && noFloorPoints.length > 0 && <Scatter name="하한율 없는 공고" data={plot(noFloorPoints)} dataKey="y" fill={CHART_GRAY} fillOpacity={0.5} shape="square" isAnimationActive={false} />}
            {showPoints && outside.length > 0 && <Scatter name="세로축 밖" data={outside} dataKey="y" fill={CHART_OUTSIDE} shape="diamond" isAnimationActive={false} />}
            {line.length > 0 && <Line name={`최근 ${lineCount}건 중앙값`} data={lineData} dataKey="y" stroke={CHART_BLUE} strokeWidth={2.5} dot={false} label={valueLabel(lastOnly, lineValues, CHART_BLUE)} isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {showPoints && outside.length > 0 && (
        <p className="mt-1 text-[12.5px] text-muted">
          다른 공고와 크게 동떨어진 {outside.length}건은 세로축 가장자리에 빨간 점으로 표시했습니다. 점에 마우스를 올리면 실제 값이 보입니다. 통계(중앙값, 범위)에는 그대로 들어 있습니다.
        </p>
      )}
    </div>
  );
}

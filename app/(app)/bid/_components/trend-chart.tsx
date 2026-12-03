"use client";

import { useState } from "react";
import { CartesianGrid, ComposedChart, Legend, Line, ReferenceArea, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

export type ChartPoint = { t: number; price: number; label: string };
export type ChartMedian = { t: number; median: number; count: number; month?: string };
/** y 는 그래프에 찍는 높이. 세로축을 벗어난 점은 가장자리 값이 들어간다. */
type Plotted = ChartPoint & { y: number };

/** 그래프 색. 선이 주인공이고 점은 흐리게 깐다. 업체 그래프도 같은 색을 쓴다. */
export const CHART_BLUE = "#2f66c4";
export const CHART_ORANGE = "#e0701c";
export const CHART_OUTSIDE = "#dc2626";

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

/** 겨울철(11월~이듬해 3월) 구간. 그래프 범위 안에 든 부분만 준다. */
function winterSpans(from: number, to: number): Array<{ x1: number; x2: number }> {
  const spans: Array<{ x1: number; x2: number }> = [];
  for (let year = new Date(from).getUTCFullYear() - 1; year <= new Date(to).getUTCFullYear(); year += 1) {
    const x1 = Math.max(from, Date.parse(`${year}-11-01T00:00:00+09:00`));
    const x2 = Math.min(to, Date.parse(`${year + 1}-04-01T00:00:00+09:00`));
    if (x1 < x2) spans.push({ x1, x2 });
  }
  return spans;
}

const toggle = (active: boolean) => `px-3 py-1 text-[12.5px] font-bold ${active ? "bg-brand-navy text-white" : "bg-white text-muted hover:text-brand-navy"}`;

/**
 * 월 중앙값 선이 주인공이고, 공고마다의 점은 흐리게 깐다. 세로축은 톤당 단가(부가세 제외).
 * 위 단추로 그래프와 월별 표를 바꿔 보고, 공고 점과 겨울철 칠하기를 켜고 끈다.
 */
export function TrendChart({ contractPoints, awardPoints, medians }: { contractPoints: ChartPoint[]; awardPoints: ChartPoint[]; medians: ChartMedian[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [showPoints, setShowPoints] = useState(true);
  const [showWinter, setShowWinter] = useState(false);

  const range = axisRange([...contractPoints, ...awardPoints].map((point) => point.price));
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;
  const isOutside = (point: ChartPoint) => point.price < min || point.price > max;
  const plot = (points: ChartPoint[]): Plotted[] => points.filter((point) => !isOutside(point)).map((point) => ({ ...point, y: point.price }));
  const outside: Plotted[] = [...contractPoints, ...awardPoints].filter(isOutside).map((point) => ({ ...point, y: point.price > max ? max : min }));
  // 월 중앙값도 범위를 벗어나면 가장자리에 붙인다.
  const medianLine = medians.map((row) => ({ ...row, y: Math.min(max, Math.max(min, row.median)) }));
  const medianValues = medians.map((row) => row.median);
  const times = [...contractPoints, ...awardPoints, ...medians].map((row) => row.t);
  const winters = showWinter && times.length > 0 ? winterSpans(Math.min(...times), Math.max(...times)) : [];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="보기" className="inline-flex overflow-hidden rounded-md border border-line">
          <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")} className={toggle(view === "chart")}>
            그래프
          </button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")} className={`border-l border-line ${toggle(view === "table")}`}>
            월별 표
          </button>
        </div>
        {view === "chart" && (
          <>
            <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <input type="checkbox" checked={showPoints} onChange={(event) => setShowPoints(event.target.checked)} className="h-3.5 w-3.5 accent-brand-navy" />
              공고 점 보기
            </label>
            <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <input type="checkbox" checked={showWinter} onChange={(event) => setShowWinter(event.target.checked)} className="h-3.5 w-3.5 accent-brand-navy" />
              겨울철(11~3월) 칠하기
            </label>
          </>
        )}
      </div>

      {view === "table" ? (
        <div className="max-h-[360px] overflow-auto rounded-lg border border-line">
          <table className="w-full border-collapse text-[13.5px]">
            <thead className="sticky top-0 bg-canvas">
              <tr className="border-b border-line text-left text-[12.5px] text-faint">
                <th className="px-3 py-2 font-semibold">달</th>
                <th className="px-3 py-2 text-right font-semibold">월 중앙값(톤당)</th>
                <th className="px-3 py-2 text-right font-semibold">전달 대비</th>
                <th className="px-3 py-2 text-right font-semibold">공고</th>
              </tr>
            </thead>
            <tbody>
              {[...medians].reverse().map((row, reversedIndex) => {
                const index = medians.length - 1 - reversedIndex;
                const before = index > 0 ? medians[index - 1].median : null;
                const change = before ? ((row.median - before) / before) * 100 : null;
                return (
                  <tr key={row.t} className="border-b border-line-soft last:border-b-0">
                    <td className="px-3 py-1.5 text-ink">{row.month ?? day(row.t)}</td>
                    <td className="px-3 py-1.5 text-right font-semibold text-ink">{won(row.median)}</td>
                    <td className="px-3 py-1.5 text-right text-muted">{change === null ? "-" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`}</td>
                    <td className="px-3 py-1.5 text-right text-muted">{row.count}건</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-[360px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart margin={{ top: 16, right: 20, bottom: 4, left: 8 }}>
              <CartesianGrid stroke="#e5e9f0" vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
              <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
              {winters.map((span) => (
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
                          {row.month ? `${row.month} ` : ""}월 중앙값 <b className="text-ink">{won(row.median ?? 0)}</b> ({row.count}건)
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12.5 }} />
              {showPoints && <Scatter name="실제 공급 업체(계약)" data={plot(contractPoints)} dataKey="y" fill={CHART_BLUE} fillOpacity={0.28} isAnimationActive={false} />}
              {showPoints && <Scatter name="최종 낙찰자(계약 전)" data={plot(awardPoints)} dataKey="y" fill={CHART_ORANGE} fillOpacity={0.45} shape="triangle" isAnimationActive={false} />}
              {showPoints && outside.length > 0 && <Scatter name="세로축 밖" data={outside} dataKey="y" fill={CHART_OUTSIDE} shape="diamond" isAnimationActive={false} />}
              <Line name="월 중앙값" data={medianLine} dataKey="y" stroke={CHART_BLUE} strokeWidth={2.5} dot={{ r: 3, fill: CHART_BLUE }} label={valueLabel(labelIndexes(medianValues), medianValues, CHART_BLUE)} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {view === "chart" && showPoints && outside.length > 0 && (
        <p className="mt-1 text-[12.5px] text-muted">
          다른 공고와 크게 동떨어진 {outside.length}건은 세로축 가장자리에 빨간 점으로 표시했습니다. 점에 마우스를 올리면 실제 값이 보입니다. 통계(중앙값, 범위)에는 그대로 들어 있습니다.
        </p>
      )}
    </div>
  );
}

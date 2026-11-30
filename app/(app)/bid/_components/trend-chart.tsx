"use client";

import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

export type ChartPoint = { t: number; price: number; label: string };
export type ChartMedian = { t: number; median: number; count: number };
/** y 는 그래프에 찍는 높이. 세로축을 벗어난 점은 가장자리 값이 들어간다. */
type Plotted = ChartPoint & { y: number };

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

/** 공고마다 점 하나, 월별 중앙값은 선. 세로축은 톤당 단가(부가세 제외). */
export function TrendChart({ contractPoints, awardPoints, medians }: { contractPoints: ChartPoint[]; awardPoints: ChartPoint[]; medians: ChartMedian[] }) {
  const range = axisRange([...contractPoints, ...awardPoints].map((point) => point.price));
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;
  const isOutside = (point: ChartPoint) => point.price < min || point.price > max;
  const plot = (points: ChartPoint[]): Plotted[] => points.filter((point) => !isOutside(point)).map((point) => ({ ...point, y: point.price }));
  const outside: Plotted[] = [...contractPoints, ...awardPoints].filter(isOutside).map((point) => ({ ...point, y: point.price > max ? max : min }));
  // 월 중앙값도 범위를 벗어나면 가장자리에 붙인다.
  const medianLine = medians.map((row) => ({ ...row, y: Math.min(max, Math.max(min, row.median)) }));

  return (
    <div>
      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" strokeDasharray="3 3" />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} />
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
                        월 중앙값 {won(row.median ?? 0)} ({row.count}건)
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12.5 }} />
            <Scatter name="실제 공급 업체(계약)" data={plot(contractPoints)} dataKey="y" fill="#1f3a6e" isAnimationActive={false} />
            <Scatter name="최종 낙찰자(계약 전)" data={plot(awardPoints)} dataKey="y" fill="#9db4d6" shape="triangle" isAnimationActive={false} />
            {outside.length > 0 && <Scatter name="세로축 밖" data={outside} dataKey="y" fill="#dc2626" shape="diamond" isAnimationActive={false} />}
            <Line name="월 중앙값" data={medianLine} dataKey="y" stroke="#d97706" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {outside.length > 0 && (
        <p className="mt-1 text-[12.5px] text-muted">
          다른 공고와 크게 동떨어진 {outside.length}건은 세로축 가장자리에 빨간 점으로 표시했습니다. 점에 마우스를 올리면 실제 값이 보입니다. 통계(중앙값, 범위)에는 그대로 들어 있습니다.
        </p>
      )}
    </div>
  );
}

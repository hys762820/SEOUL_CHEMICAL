"use client";

import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

export type ChartPoint = { t: number; price: number; label: string };
export type ChartMedian = { t: number; median: number; count: number };

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 공고마다 점 하나, 월별 중앙값은 선. 세로축은 톤당 단가(부가세 제외). */
export function TrendChart({ contractPoints, awardPoints, medians }: { contractPoints: ChartPoint[]; awardPoints: ChartPoint[]; medians: ChartMedian[] }) {
  return (
    <div className="h-[360px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
          <CartesianGrid stroke="#e5e9f0" strokeDasharray="3 3" />
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
          <YAxis dataKey="price" type="number" domain={["auto", "auto"]} tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} />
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
          <Scatter name="실제 공급 업체(계약)" data={contractPoints} dataKey="price" fill="#1f3a6e" isAnimationActive={false} />
          <Scatter name="최종 낙찰자(계약 전)" data={awardPoints} dataKey="price" fill="#9db4d6" shape="triangle" isAnimationActive={false} />
          <Line name="월 중앙값" data={medians} dataKey="median" stroke="#d97706" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

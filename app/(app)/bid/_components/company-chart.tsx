"use client";

import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { axisRange, CHART_BLUE, CHART_ORANGE, CHART_OUTSIDE, labelIndexes, valueLabel } from "./trend-chart";

export type CompanyPoint = { t: number; price: number; label: string };
export type WinnerMedian = { t: number; median: number; count: number };

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 한 업체가 쓴 톤당 단가(점)와, 같은 개찰들의 낙찰 단가 월 중앙값(선). 세로축은 톤당 단가(부가세 제외). */
export function CompanyChart({ wonPoints, lostPoints, winnerMedians }: { wonPoints: CompanyPoint[]; lostPoints: CompanyPoint[]; winnerMedians: WinnerMedian[] }) {
  const range = axisRange([...wonPoints, ...lostPoints].map((point) => point.price));
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;
  const inside = (points: CompanyPoint[]) => points.filter((point) => point.price >= min && point.price <= max).map((point) => ({ ...point, y: point.price }));
  // 세로축을 벗어난 투찰은 가장자리에 빨간 점으로 찍는다(단가 추세 그래프와 같다).
  const outside = [...wonPoints, ...lostPoints].filter((point) => point.price < min || point.price > max).map((point) => ({ ...point, y: point.price > max ? max : min }));
  const line = winnerMedians.map((row) => ({ ...row, y: Math.min(max, Math.max(min, row.median)) }));
  const medianValues = winnerMedians.map((row) => row.median);

  return (
    <div>
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 16, right: 20, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as Partial<CompanyPoint & WinnerMedian> | undefined) : undefined;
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
                        낙찰 단가 월 중앙값 {won(row.median ?? 0)} ({row.count}건)
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12.5 }} />
            <Scatter name="낙찰받은 투찰" data={inside(wonPoints)} dataKey="y" fill={CHART_BLUE} isAnimationActive={false} />
            <Scatter name="낙찰받지 못한 투찰" data={inside(lostPoints)} dataKey="y" fill={CHART_BLUE} fillOpacity={0.3} shape="triangle" isAnimationActive={false} />
            {outside.length > 0 && <Scatter name="세로축 밖" data={outside} dataKey="y" fill={CHART_OUTSIDE} shape="diamond" isAnimationActive={false} />}
            <Line name="같은 개찰의 낙찰 단가(월 중앙값)" data={line} dataKey="y" stroke={CHART_ORANGE} strokeWidth={2.5} dot={{ r: 3, fill: CHART_ORANGE }} label={valueLabel(labelIndexes(medianValues), medianValues, CHART_ORANGE)} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {outside.length > 0 && (
        <p className="mt-1 text-[12.5px] text-muted">
          다른 투찰과 크게 동떨어진 {outside.length}건은 세로축 가장자리에 빨간 점으로 표시했습니다. 점에 마우스를 올리면 실제 값이 보입니다. 통계에는 그대로 들어 있습니다.
        </p>
      )}
    </div>
  );
}

"use client";

import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisRange, type ChartMedian } from "./trend-chart";

export type CompareSeries = { name: string; color: string; dashed: boolean; medians: ChartMedian[] };

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 선의 마지막 달에만 값을 적는다. */
function lastLabel(values: number[], color: string) {
  function LastLabel(props: { x?: number | string; y?: number | string; index?: number }) {
    if (props.index !== values.length - 1) return <g />;
    return (
      <text x={Number(props.x)} y={Number(props.y) - 9} textAnchor="end" fontSize={12} fontWeight={700} fill={color} stroke="#fff" strokeWidth={3} paintOrder="stroke">
        {Math.round(values[values.length - 1]).toLocaleString("ko-KR")}
      </text>
    );
  }
  return LastLabel;
}

/**
 * 품목을 여러 개 골랐을 때의 단가 추세. 품목마다 월 중앙값 선 하나를 같은 세로축(톤당 단가, 부가세 제외)에 그린다.
 * 공고마다의 점은 그리지 않는다. 품목 하나의 자세한 그래프는 TrendChart 가 그린다.
 */
export function TrendCompareChart({ series }: { series: CompareSeries[] }) {
  // 품목마다 단가 수준이 달라, 동떨어진 달은 품목 안에서만 가려내고 세로축은 모든 품목의 범위를 덮게 잡는다.
  const ranges = series.map((one) => axisRange(one.medians.map((row) => row.median))).filter((range) => range !== null);
  const min = ranges.length ? Math.min(...ranges.map((range) => range.min)) : 0;
  const max = ranges.length ? Math.max(...ranges.map((range) => range.max)) : 1;
  const outside = series.reduce((count, one) => count + one.medians.filter((row) => row.median < min || row.median > max).length, 0);

  return (
    <div>
      <div className="h-[380px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 16, right: 20, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e5e9f0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fontSize: 12 }} allowDuplicatedCategory={false} />
            <YAxis dataKey="y" type="number" domain={[min, max]} allowDataOverflow tickFormatter={(value: number) => `${Math.round(value / 1000).toLocaleString("ko-KR")}천`} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as (ChartMedian & { name: string }) | undefined) : undefined;
                if (!row) return null;
                return (
                  <div className="max-w-[280px] rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm">
                    <div className="font-semibold text-ink">{row.name}</div>
                    <div className="text-muted">
                      {row.month ? `${row.month} ` : ""}월 중앙값 <b className="text-ink">{won(row.median)}</b> ({row.count}건)
                    </div>
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12.5 }} />
            {series.map((one) => {
              const values = one.medians.map((row) => row.median);
              // 세로축을 벗어난 달은 가장자리에 붙인다. 마우스를 올리면 실제 값이 보인다.
              const data = one.medians.map((row) => ({ ...row, name: one.name, y: Math.min(max, Math.max(min, row.median)) }));
              return (
                <Line
                  key={one.name}
                  name={one.name}
                  data={data}
                  dataKey="y"
                  stroke={one.color}
                  strokeWidth={2.5}
                  strokeDasharray={one.dashed ? "6 4" : undefined}
                  dot={{ r: 3, fill: one.color }}
                  label={lastLabel(values, one.color)}
                  isAnimationActive={false}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {outside > 0 && <p className="mt-1 text-[12.5px] text-muted">다른 달과 크게 동떨어진 {outside}개 달은 세로축 가장자리에 붙여 그렸습니다. 점에 마우스를 올리면 실제 값이 보입니다.</p>}
    </div>
  );
}

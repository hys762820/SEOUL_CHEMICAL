"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type MouseEvent } from "react";
import { CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Scatter, XAxis, YAxis } from "recharts";
import { HelpTip } from "./help-tip";
import { axisRange, CHART_BLUE, CHART_OUTSIDE, monthLabel, monthTicks } from "./trend-chart";

/** 우리 회사 점 색. 상대 업체(파랑)와 한눈에 갈리게 주황을 쓴다. */
export const CHART_US = "#e0701c";

export type BidPoint = { t: number; price: number; label: string; won: boolean; tons?: number | null; /** 누르면 갈 개찰 결과 */ resultId?: number };
/** 한 업체의 그래프 자료. 점 하나가 투찰 하나다. */
export type CompanySeries = { name: string; points: BidPoint[] };
/** both 를 켜면 두 업체가 같은 공고에 투찰한 점만 남긴다 */
export type ChartShow = { them: boolean; us: boolean; both: boolean };

/** 커서에서 이 거리(픽셀) 안에 있는 점만 고른다(단가 추세와 같다) */
const HOVER_RADIUS = 20;

const won = (value: number) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 그래프에 찍는 투찰 하나. y 는 찍는 높이(세로축 밖이면 가장자리), i 는 커서로 고를 때 쓰는 번호. */
type Plotted = BidPoint & { y: number; series: string; side: "them" | "us"; color: string; outside: boolean; i: number };

/** 두 업체가 같은 공고에 투찰한 짝을 잇는 선 색 */
const PAIR_LINE = "#9ca3af";

/** 투찰 점. 낙찰받은 투찰은 진한 동그라미, 받지 못한 투찰은 흐린 세모, 세로축 밖은 빨간 마름모. 마우스를 올린 점은 진한 테두리를 두른다. */
function Dot(props: { cx?: number; cy?: number; payload?: Plotted; active?: boolean }) {
  const { cx, cy, payload, active } = props;
  if (cx === undefined || cy === undefined || !payload) return <g />;
  const outline = active ? { stroke: "#1f2937", strokeWidth: 2 } : { stroke: "#fff", strokeWidth: payload.won ? 1 : 0 };
  if (payload.outside) {
    return <path data-dot={payload.i} d={`M${cx},${cy - 7.5}L${cx + 7.5},${cy}L${cx},${cy + 7.5}L${cx - 7.5},${cy}Z`} fill={CHART_OUTSIDE} {...outline} />;
  }
  if (payload.won) return <circle data-dot={payload.i} cx={cx} cy={cy} r={6.5} fill={payload.color} fillOpacity={active ? 1 : 0.85} {...outline} />;
  return <path data-dot={payload.i} d={`M${cx},${cy - 7}L${cx + 7},${cy + 5.5}L${cx - 7},${cy + 5.5}Z`} fill={payload.color} fillOpacity={active ? 0.9 : 0.45} {...outline} />;
}

/** 정보 상자에 적는 투찰 하나 */
function TipBlock({ point }: { point: Plotted }) {
  return (
    <>
      <div className="font-semibold text-ink">{point.label}</div>
      <div className="whitespace-nowrap text-muted">
        {day(point.t)} · {point.tons ? `${Math.round(point.tons).toLocaleString("ko-KR")}톤` : "톤수 모름"} · 톤당 <b className="text-ink">{won(point.price)}</b>
      </div>
      <div className="whitespace-nowrap text-muted">
        {point.series} · {point.won ? "낙찰" : "낙찰받지 못함"}
        {point.outside && " · 세로축 밖"}
      </div>
    </>
  );
}

/**
 * 업체 상세의 그래프. 상대 업체와 우리 회사가 쓴 톤당 투찰 단가를 점으로 찍고 따로 켜고 끈다. 선은 긋지 않는다(단가 추세와 같다).
 * 두 업체가 같은 공고에 투찰했으면 두 점을 회색 세로선으로 잇고, 커서를 대면 짝도 함께 표시하고 정보 상자에 같은 형식으로 보여 준다(상대 업체가 위, 우리 회사가 아래).
 * 커서에서 가장 가까운 점 하나를 골라 정보와 세로 점선을 보여 주고, 투찰 점을 누르면 그 개찰 결과로 간다(단가 추세와 같다).
 * 업체 투찰은 단위를 잘못 쓴 듯한 동떨어진 값이 있어, 세로축은 가운데 값들로 잡고 밖의 투찰은 가장자리에 빨간 마름모로 둔다.
 * show.both 이면 짝이 있는 점만 그린다(두 업체 단추가 함께 켜져 있을 때만 의미가 있다).
 * 그래프 읽는 법(note 와 세로축 밖 설명)은 범례 줄 끝 (i)에 마우스를 올리면 보인다.
 * 가로축과 세로축은 켜고 끄는 것과 상관없이 두 업체 전체로 잡아, 단추를 눌러도 점이 제자리에 있다.
 */
export function CompanyCompareChart({ them, us, show, note }: { them: CompanySeries; us: CompanySeries | null; show: ChartShow; /** 범례 끝 (i)에 넣을 설명. 문장 하나가 한 줄이다 */ note?: string[] }) {
  const [hover, setHover] = useState<{ i: number; x: number; y: number; width: number; top: number; bottom: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const companyPoints = [...them.points, ...(us?.points ?? [])];
  const times = companyPoints.map((row) => row.t);
  if (times.length === 0) return <p className="py-10 text-center text-muted">톤당 단가를 계산할 수 있는 유효 투찰이 없습니다.</p>;
  const from = Math.min(...times);
  const to = Math.max(...times);

  const range = axisRange(companyPoints.map((point) => point.price));
  const min = range?.min ?? 0;
  const max = range?.max ?? 1;

  const visible = [show.them ? { ...them, side: "them" as const, color: CHART_BLUE } : null, show.us && us ? { ...us, side: "us" as const, color: CHART_US } : null].filter((one) => one !== null);
  if (visible.length === 0) return <p className="py-16 text-center text-muted">위 단추에서 볼 그래프를 고르세요.</p>;
  // 떨어진 투찰을 먼저 그려 낙찰받은 투찰이 위에 오게 한다. 여러 묶음으로 나누면 커서가 점을 제대로 찾지 못해 한 묶음으로 그린다.
  const plotted: Plotted[] = [false, true]
    .flatMap((wonFirst) =>
      visible.flatMap((one) =>
        one.points
          .filter((point) => point.won === wonFirst)
          .map((point) => {
            const outside = point.price < min || point.price > max;
            return { ...point, series: one.name, side: one.side, color: one.color, outside, y: outside ? (point.price > max ? max : min) : point.price };
          }),
      ),
    )
    .map((point, i) => ({ ...point, i }));
  // 두 업체가 같은 공고(개찰 결과)에 투찰했으면 짝을 지어, 그래프에는 가는 세로선으로 잇고 커서를 대면 둘을 함께 보여 준다.
  const partner = new Map<number, Plotted>();
  const pairs: [Plotted, Plotted][] = [];
  const themByResult = new Map<number, Plotted>();
  for (const point of plotted) if (point.side === "them" && point.resultId && !themByResult.has(point.resultId)) themByResult.set(point.resultId, point);
  for (const point of plotted) {
    const other = point.side === "us" && point.resultId ? themByResult.get(point.resultId) : undefined;
    if (!other || partner.has(other.i)) continue;
    partner.set(point.i, other);
    partner.set(other.i, point);
    pairs.push([other, point]);
  }
  // 같이 투찰한 공고만 볼 때는 짝이 있는 점만 그린다. i 는 plotted 의 번호 그대로 두어 커서로 고를 때 쓴다.
  const onlyPairs = show.both && show.them && show.us && us !== null;
  const drawn = onlyPairs ? plotted.filter((point) => partner.has(point.i)) : plotted;
  const outsideCount = drawn.filter((point) => point.outside).length;
  if (onlyPairs && drawn.length === 0) return <p className="py-16 text-center text-muted">이 조건에서 두 업체가 같은 공고에 투찰한 내역이 없습니다.</p>;

  // 차트는 커서의 가로 위치(날짜)로만 점을 골라 같은 날짜 줄의 엉뚱한 점이 잡힌다. 그래서 가로·세로 거리가 가장 가까운 점을 직접 고른다.
  const pickNearest = (event: MouseEvent<HTMLDivElement>) => {
    const box = boxRef.current;
    if (!box) return;
    const frame = box.getBoundingClientRect();
    let best: { i: number; x: number; y: number; distance: number } | null = null;
    for (const dot of box.querySelectorAll<SVGElement>("[data-dot]")) {
      const rect = dot.getBoundingClientRect();
      const x = rect.left + rect.width / 2 - frame.left;
      const y = rect.top + rect.height / 2 - frame.top;
      const distance = Math.hypot(x - (event.clientX - frame.left), y - (event.clientY - frame.top));
      if (distance <= HOVER_RADIUS && (!best || distance < best.distance)) best = { i: Number(dot.dataset.dot), x, y, distance };
    }
    const grid = box.querySelector(".recharts-cartesian-grid")?.getBoundingClientRect();
    const top = grid ? grid.top - frame.top : 0;
    const bottom = grid ? grid.bottom - frame.top : frame.height;
    setHover(best ? { i: best.i, x: best.x, y: best.y, width: frame.width, top, bottom } : null);
  };
  const row = hover ? plotted[hover.i] : null;
  const pair = row ? partner.get(row.i) : undefined;
  // 짝이 있으면 정보 상자에서 어느 점에 커서를 댔든 상대 업체를 위에, 우리 회사를 아래에 둔다.
  const [first, second] = row && pair && row.side === "us" ? [pair, row] : [row, pair];
  const href = row?.resultId ? `/bid/result/detail?id=${row.resultId}` : null;
  const boxAt = hover ? { top: Math.max(0, hover.y - 20), ...(hover.x > hover.width - 300 ? { right: hover.width - hover.x + 14 } : { left: hover.x + 14 }) } : undefined;

  return (
    <div>
      {/* 축 이름. 세로로 돌린 한글은 읽기 어려워 세로축 이름은 위에 가로로, 가로축 이름은 눈금 아래 가운데에 둔다(단가 추세와 같다) */}
      <div className="-mb-2 pl-1 text-[12px] text-faint">톤당 투찰 단가 (원, 부가세 제외)</div>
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
            {pairs.map(([a, b]) => (
              <ReferenceLine key={`${a.i}-${b.i}`} segment={[{ x: a.t, y: a.y }, { x: b.t, y: b.y }]} stroke={PAIR_LINE} strokeWidth={row && (row.i === a.i || row.i === b.i) ? 2 : 1.2} strokeOpacity={0.8} />
            ))}
            {drawn.length > 0 && (
              <Scatter
                data={drawn}
                dataKey="y"
                shape={(props: { payload?: Plotted }) => <Dot {...props} active={hover !== null && (props.payload?.i === hover.i || props.payload?.i === pair?.i)} />}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
        {hover && row && (
          <div className="pointer-events-none absolute border-l border-dashed border-gray-400" style={{ left: hover.x, top: hover.top, height: hover.bottom - hover.top }} />
        )}
        {first && (
          <div className="pointer-events-none absolute z-10 max-w-[300px] rounded-md border border-line bg-white px-3 py-2 text-[12.5px] shadow-sm" style={boxAt}>
            <TipBlock point={first} />
            {second && (
              <div className="mt-1.5 border-t border-line-soft pt-1.5">
                <TipBlock point={second} />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="-mt-1 pl-16 text-center text-[12px] text-faint">개찰일</div>
      <div className="mt-2.5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
        <span>● 낙찰받은 투찰</span>
        {visible.length > 0 && <span>▲ 낙찰받지 못한 투찰</span>}
        {pairs.length > 0 && <span>│ 같은 공고에 둘 다 투찰 {pairs.length}건</span>}
        {outsideCount > 0 && <span style={{ color: CHART_OUTSIDE }}>◆ 세로축 밖 {outsideCount}건</span>}
        {(note?.length || outsideCount > 0) && (
          <HelpTip label="그래프">
            {[...(note ?? []), ...(outsideCount > 0 ? ["빨간 마름모는 동떨어진 값이라 세로축 끝에 두었습니다.", "통계에는 그대로 들어 있습니다."] : [])].map((sentence) => (
              <span key={sentence} className="block md:whitespace-nowrap">
                {sentence}
              </span>
            ))}
          </HelpTip>
        )}
      </div>
    </div>
  );
}

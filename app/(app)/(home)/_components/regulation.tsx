// 규제 동향 카드: 숫자 3칸(최근 7일, 가는 세로선), 아래 옅은 하늘 상자에 가장 가까운 기한 1건(남색 D-N 표 · 날짜 종류 · 품목, 아래 이름). 자동 확인이 3일 넘게 실패하면 노란 경고.
// 2026-12-06 담당자가 준 그림대로 다시 배치.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { Box, Card, LoadFailed, Stat, Stats } from "./card";

export async function RegulationCard({ delay = 0 }: { delay?: number }) {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
  const first = deadlines.ok ? deadlines.value[0] : undefined;
  return (
    <Card icon="regulation" title="규제 동향" meta="최근 7일" href="/regulation" linkLabel="규제" delay={delay}>
      {summary.ok ? (
        <>
          {summary.value.checkFailing && (
            <p role="alert" className="mb-2 truncate rounded-lg bg-[#fff6e5] px-2.5 py-1 text-[11.5px] font-semibold text-[#8a5300]" title={summary.value.failingSources.join(", ")}>
              ⚠ 자동 확인 3일 넘게 실패: {summary.value.failingSources.join(", ")}
            </p>
          )}
          <Stats>
            {summary.value.cards.map((c) => (
              <Stat key={c.key} label={c.title} value={c.count} unit="건" href={c.href} />
            ))}
          </Stats>
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      <div className="mt-auto pt-4">
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : !first ? (
          <Box>
            <p className="text-[12px] font-semibold text-muted">가장 가까운 기한</p>
            <p className="mt-1 text-[12.5px] text-faint">30일 안에 다가오는 기한이 없습니다.</p>
          </Box>
        ) : (
          <Link href={first.href} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-brand-sky">
            <Box tone="sky" className="transition-colors group-hover:bg-[#e4effa]">
              <p className="flex min-w-0 items-center gap-2 text-[11.5px] font-semibold text-[#2c5d8f]">
                <span className="flex-none rounded-md bg-brand-navy px-1.5 text-[11px] leading-[19px] font-bold text-white tabular-nums">
                  {first.dDay <= 0 ? "D-day" : `D-${first.dDay}`}
                </span>
                <span className="min-w-0 truncate">
                  {Number(first.date.slice(5, 7))}월 {Number(first.date.slice(8, 10))}일 {first.kind} · {first.items}
                </span>
              </p>
              <p className="mt-1.5 truncate text-[14px] font-bold tracking-[-0.01em] text-ink group-hover:text-brand-navy" title={first.name}>
                {first.name}
              </p>
            </Box>
          </Link>
        )}
      </div>
    </Card>
  );
}

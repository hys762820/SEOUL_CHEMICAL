// 규제 카드: 숫자 3칸(최근 7일, 가는 세로선), 가장 가까운 기한(달력 쪽지 모양)만 보여 준다(담당자 요청: 이 정도 정보면 된다). 자동 확인이 3일 넘게 실패하면 노란 경고.
// 숫자 칸에는 색 점을 두지 않는다(색이 많아 지저분해 보임, 2026-12-06). 기한 종류(의견 마감 등)는 이름 아래 작은 줄에 둔다.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { Card, DDay, Empty, Foot, FOOT_ROW, LoadFailed, Stat, Stats } from "./card";

export async function RegulationCard({ delay = 0 }: { delay?: number }) {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
  const first = deadlines.ok ? deadlines.value[0] : undefined;
  return (
    <Card icon="regulation" title="규제" meta="최근 7일" href="/regulation" linkLabel="규제" delay={delay}>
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

      <Foot title="가장 가까운 기한">
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : !first ? (
          <Empty className="text-left">30일 안에 다가오는 기한이 없습니다.</Empty>
        ) : (
          <Link href={first.href} className={FOOT_ROW}>
            {/* 달력 쪽지: 위 보라 띠에 월, 아래 큰 날짜 */}
            <span className="flex w-10 flex-none flex-col overflow-hidden rounded-lg bg-white text-center ring-1 ring-[#e2dcfb]" aria-hidden="true">
              <span className="bg-[#6a4ce2] text-[10px] leading-[15px] font-bold text-white">{Number(first.date.slice(5, 7))}월</span>
              <span className="text-[16px] leading-[24px] font-extrabold text-ink tabular-nums">{Number(first.date.slice(8, 10))}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] leading-snug font-semibold text-ink group-hover:text-brand-navy" title={first.name}>
                {first.name}
              </span>
              <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                <b className="font-semibold text-[#6a4ce2]">{first.kind}</b> · {first.items}
              </span>
            </span>
            <DDay days={first.dDay} />
          </Link>
        )}
      </Foot>
    </Card>
  );
}

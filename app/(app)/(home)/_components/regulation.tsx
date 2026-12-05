// 규제 카드: 숫자 3칸(최근 7일, 가는 세로선), 가장 가까운 기한(달력 쪽지 모양)만 보여 준다(담당자 요청: 이 정도 정보면 된다). 자동 확인이 3일 넘게 실패하면 노란 경고.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { Card, DDay, Empty, LoadFailed, Stat, Stats } from "./card";

/** 숫자 칩의 색 점 */
const DOT = { regulation: "#6a4ce2", law: "#1c96cc", overseas: "#00b894" } as const;

export async function RegulationCard({ delay = 0 }: { delay?: number }) {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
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
              <Stat key={c.key} label={c.title} value={c.count} unit="건" href={c.href} dot={DOT[c.key]} />
            ))}
          </Stats>
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      <div className="mt-auto pt-4">
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : deadlines.value.length === 0 ? (
          <Empty>30일 안에 다가오는 기한이 없습니다.</Empty>
        ) : (
          // 가장 가까운 기한: 왼쪽 하늘색 선으로만 강조
          <Link
              href={deadlines.value[0].href}
              className="group flex items-center gap-3.5 rounded-xl bg-[#f7f5fe] p-3 transition-colors hover:bg-[#efebfd] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              {/* 달력 쪽지: 위 띠에 월, 아래 큰 날짜 */}
              <span className="flex w-12 flex-none flex-col overflow-hidden rounded-lg bg-white text-center shadow-[0_1px_3px_rgba(106,76,226,0.18)] ring-1 ring-[#e2dcfb]" aria-hidden="true">
                <span className="bg-[#6a4ce2] text-[10.5px] leading-[18px] font-bold text-white">{Number(deadlines.value[0].date.slice(5, 7))}월</span>
                <span className="text-[20px] leading-[30px] font-extrabold text-ink tabular-nums">{Number(deadlines.value[0].date.slice(8, 10))}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-[11.5px] font-semibold text-[#6a4ce2]">가장 가까운 기한 · {deadlines.value[0].kind}</span>
                <span className="mt-0.5 block truncate text-[14px] font-semibold text-ink group-hover:text-brand-navy" title={deadlines.value[0].name}>
                  {deadlines.value[0].name}
                </span>
                <span className="block truncate text-[11.5px] text-faint">{deadlines.value[0].items}</span>
              </span>
              <DDay days={deadlines.value[0].dDay} className="text-[13px]" />
            </Link>
        )}
      </div>
    </Card>
  );
}

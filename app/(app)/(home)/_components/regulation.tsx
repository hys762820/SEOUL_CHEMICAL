// 규제 카드: 숫자 3칸(최근 7일, 가는 세로선), 가장 가까운 기한(왼쪽 하늘색 선), 다음 기한 3건. 자동 확인이 3일 넘게 실패하면 노란 경고.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { shortDate } from "../_lib/format";
import { Card, DDay, Empty, LoadFailed, Stat, Stats } from "./card";

/** 숫자 칩의 색 점 */
const DOT = { regulation: "#6a4ce2", law: "#1c96cc", overseas: "#00b894" } as const;

/** 가장 가까운 기한 아래에 더 보여 줄 기한 수 */
const LIST_LIMIT = 3;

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

      <div className="mt-4 flex flex-1 flex-col border-t border-line-soft pt-3">
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : deadlines.value.length === 0 ? (
          <Empty>30일 안에 다가오는 기한이 없습니다.</Empty>
        ) : (
          <>
            {/* 가장 가까운 기한: 왼쪽 하늘색 선으로만 강조 */}
            <Link
              href={deadlines.value[0].href}
              className="group relative flex items-center gap-3 rounded-xl bg-[#f5f9fd] py-3 pr-3 pl-4 transition-colors hover:bg-[#eaf4fb] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <span className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-brand-sky" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="text-[11.5px] font-semibold text-brand-sky">가장 가까운 기한 · {deadlines.value[0].kind}</span>
                <span className="mt-0.5 block truncate text-[14px] font-semibold text-ink group-hover:text-brand-navy" title={deadlines.value[0].name}>
                  {deadlines.value[0].name}
                </span>
                <span className="block truncate text-[11.5px] text-faint">
                  {deadlines.value[0].items} · {shortDate(deadlines.value[0].date)}
                </span>
              </span>
              <DDay days={deadlines.value[0].dDay} className="text-[13px]" />
            </Link>
            <ul className="mt-1 divide-y divide-line-soft">
              {deadlines.value.slice(1, LIST_LIMIT + 1).map((d) => (
                <li key={`${d.kind}-${d.name}-${d.date}`}>
                  <Link href={d.href} className="group -mx-2.5 flex items-center gap-2 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-[#f6f8fc]" title={`${d.kind} · ${d.items}`}>
                    <span className="w-11 flex-none text-[11.5px] text-faint tabular-nums">{shortDate(d.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink group-hover:text-brand-navy">{d.name}</span>
                    <DDay days={d.dDay} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}

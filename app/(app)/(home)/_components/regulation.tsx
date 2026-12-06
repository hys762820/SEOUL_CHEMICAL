// 규제 동향 카드(2026-12-06 담당자 요청으로 다시 짬: 가운데 빈 곳을 줄이고, 바뀐 규제가 없을 때가 보통이라는 점을 반영).
//   위: 최근 7일 상태 한 줄
//     - 바뀐 것이 없으면 초록 체크 '최근 7일 바뀐 규제 없음' + 옅은 0건 표시(늘 보는 화면이라 차분하게)
//     - 있으면 하늘 바탕 한 줄 '최근 7일 바뀐 규제 N건' + 바뀐 종류만 작은 표(건수, 누르면 그 탭)
//   아래: '다가오는 기한' 목록(30일 안, 가까운 순. 화면 높이에 따라 2~4건): D-N · 이름 · 날짜와 종류. 없으면 한 줄 안내.
//   자동 확인이 3일 넘게 실패하면 맨 위 노란 경고.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { Card, DBadge, LAST_ROW_SHORT, LIST_ROW, LoadFailed } from "./card";
import { CountUp } from "./motion";

/** 기한 목록 최대 건수(화면이 낮으면 card.tsx LAST_ROW_SHORT 로 줄인다) */
const DEADLINE_LIMIT = 4;
export async function RegulationCard({ delay = 0 }: { delay?: number }) {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
  return (
    <Card icon="regulation" title="규제 동향" meta="최근 7일" href="/regulation" linkLabel="규제" delay={delay}>
      {summary.ok ? (
        <>
          {summary.value.checkFailing && (
            <p role="alert" className="mb-2 truncate rounded-lg bg-[#fff6e5] px-2.5 py-1 text-[11.5px] font-semibold text-[#8a5300]" title={summary.value.failingSources.join(", ")}>
              ⚠ 자동 확인 3일 넘게 실패: {summary.value.failingSources.join(", ")}
            </p>
          )}
          <Status summary={summary.value} />
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      <div className="mt-3.5">
        <p className="mb-1 flex items-center justify-between text-[12px] font-semibold text-muted">
          다가오는 기한
          <span className="text-[11px] font-normal text-faint">30일 안</span>
        </p>
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : deadlines.value.length === 0 ? (
          <p className="rounded-lg bg-[#f6f8fb] px-3 py-2 text-[12.5px] text-faint">30일 안에 다가오는 기한이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {deadlines.value.slice(0, DEADLINE_LIMIT).map((d) => (
              <li key={`${d.kind}-${d.name}-${d.date}`} className={LAST_ROW_SHORT}>
                <Link href={d.href} className={LIST_ROW} title={`${d.name} · ${d.items}`}>
                  <DBadge days={d.dDay} />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-ink group-hover:text-brand-navy">{d.name}</span>
                  <span className="flex-none text-[11.5px] whitespace-nowrap text-faint tabular-nums">
                    {Number(d.date.slice(5, 7))}.{Number(d.date.slice(8, 10))} {d.kind}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** 최근 7일 상태 한 줄 */
function Status({ summary }: { summary: RegulationSummary }) {
  const total = summary.cards.reduce((n, c) => n + c.count, 0);
  if (total === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-[#eff8f2] px-3.5 py-2">
        <span className="grid size-7 flex-none place-items-center rounded-full bg-white text-[#2a9d5c] ring-1 ring-[#cfe9d9]" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </span>
        <span className="min-w-0">
          <span className="block text-[14px] font-bold text-[#1f6b43]">최근 7일 바뀐 규제 없음</span>
          <span className="block truncate text-[11.5px] text-[#5b8a70]">{summary.cards.map((c) => `${c.title} 0`).join(" · ")}</span>
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-[#eef5fc] px-3.5 py-2.5">
      <p className="text-[14px] font-bold whitespace-nowrap text-ink">
        최근 7일 바뀐 규제 <span className="text-brand-sky tabular-nums"><CountUp value={total} /></span>건
      </p>
      <p className="flex flex-wrap gap-1.5">
        {summary.cards
          .filter((c) => c.count > 0)
          .map((c) => (
            <Link
              key={c.key}
              href={c.href}
              className="rounded-full bg-white px-2 text-[11.5px] leading-[22px] font-semibold whitespace-nowrap text-brand-navy tabular-nums ring-1 ring-[#cfe0f3] transition-colors hover:bg-[#f6f9fd]"
            >
              {c.title} <b className="font-bold">{c.count}</b>
            </Link>
          ))}
      </p>
    </div>
  );
}

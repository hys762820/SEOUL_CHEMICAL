// 규제 카드: 숫자 칩 3개(최근 7일), 가장 가까운 기한 강조 상자, 다음 기한 2건. 자동 확인이 3일 넘게 실패하면 노란 경고.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { num, shortDate } from "../_lib/format";
import { Card, DDay, Empty, LoadFailed } from "./card";

/** 숫자 칩의 색 점 */
const DOT = { regulation: "#6a4ce2", law: "#1c96cc", overseas: "#00b894" } as const;

export async function RegulationCard() {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
  return (
    <Card icon="regulation" title="규제" meta="최근 7일" href="/regulation" linkLabel="규제">
      {summary.ok ? (
        <>
          {summary.value.checkFailing && (
            <p role="alert" className="mb-2 truncate rounded-lg bg-[#fff6e5] px-2.5 py-1 text-[11.5px] font-semibold text-[#8a5300]" title={summary.value.failingSources.join(", ")}>
              ⚠ 자동 확인 3일 넘게 실패: {summary.value.failingSources.join(", ")}
            </p>
          )}
          <div className="grid grid-cols-3 gap-1.5">
            {summary.value.cards.map((c) => (
              <Link key={c.key} href={c.href} className="rounded-xl bg-[#f6f8fb] px-2.5 py-2 transition-colors hover:bg-[#eef3fa] focus-visible:outline-2 focus-visible:outline-brand-sky">
                <span className="flex items-center gap-1 truncate text-[11px] font-semibold text-muted">
                  <span className="size-1.5 flex-none rounded-full" style={{ background: DOT[c.key] }} aria-hidden="true" />
                  {c.title}
                </span>
                <span className="block text-[20px] leading-tight font-extrabold text-ink tabular-nums">
                  {num(c.count)}
                  <span className="ml-0.5 text-[11.5px] font-bold text-faint">건</span>
                </span>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      <div className="mt-2.5">
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : deadlines.value.length === 0 ? (
          <Empty>30일 안에 다가오는 기한이 없습니다.</Empty>
        ) : (
          <>
            <Link
              href={deadlines.value[0].href}
              className="flex items-center gap-3 rounded-xl bg-brand-sky-pale px-3 py-2.5 transition-colors hover:bg-[#dff1fa] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <span className="min-w-0 flex-1">
                <span className="text-[11px] font-bold text-brand-sky">가장 가까운 기한 · {deadlines.value[0].kind}</span>
                <span className="block truncate text-[13.5px] font-bold text-ink" title={deadlines.value[0].name}>
                  {deadlines.value[0].name}
                </span>
                <span className="block truncate text-[11.5px] text-muted">
                  {deadlines.value[0].items} · {shortDate(deadlines.value[0].date)}
                </span>
              </span>
              <DDay days={deadlines.value[0].dDay} className="text-[17px]" />
            </Link>
            <ul className="mt-0.5 divide-y divide-line-soft">
              {deadlines.value.slice(1, 3).map((d) => (
                <li key={`${d.kind}-${d.name}-${d.date}`}>
                  <Link href={d.href} className="flex items-center gap-2 py-2 hover:text-brand-navy" title={`${d.kind} · ${d.items}`}>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{d.name}</span>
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

// 시장동향 카드: 위 규제(숫자 칩 3개 + 가장 가까운 기한 강조 + 다음 기한 2건), 구분선, 아래 뉴스(주요 소식 3건).
// 값은 규제·뉴스의 public.ts 만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getNewsHomeSummary, type NewsHomeSummary } from "../../news/_lib/public";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt, type Attempt } from "../_lib/attempt";
import { monthDayTime, num, relativeDay, shortDate } from "../_lib/format";
import { Card, DDay, Empty, LoadFailed, SubHead } from "./ui";

/** 규제 숫자 칩 색(점) */
const CHIP_DOT = { regulation: "#6a4ce2", law: "#1c96cc", overseas: "#00b894" } as const;

export async function MarketCard() {
  const [summary, deadlines, news] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
    getNewsHomeSummary(), // 오류를 던지지 않고 failed 로 알려 준다
  ]);
  return (
    <Card icon="market" title="시장동향" meta="규제 · 뉴스" href="/news" linkLabel="시장동향">
      <RegulationPart summary={summary} deadlines={deadlines} />
      <hr className="my-4 border-line-soft" />
      <NewsPart news={news} />
    </Card>
  );
}

function RegulationPart({ summary, deadlines }: { summary: Attempt<RegulationSummary>; deadlines: Attempt<RegulationDeadline[]> }) {
  return (
    <div>
      <SubHead icon="regulation" right={<Link href="/regulation" className="hover:text-brand-navy hover:underline">규제 →</Link>}>
        규제 · 최근 7일
      </SubHead>
      {summary.ok ? (
        <>
          {summary.value.checkFailing && (
            <p role="alert" className="mb-2 rounded-lg bg-[#fff6e5] px-3 py-1.5 text-[12px] font-semibold text-[#8a5300]">
              ⚠ 자동 확인 3일 넘게 실패: {summary.value.failingSources.join(", ")}
            </p>
          )}
          <div className="grid grid-cols-3 gap-2">
            {summary.value.cards.map((c) => (
              <Link
                key={c.key}
                href={c.href}
                className="rounded-xl bg-[#f6f8fb] px-3 py-2.5 transition-colors hover:bg-[#eef3fa] focus-visible:outline-2 focus-visible:outline-brand-sky"
              >
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
                  <span className="size-1.5 rounded-full" style={{ background: CHIP_DOT[c.key] }} aria-hidden="true" />
                  {c.title}
                </span>
                <span className="mt-0.5 block text-[22px] leading-tight font-extrabold text-ink tabular-nums">
                  {num(c.count)}
                  <span className="ml-0.5 text-[12px] font-bold text-faint">건</span>
                </span>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      <div className="mt-3">
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : deadlines.value.length === 0 ? (
          <Empty>30일 안에 다가오는 기한이 없습니다.</Empty>
        ) : (
          <>
            {/* 가장 가까운 기한은 강조 상자로 */}
            <Link
              href={deadlines.value[0].href}
              className="flex items-center gap-3 rounded-xl bg-brand-sky-pale px-3.5 py-3 transition-colors hover:bg-[#dff1fa] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <span className="min-w-0 flex-1">
                <span className="text-[11.5px] font-bold text-brand-sky">가장 가까운 기한 · {deadlines.value[0].kind}</span>
                <span className="mt-0.5 block truncate text-[14px] font-bold text-ink" title={deadlines.value[0].name}>
                  {deadlines.value[0].name}
                </span>
                <span className="block truncate text-[12px] text-muted">
                  {deadlines.value[0].items} · {shortDate(deadlines.value[0].date)}
                </span>
              </span>
              <DDay days={deadlines.value[0].dDay} className="text-[18px]" />
            </Link>
            {deadlines.value.length > 1 && (
              <ul className="mt-1 divide-y divide-line-soft">
                {deadlines.value.slice(1, 3).map((d) => (
                  <li key={`${d.kind}-${d.name}-${d.date}`}>
                    <Link href={d.href} className="flex items-center gap-3 px-1 py-2 hover:text-brand-navy">
                      <span className="min-w-0 flex-1 truncate text-[13px] text-ink" title={d.name}>
                        {d.name}
                      </span>
                      <span className="flex-none text-[11.5px] text-faint">{d.kind}</span>
                      <DDay days={d.dDay} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function NewsPart({ news }: { news: NewsHomeSummary }) {
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <div>
      <SubHead icon="news" right={<Link href="/news" className="hover:text-brand-navy hover:underline">{at ? `${at} 기준` : "뉴스"} →</Link>}>
        알아둘 소식
      </SubHead>
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {news.items.map((item) => (
            <li key={item.url}>
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2.5 px-1 py-2.5 focus-visible:outline-2 focus-visible:outline-brand-sky">
                {/* 긴급만 빨간 점 */}
                <span className={`size-2 flex-none rounded-full ${item.importance === "긴급" ? "bg-[#e03b2f]" : "bg-[#d3d9e4]"}`} aria-label={item.importance} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-ink group-hover:text-brand-navy" title={item.title}>
                    {item.isGov && <span className="mr-1.5 rounded bg-[#e8eff8] px-1.5 align-[1px] text-[10.5px] font-bold text-[#2c4f80]">정부</span>}
                    {item.title}
                  </span>
                  <span className="block truncate text-[11.5px] text-faint">
                    {item.region} · {item.press}
                    {relativeDay(item.publishedAt) && ` · ${relativeDay(item.publishedAt)}`}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

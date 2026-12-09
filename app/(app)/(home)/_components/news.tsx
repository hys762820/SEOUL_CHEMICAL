// 업계 주요 뉴스 카드: 주요 소식 최대 5건을 같은 높이의 두 줄 목록으로(2026-12-08 담당자 요청으로 4 → 5건).
// 한 건 = 왼쪽 중요도 글자(긴급 빨강 · 주의 주황 · 일반 회색), 가운데 제목(위) · 언론사 · 날짜 · 국내/해외 · 정부(아래 옅게). 원문은 새 창.
// 기사 칸 두께는 화면 높이로 정한다(5건이 한 화면에 들어오게 위아래 여백 최대 6px).
// 뉴스의 public.ts(getNewsHomeSummary)가 최대 5건을 준다. 예시 화면(?preview=1)이어도 실제 값(2026-12-09 담당자 요청).

import { getNewsHomeSummary, type NewsHomeItem } from "../../news/_lib/public";
import { monthDayTime, relativeDay } from "../_lib/format";
import { Card, Empty, MetaStamp, LEAD, LoadFailed, TONE } from "./card";

/** 중요도 글자색 */
const IMPORTANCE: Record<NewsHomeItem["importance"], string> = {
  긴급: TONE.bad,
  주의: TONE.warn,
  일반: "text-faint",
};

/** 홈에 보여 줄 최대 건수 */
/** 홈에 보이는 기사 수(2026-12-08 담당자 요청으로 4 → 5. 뉴스 public.ts 도 5건을 준다) */
const NEWS_LIMIT = 5;
/* 기사 줄이 위로 몰리지 않게 남는 높이를 줄마다 고르게 나눈다(2026-12-09 담당자 요청: li 마다 flex-1) */

export async function NewsCard({ delay = 0, className = "" }: { delay?: number; className?: string }) {
  const news = await getNewsHomeSummary();
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <Card icon="news" title="업계 주요 뉴스" meta={at ? <MetaStamp at={at} suffix="기준" /> : undefined} href="/news" linkLabel="뉴스" delay={delay} className={className}>
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <ul className="flex flex-1 flex-col divide-y divide-line-soft">
          {news.items.slice(0, NEWS_LIMIT).map((item) => {
            const when = relativeDay(item.publishedAt);
            return (
              <li key={item.url} className="flex flex-1 flex-col justify-center">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={item.title}
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-[clamp(2px,calc((100dvh_-_780px)/30_+_2px),6px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky"
                >
                  <span className={`${LEAD} ${IMPORTANCE[item.importance]}`}>{item.importance}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] leading-snug font-semibold tracking-[-0.015em] text-ink group-hover:text-brand-navy">{item.title}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-faint">
                      {[item.press, when, item.region, item.isGov ? "정부 발표" : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex-none text-[14px] text-brand-navy opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden="true">
                    ↗
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

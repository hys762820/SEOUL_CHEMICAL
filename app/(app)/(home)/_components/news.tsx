// 업계 주요 뉴스 카드: 주요 소식 최대 4건을 같은 높이의 두 줄 목록으로(2026-12-06 홈 전체 다시 디자인).
// 한 건 = 왼쪽 중요도 글자(긴급 빨강 · 주의 주황 · 일반 회색), 가운데 제목(위) · 언론사 · 날짜 · 국내/해외 · 정부(아래 옅게). 원문은 새 창.
// 기사 칸 두께는 화면 높이로 정한다(750px 이하 약 46px → 905px 약 70px → 최대 약 75px, 2026-12-06 담당자 요청: 두껍게, 그래서 4건).
// 지금은 뉴스의 public.ts(getNewsHomeSummary)가 최대 3건을 준다. 4건을 주도록 뉴스 담당에게 요청했다(home.md). 예시 화면(?preview=1)은 가짜 4건.

import { getNewsHomeSummary, type NewsHomeItem } from "../../news/_lib/public";
import { monthDayTime, relativeDay, seoulToday } from "../_lib/format";
import { previewNews } from "../_lib/preview";
import { Card, Empty, LEAD, LoadFailed, TONE } from "./card";

/** 중요도 글자색 */
const IMPORTANCE: Record<NewsHomeItem["importance"], string> = {
  긴급: TONE.bad,
  주의: TONE.warn,
  일반: "text-faint",
};

/** 홈에 보여 줄 최대 건수 */
const NEWS_LIMIT = 4;

export async function NewsCard({ preview = false, delay = 0, className = "" }: { preview?: boolean; delay?: number; className?: string }) {
  const news = preview ? previewNews(seoulToday()) : await getNewsHomeSummary();
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <Card icon="news" title="업계 주요 뉴스" meta={preview ? "예시" : at ? `${at} 기준` : undefined} href="/news" linkLabel="뉴스" delay={delay} className={className}>
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {news.items.slice(0, NEWS_LIMIT).map((item) => {
            const when = relativeDay(item.publishedAt);
            return (
              <li key={item.url}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={item.title}
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-[clamp(2px,calc((100dvh_-_750px)/13_+_2px),16px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky"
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

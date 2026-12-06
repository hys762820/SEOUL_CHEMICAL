// 업계 주요 뉴스 카드: 주요 소식을 최대 5건, 한 줄씩 가는 선으로 나눠 보여 준다(2026-12-06 담당자 요청: 이름을 공적인 말로, 5건까지).
// 한 줄 = 중요도 작은 표(긴급 빨강 · 주의 주황 · 일반 회색) · (정부) · 제목 · 오른쪽 옅은 '언론사 · 오늘/어제/N일 전'. 원문은 새 창.
// 지금은 뉴스의 public.ts(getNewsHomeSummary)가 최대 3건을 준다. 5건을 주도록 뉴스 담당에게 요청했다(home.md). 예시 화면(?preview=1)은 가짜 5건.

import { getNewsHomeSummary, type NewsHomeItem } from "../../news/_lib/public";
import { monthDayTime, relativeDay, seoulToday } from "../_lib/format";
import { previewNews } from "../_lib/preview";
import { Card, Empty, LoadFailed } from "./card";

/** 중요도 작은 표(옅은 바탕 · 진한 글자) */
const IMPORTANCE: Record<NewsHomeItem["importance"], { tag: string }> = {
  긴급: { tag: "bg-[#fdecea] text-[#c0362c]" },
  주의: { tag: "bg-[#fff4de] text-[#a86a00]" },
  일반: { tag: "bg-[#f1f3f7] text-muted" },
};

/** 홈에 보여 줄 최대 건수 */
const NEWS_LIMIT = 5;

export async function NewsCard({ preview = false, delay = 0 }: { preview?: boolean; delay?: number }) {
  const news = preview ? previewNews(seoulToday()) : await getNewsHomeSummary();
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <Card icon="news" title="업계 주요 뉴스" meta={preview ? "예시" : at ? `${at} 기준` : undefined} href="/news" linkLabel="뉴스" delay={delay}>
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <>
          <ul className="flex flex-1 flex-col justify-center divide-y divide-line-soft border-t border-line-soft">
            {news.items.slice(0, NEWS_LIMIT).map((item) => {
              const tone = IMPORTANCE[item.importance];
              const when = relativeDay(item.publishedAt);
              return (
                <li key={item.url}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${item.title} (${item.region}${item.isGov ? " · 정부" : ""})`}
                    className="group -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-[clamp(5px,calc((100dvh_-_750px)/10_+_5px),10px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky"
                  >
                    <span className={`flex-none rounded px-1.5 text-[11px] leading-[19px] font-bold ${tone.tag}`}>{item.importance}</span>
                    {item.isGov && <span className="flex-none rounded bg-[#eef2f8] px-1.5 text-[11px] leading-[19px] font-bold text-[#2c4f80]">정부</span>}
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-ink group-hover:text-brand-navy">{item.title}</span>
                    <span className="flex-none text-[11.5px] whitespace-nowrap text-faint max-[560px]:hidden">
                      {item.press}
                      {when && ` · ${when}`}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

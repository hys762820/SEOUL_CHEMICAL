// 업계 주요 뉴스 카드: 주요 소식을 최대 4건, 가는 선으로 나눠 보여 준다(2026-12-06 담당자 요청: 이름을 공적인 말로, 기사 칸을 두껍게 하고 4건까지).
// 한 건 = 왼쪽 중요도 작은 표(긴급 빨강 · 주의 주황 · 일반 회색), 오른쪽 위 제목 · 아래 옅은 '(정부) 언론사 · 오늘/어제/N일 전 · 국내/해외'. 원문은 새 창.
// 기사 칸 두께는 화면 높이로 정한다(화면 높이 750px 이하 약 46px → 905px 약 70px → 최대 약 75px). 건수가 적어도 칸이 늘어나지 않고, 남는 높이는 규제·입찰 줄이 받는다.
// 지금은 뉴스의 public.ts(getNewsHomeSummary)가 최대 3건을 준다. 4건을 주도록 뉴스 담당에게 요청했다(home.md). 예시 화면(?preview=1)은 가짜 4건.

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
        <>
          <ul className="flex flex-col divide-y divide-line-soft border-t border-line-soft">
            {news.items.slice(0, NEWS_LIMIT).map((item) => {
              const tone = IMPORTANCE[item.importance];
              const when = relativeDay(item.publishedAt);
              return (
                <li key={item.url} className="flex">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={item.title}
                    className="group -mx-2 flex flex-1 items-center gap-3 rounded-lg px-2 py-[clamp(2px,calc((100dvh_-_750px)/13_+_2px),16px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky"
                  >
                    <span className={`w-9 flex-none rounded py-0.5 text-center text-[11px] leading-[17px] font-bold ${tone.tag}`}>{item.importance}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] leading-snug font-semibold tracking-[-0.015em] text-ink group-hover:text-brand-navy">{item.title}</span>
                      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11.5px] text-faint">
                        {item.isGov && <span className="flex-none rounded bg-[#eef2f8] px-1.5 text-[10.5px] leading-[16px] font-bold text-[#2c4f80]">정부</span>}
                        <span className="min-w-0 truncate">
                          {item.press}
                          {when && ` · ${when}`} · {item.region}
                        </span>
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
        </>
      )}
    </Card>
  );
}

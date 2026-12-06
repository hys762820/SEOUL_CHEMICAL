// 알아둘 소식(뉴스) 카드: 주요 소식(뉴스 함수가 주는 최대 3건)을 카드 높이에 고르게 나눠 보여 준다.
// 첫 기사는 머리기사처럼 크게(두 줄까지), 나머지는 한 줄. 한 건 = 제목 + 아래 옅은 줄(중요도 작은 표: 긴급 빨강 · 주의 주황 · 일반 회색, 정부, 언론사 · 오늘/어제/N일 전). 원문은 새 창.
// 3건인 까닭: 뉴스의 public.ts(getNewsHomeSummary)가 최대 3건을 준다(뉴스 화면 '주요 소식'과 같은 규칙). 더 받으려면 뉴스 담당에게 요청(home.md).

import { getNewsHomeSummary, type NewsHomeItem } from "../../news/_lib/public";
import { monthDayTime, relativeDay } from "../_lib/format";
import { Card, Empty, LoadFailed } from "./card";

/** 중요도 작은 표(옅은 바탕 · 진한 글자) */
const IMPORTANCE: Record<NewsHomeItem["importance"], { tag: string }> = {
  긴급: { tag: "bg-[#fdecea] text-[#c0362c]" },
  주의: { tag: "bg-[#fff4de] text-[#a86a00]" },
  일반: { tag: "bg-[#f1f3f7] text-muted" },
};

export async function NewsCard({ delay = 0 }: { delay?: number }) {
  const news = await getNewsHomeSummary();
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <Card icon="news" title="알아둘 소식" meta={at ? `${at} 기준` : undefined} href="/news" linkLabel="뉴스" delay={delay}>
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <>
          {/* 건수가 적어도 카드 높이에 고르게 퍼지도록 */}
          <ul className="-mt-1 flex flex-1 flex-col divide-y divide-line-soft">
            {news.items.map((item, index) => {
              const tone = IMPORTANCE[item.importance];
              // 첫 기사는 신문 머리기사처럼 크게(두 줄까지), 나머지는 한 줄로
              const lead = index === 0;
              return (
                <li key={item.url} className="flex flex-1 items-center">
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="group -mx-2.5 flex w-[calc(100%+1.25rem)] items-center gap-3 rounded-xl px-2.5 py-1.5 transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky">
                    <span className="min-w-0 flex-1">
                      {/* 제목을 먼저, 그 아래 옅은 한 줄: 중요도 작은 표 · 언론사 · 날짜(국내/해외는 마우스를 올리면) */}
                      <span
                        className={`leading-snug tracking-[-0.01em] text-ink group-hover:text-brand-navy ${lead ? "line-clamp-2 text-[15px] font-bold" : "line-clamp-1 text-[13.5px] font-semibold"}`}
                        title={item.title}
                      >
                        {item.title}
                      </span>
                      <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[11.5px] text-faint" title={`${item.region}${item.isGov ? " · 정부" : ""}`}>
                        <span className={`flex-none rounded px-1.5 text-[10.5px] leading-[17px] font-bold ${tone.tag}`}>{item.importance}</span>
                        {item.isGov && <span className="flex-none rounded px-1.5 text-[10.5px] leading-[17px] font-bold bg-[#eef2f8] text-[#2c4f80]">정부</span>}
                        <span className="min-w-0 truncate">
                          {item.press}
                          {relativeDay(item.publishedAt) && ` · ${relativeDay(item.publishedAt)}`}
                        </span>
                      </span>
                    </span>
                    {/* 마우스를 올리면 새 창 화살표가 나타남 */}
                    <span className="self-center text-[15px] text-brand-navy opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden="true">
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

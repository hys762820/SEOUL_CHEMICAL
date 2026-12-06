// 알아둘 소식(뉴스) 카드: 주요 소식(뉴스 함수가 주는 최대 3건)을 한 줄씩, 가는 선으로 나눠 보여 준다(2026-12-06 담당자가 준 그림대로).
// 한 줄 = 중요도 작은 표(긴급 빨강 · 주의 주황 · 일반 회색) · (정부) · 제목 · 오른쪽 옅은 '언론사 · 오늘/어제/N일 전'. 원문은 새 창.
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
          <ul className="flex flex-1 flex-col justify-center divide-y divide-line-soft border-t border-line-soft">
            {news.items.map((item) => {
              const tone = IMPORTANCE[item.importance];
              const when = relativeDay(item.publishedAt);
              return (
                <li key={item.url}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${item.title} (${item.region}${item.isGov ? " · 정부" : ""})`}
                    className="group -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky"
                  >
                    <span className={`flex-none rounded px-1.5 text-[11px] leading-[19px] font-bold ${tone.tag}`}>{item.importance}</span>
                    {item.isGov && <span className="flex-none rounded bg-[#eef2f8] px-1.5 text-[11px] leading-[19px] font-bold text-[#2c4f80]">정부</span>}
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold tracking-[-0.01em] text-ink group-hover:text-brand-navy">{item.title}</span>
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

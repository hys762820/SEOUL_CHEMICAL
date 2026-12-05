// 알아둘 소식(뉴스) 카드: 주요 소식(뉴스 함수가 주는 최대 3건)을 카드 높이에 고르게 나눠 보여 준다.
// 한 건 = 중요도 표시(긴급 빨강 · 주의 주황 · 일반 회색) · 국내/해외 · 정부 표시 · 제목(두 줄까지) · 언론사 · 오늘/어제/N일 전. 원문은 새 창.
// 3건인 까닭: 뉴스의 public.ts(getNewsHomeSummary)가 최대 3건을 준다(뉴스 화면 '주요 소식'과 같은 규칙). 더 받으려면 뉴스 담당에게 요청(home.md).

import Link from "next/link";
import { getNewsHomeSummary, type NewsHomeItem } from "../../news/_lib/public";
import { monthDayTime, relativeDay } from "../_lib/format";
import { Card, Empty, LoadFailed } from "./card";

const IMPORTANCE: Record<NewsHomeItem["importance"], { bar: string; tag: string }> = {
  긴급: { bar: "bg-[#e03b2f]", tag: "bg-[#fdecea] text-[#c0362c]" },
  주의: { bar: "bg-[#f0a91a]", tag: "bg-[#fff4dc] text-[#9a6400]" },
  일반: { bar: "bg-[#c9d1de]", tag: "bg-[#f1f3f7] text-muted" },
};

export async function NewsCard() {
  const news = await getNewsHomeSummary();
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <Card icon="news" title="알아둘 소식" meta={at ? `${at} 기준` : undefined} href="/news" linkLabel="뉴스">
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <>
          {/* 건수가 적어도 카드 높이에 고르게 퍼지도록 */}
          <ul className="-mt-1 flex flex-1 flex-col divide-y divide-line-soft">
            {news.items.map((item) => {
              const tone = IMPORTANCE[item.importance];
              return (
                <li key={item.url} className="flex flex-1 items-center">
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="group flex w-full items-stretch gap-3 py-2.5 focus-visible:outline-2 focus-visible:outline-brand-sky">
                    {/* 왼쪽 세로 막대: 중요도 색 */}
                    <span className={`w-1 flex-none rounded-full ${tone.bar}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1">
                        <span className={`rounded px-1.5 text-[10.5px] leading-[18px] font-bold ${tone.tag}`}>{item.importance}</span>
                        <span className="rounded bg-[#f1f3f7] px-1.5 text-[10.5px] leading-[18px] font-semibold text-muted">{item.region}</span>
                        {item.isGov && <span className="rounded bg-[#e8eff8] px-1.5 text-[10.5px] leading-[18px] font-bold text-[#2c4f80]">정부</span>}
                      </span>
                      <span className="mt-1 line-clamp-2 text-[13.5px] leading-snug font-semibold text-ink group-hover:text-brand-navy">{item.title}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                        {item.press}
                        {relativeDay(item.publishedAt) && ` · ${relativeDay(item.publishedAt)}`}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
          <Link href="/news" className="mt-1 self-end text-[12px] font-semibold text-muted hover:text-brand-navy hover:underline">
            뉴스 화면에서 더 보기 →
          </Link>
        </>
      )}
    </Card>
  );
}

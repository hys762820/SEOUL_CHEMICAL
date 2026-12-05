// 알아둘 소식(뉴스) 카드: 주요 소식 3건. 긴급만 빨간 점, 정부 발표는 '정부'. 원문은 새 창.
// 값은 뉴스의 public.ts(getNewsHomeSummary)만 부른다. 이 함수는 오류를 던지지 않고 failed 로 알려 준다.

import { getNewsHomeSummary } from "../../news/_lib/public";
import { monthDayTime, relativeDay } from "../_lib/format";
import { Card, Empty, LoadFailed } from "./card";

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
        <ul className="-mt-1 divide-y divide-line-soft">
          {news.items.map((item) => (
            <li key={item.url}>
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-2.5 py-2.5 focus-visible:outline-2 focus-visible:outline-brand-sky">
                <span className={`mt-[7px] size-2 flex-none rounded-full ${item.importance === "긴급" ? "bg-[#e03b2f]" : "bg-[#d3d9e4]"}`} aria-label={item.importance} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13.5px] leading-snug font-semibold text-ink group-hover:text-brand-navy">
                    {item.isGov && <span className="mr-1.5 rounded bg-[#e8eff8] px-1.5 align-[1px] text-[10.5px] font-bold text-[#2c4f80]">정부</span>}
                    {item.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                    {item.region} · {item.press}
                    {relativeDay(item.publishedAt) && ` · ${relativeDay(item.publishedAt)}`}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

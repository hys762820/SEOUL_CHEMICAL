// 홈의 분야 카드 4개(뉴스·규제·입찰·배차). 서버에서만 그린다.
// 각 분야의 값은 그 분야의 _lib/public.ts 함수만 불러 쓴다(AGENTS.md "분야 사이 연결").
// 로그인·허용 목록 확인은 page.tsx 에서 먼저 한다. 한 분야가 실패해도 그 카드만 "불러오지 못함"으로 보인다.

import Link from "next/link";
import { getBidNewNotices, type BidNewNotice, type BidNewNotices } from "../../bid/_lib/public";
import { getNewsHomeSummary } from "../../news/_lib/public";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { monthDay, monthDayTime, num, shortDate } from "../_lib/format";
import { Empty, HomeCard, LoadFailed, Stat } from "./home-card";

/** 오류는 서버 기록에만 남기고 화면에는 "불러오지 못함"만 보인다 */
async function attempt<T>(label: string, run: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    console.error(`[home] ${label} 불러오기 실패:`, error instanceof Error ? error.message : error);
    return { ok: false };
  }
}

// ---------- 뉴스 ----------

export async function NewsCard() {
  const news = await getNewsHomeSummary(); // 오류를 던지지 않고 failed 로 알려 준다
  const at = monthDayTime(news.lastCollectedAt);
  return (
    <HomeCard icon="news" title="알아둘 소식" pill={news.failed ? undefined : `${news.items.length}건`} meta={at ? `${at} 기준` : undefined} href="/news" linkLabel="뉴스">
      {news.failed ? (
        <LoadFailed>뉴스를 불러오지 못했습니다.</LoadFailed>
      ) : news.items.length === 0 ? (
        <Empty>최근 7일 주요 소식이 없습니다.</Empty>
      ) : (
        <ul className="grid gap-1">
          {news.items.map((item) => (
            <li key={item.url}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group -mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-[#f5f8fd] focus-visible:outline-2 focus-visible:outline-brand-sky"
              >
                {/* 긴급만 빨간 점 */}
                <span
                  aria-label={item.importance}
                  className={`mt-[7px] size-2 flex-none rounded-full ${item.importance === "긴급" ? "bg-[#e03b2f]" : "bg-[#c9d1de]"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] leading-snug font-semibold text-ink group-hover:text-brand-navy">{item.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-faint">
                    {item.isGov && <span className="rounded bg-[#e8eff8] px-1.5 text-[11px] leading-[18px] font-bold text-[#2c4f80]">정부</span>}
                    <span className="rounded bg-[#f1f3f7] px-1.5 text-[11px] leading-[18px] font-semibold text-muted">{item.region}</span>
                    <span>{item.press}</span>
                    {monthDay(item.publishedAt) && <span>· {monthDay(item.publishedAt)}</span>}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

// ---------- 규제 ----------

const DEADLINE_LIMIT = 5;
/** 규제 숫자 칸 3개의 바탕색 */
const STAT_TONES = ["sky", "lilac", "mint"] as const;

export async function RegulationCard() {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
  return (
    <HomeCard icon="regulation" title="규제" meta="최근 7일 · 30일 안 기한" href="/regulation" linkLabel="규제">
      {summary.ok ? (
        <>
          {summary.value.checkFailing && (
            <p role="alert" className="mb-3 rounded-lg border border-[#f3d39a] bg-[#fff7e6] px-3 py-2 text-[12.5px] font-semibold text-[#8a5300]">
              자동 확인이 3일 넘게 실패하고 있습니다: {summary.value.failingSources.join(", ")}
            </p>
          )}
          <div className="grid grid-cols-3 gap-2 max-[420px]:grid-cols-1">
            {summary.value.cards.map((c, i) => (
              <Stat key={c.key} label={c.title} value={num(c.count)} unit="건" sub={c.basis} href={c.href} tone={STAT_TONES[i % STAT_TONES.length]} />
            ))}
          </div>
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      <h3 className="mt-4 mb-1.5 text-[12.5px] font-bold text-muted">다가오는 기한</h3>
      {!deadlines.ok ? (
        <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
      ) : deadlines.value.length === 0 ? (
        <Empty>30일 안에 다가오는 기한이 없습니다.</Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {deadlines.value.slice(0, DEADLINE_LIMIT).map((d) => (
            <li key={`${d.kind}-${d.name}-${d.date}`}>
              <Link href={d.href} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-[#f5f8fd] focus-visible:outline-2 focus-visible:outline-brand-sky">
                <DDay value={d.dDay} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-ink" title={d.name}>
                    {d.name}
                  </span>
                  <span className="block truncate text-[12px] text-faint">
                    {d.kind} · {d.items} · {shortDate(d.date)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {deadlines.value.length > DEADLINE_LIMIT && (
            <li className="pt-2 text-[12px] text-faint">외 {deadlines.value.length - DEADLINE_LIMIT}건은 규제 화면에서 봅니다.</li>
          )}
        </ul>
      )}
    </HomeCard>
  );
}

function DDay({ value }: { value: number }) {
  const tone = value <= 7 ? "bg-[#fdeeee] text-[#b02a2a]" : "bg-[#f1f3f7] text-muted";
  return (
    <span className={`w-[52px] flex-none rounded-md py-1 text-center text-[12px] font-extrabold tabular-nums ${tone}`}>{value === 0 ? "오늘" : `D-${value}`}</span>
  );
}

// ---------- 입찰 ----------

const BID_LIST_LIMIT = 4;

export async function BidCard() {
  const bid = await attempt<BidNewNotices>("입찰 신규 공고", () => getBidNewNotices());
  const at = bid.ok ? monthDayTime(bid.value.lastCollectedAt) : null;
  return (
    <HomeCard
      icon="bid"
      title="나라장터 신규 공고"
      // 입찰은 '지금 수집'을 눌러야 공고가 들어오므로 건수와 마지막 수집 시각을 함께 보여 준다
      meta={bid.ok ? (at ? `마지막 수집 ${at}` : "아직 수집 전") : undefined}
      pill={bid.ok ? `오늘 ${num(bid.value.today.count)}건` : undefined}
      href="/bid"
      linkLabel="입찰 공고"
    >
      {!bid.ok ? (
        <LoadFailed>입찰 공고를 불러오지 못했습니다.</LoadFailed>
      ) : (
        <BidBody bid={bid.value} />
      )}
    </HomeCard>
  );
}

function BidBody({ bid }: { bid: BidNewNotices }) {
  // 목록은 오늘 공고, 오늘이 없으면 어제 공고
  const list = bid.today.count > 0 ? bid.today : bid.yesterday;
  const listLabel = bid.today.count > 0 ? "오늘 올라온 공고" : "어제 올라온 공고";
  return (
    <>
      {bid.isSample && <p className="mb-3 rounded-lg bg-[#f1f3f7] px-3 py-1.5 text-[12px] font-semibold text-muted">샘플 자료입니다(조달청 인증키 없음).</p>}
      <div className="grid grid-cols-2 gap-2">
        <Stat label="오늘 신규 공고" value={num(bid.today.count)} unit="건" sub={shortDate(bid.today.date)} tone="sky" />
        <Stat label="어제 신규 공고" value={num(bid.yesterday.count)} unit="건" sub={shortDate(bid.yesterday.date)} tone="lilac" />
      </div>
      {list.count === 0 ? (
        <Empty>오늘과 어제 올라온 신규 공고가 없습니다.</Empty>
      ) : (
        <>
          <h3 className="mt-4 mb-1.5 text-[12.5px] font-bold text-muted">{listLabel}</h3>
          <ul className="divide-y divide-line-soft">
            {list.notices.slice(0, BID_LIST_LIMIT).map((n) => (
              <BidLine key={n.id} notice={n} />
            ))}
          </ul>
          {list.count > BID_LIST_LIMIT && <p className="pt-2 text-[12px] text-faint">외 {num(list.count - BID_LIST_LIMIT)}건은 입찰 공고 화면에서 봅니다.</p>}
        </>
      )}
    </>
  );
}

function BidLine({ notice }: { notice: BidNewNotice }) {
  const close = monthDayTime(notice.closeAt);
  return (
    <li>
      <Link href={notice.href} className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-[#f5f8fd] focus-visible:outline-2 focus-visible:outline-brand-sky">
        {notice.itemName && (
          <span className="mt-px flex-none rounded-md border border-[#c3e6cf] bg-[#e9f7ee] px-1.5 text-[11.5px] leading-[20px] font-bold text-[#1e7a3e]">{notice.itemName}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold text-ink" title={notice.noticeName}>
            {notice.noticeName}
          </span>
          <span className="block truncate text-[12px] text-faint">
            {notice.demandInstName ?? "수요기관 없음"}
            {close && ` · 마감 ${close}`}
          </span>
        </span>
      </Link>
    </li>
  );
}

// ---------- 배차 ----------

export async function DeliveryCard() {
  const delivery = await attempt<DeliveryToday>("오늘 배차", () => getDeliveryToday());
  return (
    <HomeCard
      icon="delivery"
      title="오늘 배차"
      meta={delivery.ok ? `${shortDate(delivery.value.date)} 기준` : undefined}
      pill={delivery.ok && delivery.value.planned ? `총 ${num(delivery.value.stops)}곳` : undefined}
      href={delivery.ok ? delivery.value.href : "/quote/delivery"}
      linkLabel="배차"
    >
      {!delivery.ok ? <LoadFailed>배차를 불러오지 못했습니다.</LoadFailed> : <DeliveryBody d={delivery.value} />}
    </HomeCard>
  );
}

function DeliveryBody({ d }: { d: DeliveryToday }) {
  if (!d.planned) return <Empty>오늘은 아직 배차하지 않았습니다.</Empty>;
  const percent = d.stops > 0 ? Math.round((d.done / d.stops) * 100) : 0;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="오늘 배송 노선" value={num(d.routes)} unit="노선" tone="sky" />
        <Stat label="배송할 곳" value={num(d.stops)} unit="곳" tone="lilac" />
      </div>
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="font-semibold text-[#4c5a80]">배송 끝난 곳</span>
          <span className="font-bold text-brand-navy tabular-nums">
            {num(d.done)} / {num(d.stops)}곳
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#eef2f8]" role="progressbar" aria-valuemin={0} aria-valuemax={d.stops} aria-valuenow={d.done} aria-label="배송 끝난 곳">
          <div className="h-full rounded-full bg-[linear-gradient(90deg,#7cc4e6,#1c96cc)]" style={{ width: `${percent}%` }} />
        </div>
      </div>
      <ul className="mt-3 divide-y divide-line-soft text-[13px]">
        <li className="flex items-center justify-between py-2">
          <span className="text-[#4c5a80]">배송 못 한 곳</span>
          <b className={`tabular-nums ${d.failed > 0 ? "text-[#c0362c]" : "text-brand-navy"}`}>{num(d.failed)}곳</b>
        </li>
        <li className="flex items-center justify-between py-2">
          <span className="text-[#4c5a80]">기사님께 안 보낸 노선</span>
          <b className={`tabular-nums ${d.unsent > 0 ? "text-[#b45d06]" : "text-brand-navy"}`}>{num(d.unsent)}개</b>
        </li>
      </ul>
    </>
  );
}

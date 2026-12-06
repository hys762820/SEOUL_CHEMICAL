// 나라장터 입찰 카드: 숫자 3칸(이틀 합계 · 오늘 신규 · 어제 신규, 가는 세로선), 아래 '마감 가까운 공고' 목록(가까운 순, 화면 높이에 따라 2~4건: D-N · 공고명 · 수요기관).
// 2026-12-06 담당자 요청으로 규제 카드와 같은 모양의 목록으로(가운데 빈 곳을 줄임). 입찰은 꼭 입찰 화면에서 보도록 맨 위에 '입찰 확인' 버튼이 따로 있다.
// 값은 입찰의 public.ts(getBidNewNotices)만 부른다. 건수는 notices 길이가 아니라 count 를 쓴다.

import Link from "next/link";
import { getBidNewNotices, type BidNewNotice, type BidNewNotices } from "../../bid/_lib/public";
import { attempt } from "../_lib/attempt";
import { daysLeft, monthDayTime, seoulToday } from "../_lib/format";
import { previewBid } from "../_lib/preview";
import { Card, DBadge, LAST_ROW_SHORT, LIST_ROW, LoadFailed, Stat, Stats } from "./card";

const LIST_LIMIT = 4;

/** preview = 예시 화면(가짜 값, '예시' 표시) */
export async function BidCard({ preview = false, delay = 0, className = "" }: { preview?: boolean; delay?: number; className?: string }) {
  const today = seoulToday();
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const bid = preview ? { ok: true as const, value: previewBid(today, yesterday) } : await attempt<BidNewNotices>("입찰 신규 공고", () => getBidNewNotices());
  const at = bid.ok ? monthDayTime(bid.value.lastCollectedAt) : null;
  return (
    <Card
      icon="bid"
      title="나라장터 입찰"
      // 입찰은 '지금 수집'을 눌러야 공고가 들어오므로 건수와 마지막 수집 시각을 함께 보여 준다
      meta={preview ? "예시" : bid.ok ? (at ? `${at} 수집` : "아직 수집 전") : undefined}
      href="/bid"
      linkLabel="입찰 공고"
      delay={delay}
      className={className}
    >
      {bid.ok ? <BidBody bid={bid.value} /> : <LoadFailed>입찰 공고를 불러오지 못했습니다.</LoadFailed>}
    </Card>
  );
}

function BidBody({ bid }: { bid: BidNewNotices }) {
  const upcoming = [...bid.today.notices, ...bid.yesterday.notices]
    .map((n) => ({ n, left: daysLeft(n.closeAt) }))
    .sort((a, b) => (a.left ?? 9999) - (b.left ?? 9999))
    .slice(0, LIST_LIMIT);
  return (
    <>
      {bid.isSample && <p className="mb-2 rounded-lg bg-[#f6f8fb] px-2.5 py-1 text-[11.5px] font-medium text-muted">샘플 자료(조달청 인증키 없음)</p>}
      <Stats>
        <Stat label="이틀 합계" value={bid.today.count + bid.yesterday.count} unit="건" />
        <Stat label="오늘 신규" value={bid.today.count} unit="건" tone={bid.today.count > 0 ? "accent" : undefined} />
        <Stat label="어제 신규" value={bid.yesterday.count} unit="건" />
      </Stats>

      <div className="mt-3.5">
        <p className="mb-1 flex items-center justify-between text-[12px] font-semibold text-muted">
          마감 가까운 공고
          <span className="text-[11px] font-normal text-faint">오늘·어제 신규</span>
        </p>
        {upcoming.length === 0 ? (
          <p className="rounded-lg bg-[#f6f8fb] px-3 py-2 text-[12.5px] text-faint">오늘과 어제 등록된 신규 공고가 없습니다.</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {upcoming.map(({ n, left }) => (
              <li key={n.id} className={LAST_ROW_SHORT}>
                <NoticeLine notice={n} left={left} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function NoticeLine({ notice, left }: { notice: BidNewNotice; left: number | null }) {
  return (
    <Link href={notice.href} className={LIST_ROW} title={`${notice.noticeName} · ${notice.demandInstName ?? "수요기관 없음"}`}>
      {left !== null ? <DBadge days={left} /> : <span className="w-12 flex-none text-center text-[11px] text-faint">마감 —</span>}
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-ink group-hover:text-brand-navy">{notice.noticeName}</span>
      <span className="max-w-[35%] flex-none truncate text-[11.5px] text-faint">{notice.demandInstName ?? "수요기관 없음"}</span>
    </Link>
  );
}

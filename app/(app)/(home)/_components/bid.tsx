// 나라장터 입찰 카드: 숫자 3칸(이틀 합계 · 오늘 신규 · 어제 신규, 가는 세로선), 아래 옅은 회색 상자에 마감이 가장 가까운 공고 1건(D-N).
// 2026-12-06 담당자가 준 그림대로 다시 배치(원형 차트는 뺐다).
// 값은 입찰의 public.ts(getBidNewNotices)만 부른다. 건수는 notices 길이가 아니라 count 를 쓴다.

import Link from "next/link";
import { getBidNewNotices, type BidNewNotice, type BidNewNotices } from "../../bid/_lib/public";
import { attempt } from "../_lib/attempt";
import { daysLeft, monthDayTime, seoulToday } from "../_lib/format";
import { previewBid } from "../_lib/preview";
import { Box, Card, DDay, LoadFailed, Stat, Stats } from "./card";

const LIST_LIMIT = 1;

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

      <div className="mt-auto pt-3">
        <Box>
          <p className="text-[12px] font-semibold text-muted">마감이 가까운 공고</p>
          {upcoming.length === 0 ? (
            <p className="mt-1 text-[12.5px] text-faint">오늘과 어제 등록된 신규 공고가 없습니다.</p>
          ) : (
            upcoming.map(({ n, left }) => <NoticeLine key={n.id} notice={n} left={left} />)
          )}
        </Box>
      </div>
    </>
  );
}

function NoticeLine({ notice, left }: { notice: BidNewNotice; left: number | null }) {
  return (
    <Link href={notice.href} className="group mt-1 flex items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-brand-sky">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold tracking-[-0.01em] text-ink group-hover:text-brand-navy" title={notice.noticeName}>
          {notice.noticeName}
        </span>
        <span className="block truncate text-[11.5px] text-faint">{notice.demandInstName ?? "수요기관 없음"}</span>
      </span>
      {left !== null ? <DDay days={left} /> : <span className="text-[11.5px] text-faint">마감 —</span>}
    </Link>
  );
}

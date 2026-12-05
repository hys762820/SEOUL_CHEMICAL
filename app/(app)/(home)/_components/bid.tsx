// 나라장터 입찰 카드: 위 원형 차트(오늘·어제 신규 공고를 품목별로 색을 나눔: 파랑 → 보라 → 청록 → 주황) + 오늘·어제 건수(가는 세로선) + 범례, 아래 마감 가까운 공고 4건(D-N).
// 값은 입찰의 public.ts(getBidNewNotices)만 부른다. 건수는 notices 길이가 아니라 count 를 쓴다.

import Link from "next/link";
import { getBidNewNotices, type BidNewNotice, type BidNewNotices } from "../../bid/_lib/public";
import { attempt } from "../_lib/attempt";
import { daysLeft, monthDayTime, seoulToday } from "../_lib/format";
import { previewBid } from "../_lib/preview";
import { Card, DDay, Empty, LoadFailed, Stat, Stats } from "./card";
import { OTHER, SERIES, type Slice } from "./chart";
import { InteractiveDonut } from "./motion";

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
      meta={preview ? "예시" : bid.ok ? (at ? `마지막 수집 ${at}` : "아직 수집 전") : undefined}
      href="/bid"
      linkLabel="입찰 공고"
      delay={delay}
      className={className}
    >
      {bid.ok ? <BidBody bid={bid.value} /> : <LoadFailed>입찰 공고를 불러오지 못했습니다.</LoadFailed>}
    </Card>
  );
}

/** 품목별 조각. 품목 이름 가나다순으로 색을 붙이고(색은 품목을 따른다), 5번째부터·목록 밖(10건 넘는 몫)은 '그 밖' */
function slicesOf(bid: BidNewNotices): Slice[] {
  const notices = [...bid.today.notices, ...bid.yesterday.notices];
  const counts = new Map<string, number>();
  for (const n of notices) counts.set(n.itemName ?? "품목 없음", (counts.get(n.itemName ?? "품목 없음") ?? 0) + 1);
  const names = [...counts.keys()].sort((a, b) => a.localeCompare(b, "ko"));
  const slices: Slice[] = names.slice(0, SERIES.length).map((label, i) => ({ label, value: counts.get(label) ?? 0, color: SERIES[i] }));
  const rest = names.slice(SERIES.length).reduce((n, name) => n + (counts.get(name) ?? 0), 0) + (bid.today.count + bid.yesterday.count - notices.length);
  if (rest > 0) slices.push({ label: "그 밖", value: rest, color: OTHER });
  return slices;
}

function BidBody({ bid }: { bid: BidNewNotices }) {
  const slices = slicesOf(bid);
  const upcoming = [...bid.today.notices, ...bid.yesterday.notices]
    .map((n) => ({ n, left: daysLeft(n.closeAt) }))
    .sort((a, b) => (a.left ?? 9999) - (b.left ?? 9999))
    .slice(0, LIST_LIMIT);
  return (
    <>
      {bid.isSample && <p className="mb-3 rounded-lg bg-[#f6f8fb] px-2.5 py-1 text-[11.5px] font-medium text-muted">샘플 자료(조달청 인증키 없음)</p>}
      {/* 원형 차트의 색 = 품목. 조각이나 범례 줄에 마우스를 올리면 그 품목만 진하게, 가운데에 품목·건수 */}
      <InteractiveDonut
        size={132}
        stroke={13}
        slices={slices}
        centerSub="이틀 신규"
        caption={slices.length > 0 ? "품목별 공고 수" : undefined}
        aside={
          <Stats className="mb-1">
            <Stat label="오늘 신규" value={bid.today.count} unit="건" tone="accent" />
            <Stat label="어제 신규" value={bid.yesterday.count} unit="건" />
          </Stats>
        }
      />

      <div className="mt-4 flex-1 border-t border-line-soft pt-1.5">
        {upcoming.length === 0 ? (
          <Empty>오늘·어제 올라온 신규 공고가 없습니다.</Empty>
        ) : (
          <ul className="divide-y divide-line-soft">
            {upcoming.map(({ n, left }) => (
              <NoticeLine key={n.id} notice={n} left={left} />
            ))}
          </ul>
        )}
      </div>
      <Link href="/bid" className="mt-3 self-end text-[12px] font-semibold text-muted transition-colors hover:text-brand-navy">
        입찰 화면에서 공고 더 보기 →
      </Link>
    </>
  );
}

function NoticeLine({ notice, left }: { notice: BidNewNotice; left: number | null }) {
  return (
    <li>
      <Link href={notice.href} className="group -mx-2.5 flex items-center gap-2 rounded-lg px-2.5 py-2 transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-ink group-hover:text-brand-navy" title={notice.noticeName}>
            {notice.noticeName}
          </span>
          <span className="block truncate text-[11.5px] text-faint">{notice.demandInstName ?? "수요기관 없음"}</span>
        </span>
        {left !== null ? <DDay days={left} /> : <span className="text-[11.5px] text-faint">마감 —</span>}
      </Link>
    </li>
  );
}

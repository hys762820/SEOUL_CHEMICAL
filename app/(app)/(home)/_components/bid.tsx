// 나라장터 입찰 카드: 위 원형 차트(오늘·어제 신규 공고를 품목별로 색을 나눔: 파랑 → 보라 → 청록 → 주황) + 오늘·어제 건수 + 범례, 아래 마감 가까운 공고(D-N).
// 값은 입찰의 public.ts(getBidNewNotices)만 부른다. 건수는 notices 길이가 아니라 count 를 쓴다.

import Link from "next/link";
import { getBidNewNotices, type BidNewNotice, type BidNewNotices } from "../../bid/_lib/public";
import { attempt } from "../_lib/attempt";
import { daysLeft, monthDayTime, num, seoulToday } from "../_lib/format";
import { previewBid } from "../_lib/preview";
import { Card, DDay, Empty, LoadFailed } from "./card";
import { Donut, Legend, OTHER, SERIES, type Slice } from "./chart";

const LIST_LIMIT = 2;

/** preview = 예시 화면(가짜 값, '예시' 표시) */
export async function BidCard({ preview = false }: { preview?: boolean }) {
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
      {bid.isSample && <p className="mb-2 rounded-lg bg-[#f1f3f7] px-2.5 py-1 text-[11.5px] font-semibold text-muted">샘플 자료(조달청 인증키 없음)</p>}
      <div className="flex items-center gap-4">
        <Donut slices={slices} center={num(bid.today.count + bid.yesterday.count)} centerSub="이틀 신규" />
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-2 gap-1.5">
            <Figure label="오늘 신규" value={bid.today.count} strong />
            <Figure label="어제 신규" value={bid.yesterday.count} />
          </div>
          <div className="mt-2">
            {slices.length > 0 ? (
              <>
                {/* 원형 차트의 색 = 품목. 공고가 여러 품목이면 조각이 나뉜다 */}
                <p className="mb-1 text-[11px] font-semibold text-faint">품목별 공고 수</p>
                <Legend slices={slices} />
              </>
            ) : (
              <p className="text-[12px] text-faint">오늘·어제 신규 공고 없음</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-2.5 border-t border-line-soft pt-1">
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
    </>
  );
}

function Figure({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`rounded-xl px-2.5 py-1.5 ${strong ? "bg-brand-sky-pale" : "bg-[#f6f8fb]"}`}>
      <span className={`block text-[11px] font-semibold ${strong ? "text-brand-sky" : "text-muted"}`}>{label}</span>
      <span className="block text-[20px] leading-tight font-extrabold text-ink tabular-nums">
        {num(value)}
        <span className="ml-0.5 text-[11.5px] font-bold text-faint">건</span>
      </span>
    </div>
  );
}

function NoticeLine({ notice, left }: { notice: BidNewNotice; left: number | null }) {
  return (
    <li>
      <Link href={notice.href} className="group flex items-center gap-2 py-2 focus-visible:outline-2 focus-visible:outline-brand-sky">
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

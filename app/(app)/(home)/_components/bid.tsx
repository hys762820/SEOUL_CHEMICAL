// 나라장터 입찰 카드(2026-12-06 홈 전체 다시 디자인): 요약 한 줄 '신규 공고'(오늘 N · 어제 N, 오른쪽 이틀 합계) + '마감 가까운 공고' 목록(가까운 순, 화면 높이에 따라 2~4줄: D-N · 공고명 · 수요기관).
// 규제 카드와 같은 구조 · 같은 목록 줄. 입찰은 꼭 입찰 화면에서 보도록 맨 위에 '입찰 확인' 버튼이 따로 있다.
// 값은 입찰의 public.ts(getBidNewNotices)만 부른다. 건수는 notices 길이가 아니라 count 를 쓴다.

import Link from "next/link";
import { getBidNewNotices, type BidNewNotice, type BidNewNotices } from "../../bid/_lib/public";
import { attempt } from "../_lib/attempt";
import { daysLeft, monthDayTime } from "../_lib/format";
import { Card, Due, Empty, KindChip, MetaStamp, LAST_ROW_SHORT, LIST_ITEM, LoadFailed, Metric, ROW, ROW_SIDE, ROW_TITLE, Section } from "./card";

const LIST_LIMIT = 4;

/** 예시 화면(?preview=1)이어도 실제 값을 쓴다(2026-12-09 담당자 요청: 예시 값은 기상 · 배차에만) */
export async function BidCard({ delay = 0, className = "" }: { delay?: number; className?: string }) {
  const bid = await attempt<BidNewNotices>("입찰 신규 공고", () => getBidNewNotices());
  const at = bid.ok ? monthDayTime(bid.value.lastCollectedAt) : null;
  return (
    <Card
      icon="bid"
      title="나라장터 입찰"
      // 입찰은 '지금 수집'을 눌러야 공고가 들어오므로 건수와 마지막 수집 시각을 함께 보여 준다
      meta={bid.ok ? (at ? <MetaStamp at={at} suffix="수집" /> : "아직 수집 전") : undefined}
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
  const total = bid.today.count + bid.yesterday.count;
  return (
    <>
      <Metric
        label="신규 공고"
        value={total}
        unit="건"
        muted={total === 0}
        detail={
          <>
            {/* 오늘 · 어제를 규제 카드처럼 색 표시로(2026-12-09 담당자 요청): 오늘 연두 · 어제 노랑, 글자는 검정(2026-12-09 담당자 요청: 보라 빼기) */}
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <KindChip label="오늘" count={bid.today.count} chip="border-[#cfe6a8] bg-[#f2f9e6]" dot="bg-[#7cbf2f]" href="/bid" />
              <KindChip label="어제" count={bid.yesterday.count} chip="border-[#f0dc85] bg-[#fdf7d9]" dot="bg-[#e6bb12]" href="/bid" />
              {bid.isSample && <span className="text-faint">샘플 자료(조달청 인증키 없음)</span>}
            </span>
          </>
        }
      />

      {/* '마감 가까운 공고 · 오늘·어제 신규' 작은 제목은 뺐다(2026-12-08 담당자 요청) */}
      <Section className="flex flex-1 flex-col">
        {upcoming.length === 0 ? (
          <Empty className="text-left">오늘과 어제 등록된 신규 공고가 없습니다.</Empty>
        ) : (
          // 남는 높이에 줄을 고르게 펼친다(규제 카드와 같게)
          <ul className="flex flex-1 flex-col justify-around">
            {upcoming.map(({ n, left }) => (
              <li key={n.id} className={`${LIST_ITEM} ${LAST_ROW_SHORT}`}>
                <NoticeLine notice={n} left={left} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function NoticeLine({ notice, left }: { notice: BidNewNotice; left: number | null }) {
  return (
    <Link href={notice.href} className={ROW} title={`${notice.noticeName} · ${notice.demandInstName ?? "수요기관 없음"}`}>
      <Due days={left} />
      <span className={ROW_TITLE}>{notice.noticeName}</span>
      <span className={ROW_SIDE}>{notice.demandInstName ?? "수요기관 없음"}</span>
    </Link>
  );
}

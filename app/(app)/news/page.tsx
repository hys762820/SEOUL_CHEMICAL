// 이 파일은 뉴스 화면(/news) 역할을 한다.
// 로그인과 허용 목록을 먼저 확인한 뒤, 예약 실행이 DB(news_articles)에 저장해 둔 기사를 읽어
// 게시판(news-board.tsx)에 넘긴다. 화면을 열 때 외부 API는 부르지 않는다.
//   - 국내·해외 뉴스 탭: 왼쪽 국내(네이버), 오른쪽 해외(NewsData.io) 칸을 나란히
//   - KOTRA 소식 탭: 중국·인도·베트남·미국 해외시장뉴스와 단신속보
//   - 스크랩 탭: 로그인한 직원 본인이 스크랩한 기사 (news_scraps, 직원마다 따로). 표가 아직 없거나 못 읽어도 뉴스 화면은 그대로 열린다
// 저장된 기사가 없는 출처는 1단계 샘플(가짜 기사)이 보이고, 칸 제목 옆에 "샘플 데이터"라고 표시된다.

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { loadNewsForScreen } from "./_lib/screen-data";
import { listScraps } from "./_lib/scrap-store";
import { DOMESTIC_DAYS, KOTRA_DAYS } from "./_lib/keywords";
import { NewsBoard } from "./_components/news-board";
import { NewsSkeleton } from "./_components/news-skeleton";

// "지금 수집" 버튼이 세 출처를 차례로 부르고 번역까지 하므로 넉넉히 둔다 (초, Vercel 무료 요금제 최대 300)
export const maxDuration = 300;

/** 화면 위 출처 표시: 켜 둔 출처만 (네이버·KOTRA 는 이용 약관 확인 전까지 꺼 둠) */

export default function NewsPage() {
  return (
    <>
      {/* 출처는 화면 맨 아래 "출처와 이용 조건"에 있어 위쪽에는 두지 않는다 (2026-12-03) */}
      {/* 불러오는 동안 실제 화면 모양의 뼈대를 보여 준다 (2026-12-04: 글자 한 줄만 있으면 빈 화면처럼 보였다) */}
      {/* 화면 제목 줄: 다 불러오면 NewsBoard 가 제목 "뉴스" 오른쪽에 마지막 수집·수집 버튼을 함께 그린다(2026-12-11 UI 세부 뉴스 2, 입찰 공고처럼).
          수집 시각은 DB 를 읽은 뒤에 알 수 있어서, 불러오는 동안에만 공용 PageHead 로 제목을 보인다(공용 파일은 그대로) */}
      <Suspense
        fallback={
          <>
            <PageHead title="뉴스" />
            <NewsSkeleton />
          </>
        }
      >
        <Screen />
      </Suspense>
    </>
  );
}

async function Screen() {
  const user = await requireAllowedUser();
  // 스크랩은 직원마다 따로 (2026-12-10): 내 스크랩 목록을 읽고, 내가 스크랩한 기사만 내 뉴스 탭에서 뺀다
  const [{ domestic, overseas, kotra, status, productWords, productFilters, homeRanking, now, scrapPool }, scrap] = await Promise.all([
    loadNewsForScreen(user.email),
    listScraps(user.email).catch((e) => {
      console.warn("[news] 스크랩 읽기 실패:", e instanceof Error ? e.message : e);
      return { ready: false, scraps: [] };
    }),
  ]);

  return (
    <NewsBoard
      domestic={domestic}
      overseas={overseas}
      kotra={kotra}
      domesticDays={DOMESTIC_DAYS}
      kotraDays={KOTRA_DAYS}
      status={status}
      productWords={productWords}
      productFilters={productFilters}
      homeRanking={homeRanking}
      now={now}
      scrapPool={scrapPool}
      scraps={scrap.scraps}
      scrapReady={scrap.ready}
    />
  );
}

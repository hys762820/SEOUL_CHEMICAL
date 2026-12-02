// 이 파일은 뉴스 화면(/news) 역할을 한다.
// 로그인과 허용 목록을 먼저 확인한 뒤, 예약 실행이 DB(news_articles)에 저장해 둔 기사를 읽어
// 게시판(news-board.tsx)에 넘긴다. 화면을 열 때 외부 API는 부르지 않는다.
//   - 국내·해외 뉴스 탭: 왼쪽 국내(네이버), 오른쪽 해외(NewsData.io) 칸을 나란히
//   - KOTRA 소식 탭: 중국·인도·베트남·미국 해외시장뉴스와 단신속보
// 저장된 기사가 없는 출처는 1단계 샘플(가짜 기사)이 보이고, 칸 제목 옆에 "샘플 데이터"라고 표시된다.

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { loadNewsForScreen } from "./_lib/screen-data";
import { DOMESTIC_DAYS, KOTRA_DAYS, KOTRA_ENABLED, NAVER_ENABLED } from "./_lib/keywords";
import { NewsBoard } from "./_components/news-board";

// "지금 수집" 버튼이 세 출처를 차례로 부르고 번역까지 하므로 넉넉히 둔다 (초, Vercel 무료 요금제 최대 300)
export const maxDuration = 300;

/** 화면 위 출처 표시: 켜 둔 출처만 (네이버·KOTRA 는 이용 약관 확인 전까지 꺼 둠) */
const SOURCES = [NAVER_ENABLED ? "네이버" : null, "NewsData.io", NAVER_ENABLED ? null : "finlight", "정부 보도자료(산업통상부·재정경제부·관세청)", "해외 정부 발표(미국 관보·USTR·EU)", KOTRA_ENABLED ? "KOTRA" : null]
  .filter(Boolean)
  .join(" · ");

export default function NewsPage() {
  return (
    <>
      <PageHead title="뉴스" note={`출처: ${SOURCES}`} />
      <Suspense
        fallback={
          <Panel>
            <p className="py-10 text-center text-muted">뉴스를 불러오는 중입니다…</p>
          </Panel>
        }
      >
        <Screen />
      </Suspense>
    </>
  );
}

async function Screen() {
  await requireAllowedUser();
  const { domestic, overseas, kotra, status, productNames, productWords, hiddenCount, now } = await loadNewsForScreen();

  return (
    <NewsBoard
      domestic={domestic}
      overseas={overseas}
      kotra={kotra}
      domesticDays={DOMESTIC_DAYS}
      kotraDays={KOTRA_DAYS}
      status={status}
      productNames={productNames}
      productWords={productWords}
      hiddenCount={hiddenCount}
      now={now}
    />
  );
}

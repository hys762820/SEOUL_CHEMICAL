import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid";
import { CardSkeleton } from "./_components/card";
import { DeliveryTodayCard } from "./_components/delivery-today";
import { FxStrip, FxStripLoading } from "./_components/fx-strip";
import { Hero } from "./_components/hero";
import { NewsCard } from "./_components/news";
import { PreviewNotice } from "./_components/preview-notice";
import { RegulationCard } from "./_components/regulation";
import { SettingsGear } from "./_components/settings-gear";
import { Snow } from "./_components/snow";
import { seoulHourMinute, todayFullLabel } from "./_lib/format";

// 홈(1600×900 한 화면에 다 보이게):
//   맨 위: 청회색 띠 한 줄(큰 시계 · 날짜 | 관세환율 흰 시세판 네 칸). 눈 예보가 있으면 띠 위에 눈이 10초 내림
//   가운데(넓은 화면 3열): [알아둘 소식] [규제] [나라장터 입찰]
//   맨 아래: [오늘 배차 — 전체, 남는 높이를 채운다]
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.
// 주소 끝에 ?preview=1 을 붙이면 '예시 화면': 입찰·배차를 가짜 값(가명)으로 보여 준다.

/** 블록 사이 간격: 화면이 높을수록 넓게(730px 높이 16px → 최대 24px). 스크롤 없이 한 화면에 들어오는 만큼만(2026-12-06 담당자 요청: 너무 촘촘함) */
const GAP = "gap-[clamp(16px,calc((100dvh_-_730px)/6_+_16px),24px)]";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  // 각 분야의 값을 보여 주기 전에 서버에서 로그인과 허용 목록을 확인한다.
  await requireAllowedUser();
  const preview = (await searchParams).preview === "1";
  return (
    <>
      {/* 위쪽 메뉴(64) + 본문 위아래 여백(48)을 뺀 높이를 채운다. 맨 아래 배차가 남는 높이를 가져간다.
          아래 여백(pb-7): 왼쪽 아래에 고정된 톱니바퀴가 배차 카드를 덮지 않게(2026-12-06) */}
      <div className={`flex flex-col ${GAP} min-[721px]:pb-7 min-[1100px]:min-h-[calc(100dvh-112px)]`}>
        {preview && <PreviewNotice />}
        <Hero
          dateLabel={todayFullLabel()}
          now={seoulHourMinute()}
          // 눈 예보가 있을 때만 띠 위에 눈이 10초 내림. 예보를 읽는 동안에도 띠는 먼저 보인다
          snow={
            <Suspense fallback={null}>
              <Snow preview={preview} />
            </Suspense>
          }
        >
          <Suspense fallback={<FxStripLoading />}>
            <FxStrip />
          </Suspense>
        </Hero>

        <div className={`grid ${GAP} min-[1100px]:grid-cols-3`}>
          <Suspense fallback={<CardSkeleton icon="news" title="알아둘 소식" />}>
            <NewsCard delay={120} />
          </Suspense>
          <Suspense fallback={<CardSkeleton icon="regulation" title="규제" />}>
            <RegulationCard delay={200} />
          </Suspense>
          <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
            <BidCard preview={preview} delay={280} />
          </Suspense>
        </div>

        {/* 맨 아래: 오늘 배차(전체 너비, 남는 높이를 채운다) */}
        <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className="flex-1" />}>
          <DeliveryTodayCard className="flex-1" preview={preview} delay={360} />
        </Suspense>
      </div>
      <SettingsGear />
    </>
  );
}

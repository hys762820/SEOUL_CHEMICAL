import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid";
import { CardSkeleton } from "./_components/card";
import { DeliveryTodayCard } from "./_components/delivery-today";
import { FxStrip, FxStripLoading } from "./_components/fx-strip";
import { Grid, SPAN_ALL } from "./_components/grid";
import { NewsCard } from "./_components/news";
import { PreviewNotice } from "./_components/preview-notice";
import { RegulationCard } from "./_components/regulation";
import { SettingsGear } from "./_components/settings-gear";
import { Weather } from "./_components/weather";
import { todayFullLabel } from "./_lib/format";

// 홈: 맨 위 날씨(꽉 채움, 최상단에 관세환율 한 줄), 아래 카드 — 1줄 뉴스 | 규제 | 나라장터 입찰, 2줄 오늘 배차(전체, 화면 아래까지).
// 스크롤 거의 없이 한 화면에 보이도록 했다. 왼쪽 아래에 환경설정 톱니바퀴(왼쪽 메뉴가 있는 화면과 같은 자리).
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.
// 주소 끝에 ?preview=1 을 붙이면 '예시 화면': 입찰·배차를 가짜 값(가명)으로 보여 준다(데이터가 없을 때 모양 확인용, '예시' 표시).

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
      {/* 기상알림이 홈 값을 내놓기 전이라 날씨는 빈 틀(forecast = null). 맨 위 줄은 관세환율 */}
      <Weather
        today={todayFullLabel()}
        forecast={null}
        top={
          <>
            {preview && <PreviewNotice />}
            <Suspense fallback={<FxStripLoading />}>
              <FxStrip />
            </Suspense>
          </>
        }
      />
      <Grid>
        <Suspense fallback={<CardSkeleton icon="news" title="알아둘 소식" />}>
          <NewsCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="regulation" title="규제" />}>
          <RegulationCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
          <BidCard preview={preview} />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className={SPAN_ALL} />}>
          <DeliveryTodayCard className={SPAN_ALL} preview={preview} />
        </Suspense>
      </Grid>
      <SettingsGear />
    </>
  );
}

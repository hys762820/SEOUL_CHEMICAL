import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid";
import { CardSkeleton, FULL_ROW, Grid } from "./_components/card";
import { DeliveryCard } from "./_components/delivery";
import { NewsCard } from "./_components/news";
import { RegulationCard } from "./_components/regulation";
import { Weather } from "./_components/weather";
import { todayFullLabel } from "./_lib/format";

// 홈: 맨 위 날씨(테두리 없이 꽉 채움), 아래 카드 — 뉴스 | 규제 | 나라장터 입찰, 오늘 배차(한 줄 전체, 낮게).
// 스크롤 거의 없이 한 화면에 보이도록 카드 여백을 작게 잡았다.
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.

export default function Home() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  // 각 분야의 값을 보여 주기 전에 서버에서 로그인과 허용 목록을 확인한다.
  await requireAllowedUser();
  return (
    <>
      {/* 기상알림이 홈 값을 내놓기 전이라 빈 틀로 보인다(forecast = null) */}
      <Weather today={todayFullLabel()} forecast={null} />
      <Grid>
        <Suspense fallback={<CardSkeleton icon="news" title="알아둘 소식" />}>
          <NewsCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="regulation" title="규제" />}>
          <RegulationCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
          <BidCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className={FULL_ROW} />}>
          <DeliveryCard />
        </Suspense>
      </Grid>
    </>
  );
}

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid-card";
import { DeliveryCard } from "./_components/delivery-card";
import { Hero } from "./_components/hero";
import { MarketCard } from "./_components/market-card";
import { CardSkeleton, Grid } from "./_components/ui";
import { todayFullLabel } from "./_lib/format";

// 홈: 맨 위 날씨 줄(기상알림), 아래 카드 3개 — 시장동향(규제·뉴스) | 나라장터 입찰, 오늘 배차(한 줄 전체).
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
      <Hero today={todayFullLabel()} forecast={null} />
      <Grid>
        <Suspense fallback={<CardSkeleton icon="market" title="시장동향" />}>
          <MarketCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
          <BidCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className="min-[1000px]:col-span-2" />}>
          <DeliveryCard />
        </Suspense>
      </Grid>
    </>
  );
}

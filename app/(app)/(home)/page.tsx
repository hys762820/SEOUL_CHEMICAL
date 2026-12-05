import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { CardLoading, HomeGrid } from "./_components/home-card";
import { BidCard, DeliveryCard, NewsCard, RegulationCard } from "./_components/sections";
import { WeatherHero } from "./_components/weather-hero";
import { todayFullLabel } from "./_lib/format";

// 홈(뼈대 디자인): 맨 위 날씨 영역(기상알림), 아래 분야 카드. 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md).
// 카드 순서는 위쪽 메뉴 순서(시장동향 뉴스·규제 → 나라장터 입찰 → 배차). 넓으면 2열, 좁으면 1열.
// 카드마다 따로 불러와서, 한 분야가 느리거나 실패해도 나머지 카드는 먼저 보인다.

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
      <WeatherHero today={todayFullLabel()} forecast={null} />
      <HomeGrid>
        <Suspense fallback={<CardLoading icon="news" title="알아둘 소식" />}>
          <NewsCard />
        </Suspense>
        <Suspense fallback={<CardLoading icon="regulation" title="규제" />}>
          <RegulationCard />
        </Suspense>
        <Suspense fallback={<CardLoading icon="bid" title="나라장터 신규 공고" />}>
          <BidCard />
        </Suspense>
        <Suspense fallback={<CardLoading icon="delivery" title="오늘 배차" />}>
          <DeliveryCard />
        </Suspense>
      </HomeGrid>
    </>
  );
}

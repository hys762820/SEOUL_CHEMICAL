import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "../page-frame";
import { CardLoading, HomeGrid } from "./_components/home-card";
import { BidCard, DeliveryCard, NewsCard, RegulationCard } from "./_components/sections";
import { todayLabel } from "./_lib/format";

// 홈: 각 분야가 _lib/public.ts 로 내놓은 값을 카드로 모아 보여 준다(home.md).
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
      <PageHead title="홈" note={`오늘 ${todayLabel()}`} />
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

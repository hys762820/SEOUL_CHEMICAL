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
import { seoulHourMinute, todayFullLabel } from "./_lib/format";

// 홈(1600×900 한 화면에 다 보이게):
//   맨 위: 남색 영역(날짜 · 인사말 · 지금 시각, 관세환율 유리 칸 네 개)
//   아래 카드(넓은 화면 3열):
//     [오늘 배차 (2칸)            ] [나라장터 입찰]
//     [알아둘 소식   ] [규제      ] [  (세로로 김) ]
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.
// 주소 끝에 ?preview=1 을 붙이면 '예시 화면': 입찰·배차를 가짜 값(가명)으로 보여 준다.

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
      {/* 위쪽 메뉴(64) + 본문 위아래 여백(48)을 뺀 높이를 채운다. 카드 아래 줄이 남는 높이를 가져간다. */}
      <div className="flex flex-col gap-4 min-[1100px]:min-h-[calc(100dvh-112px)]">
        {preview && <PreviewNotice />}
        <Hero dateLabel={todayFullLabel()} now={seoulHourMinute()}>
          <Suspense fallback={<FxStripLoading />}>
            <FxStrip />
          </Suspense>
        </Hero>

        <div className="grid flex-1 gap-4 min-[1100px]:grid-cols-3 min-[1100px]:grid-rows-[auto_1fr]">
          <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className="min-[1100px]:col-span-2" />}>
            <DeliveryTodayCard className="min-[1100px]:col-span-2" preview={preview} delay={120} />
          </Suspense>
          <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" className="min-[1100px]:row-span-2" />}>
            <BidCard className="min-[1100px]:row-span-2" preview={preview} delay={200} />
          </Suspense>
          <Suspense fallback={<CardSkeleton icon="news" title="알아둘 소식" />}>
            <NewsCard delay={280} />
          </Suspense>
          <Suspense fallback={<CardSkeleton icon="regulation" title="규제" />}>
            <RegulationCard delay={360} />
          </Suspense>
        </div>
      </div>
      <SettingsGear />
    </>
  );
}

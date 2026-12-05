import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid";
import { CardSkeleton } from "./_components/card";
import { DeliveryTodayCard } from "./_components/delivery-today";
import { FxStrip, FxStripLoading } from "./_components/fx-strip";
import { NewsCard } from "./_components/news";
import { PreviewNotice } from "./_components/preview-notice";
import { RegulationCard } from "./_components/regulation";
import { SettingsGear } from "./_components/settings-gear";
import { WeatherCard } from "./_components/weather";
import { todayFullLabel } from "./_lib/format";

// 홈(1600×900 한 화면에 다 보이게):
//   맨 위 줄: 날짜 · 제목 | 관세환율 띠(네 나라)
//   오늘 운영: 강설 예보(남색 카드) | 오늘 배차(2칸)
//   살펴볼 것: 알아둘 소식 | 규제 | 나라장터 입찰 — 화면 아래 끝까지 늘어난다
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.
// 주소 끝에 ?preview=1 을 붙이면 '예시 화면': 입찰·배차를 가짜 값(가명)으로 보여 준다.

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** 넓은 화면: 3열(같은 줄 카드는 높이를 맞춘다) */
const ROW = "grid gap-4 min-[1100px]:grid-cols-3";
/** 2칸 차지 */
const SPAN2 = "min-[1100px]:col-span-2";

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
    {/* 위쪽 메뉴(64) + 본문 위아래 여백(48)을 뺀 높이를 채운다. 마지막 줄이 남는 높이를 가져간다. */}
    <div className="grid gap-4 min-[1100px]:min-h-[calc(100dvh-112px)] min-[1100px]:grid-rows-[auto_auto_1fr]">
      <div className="grid gap-4">
        {preview && <PreviewNotice />}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex-none">
            <p className="text-[12.5px] font-medium text-faint">{todayFullLabel()}</p>
            <h1 className="text-[24px] leading-tight font-bold tracking-[-0.03em] text-ink">오늘의 업무 현황</h1>
          </div>
          <div className="min-w-0 basis-[1100px] grow">
            <Suspense fallback={<FxStripLoading />}>
              <FxStrip />
            </Suspense>
          </div>
        </div>
      </div>

      {/* 오늘 운영 */}
      <div className={ROW}>
        {/* 기상알림이 홈 값을 내놓기 전이라 빈 틀(forecast = null) */}
        <WeatherCard forecast={null} delay={60} />
        <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className={SPAN2} />}>
          <DeliveryTodayCard className={SPAN2} preview={preview} delay={120} />
        </Suspense>
      </div>

      {/* 살펴볼 것 */}
      <div className={ROW}>
        <Suspense fallback={<CardSkeleton icon="news" title="알아둘 소식" />}>
          <NewsCard delay={180} />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="regulation" title="규제" />}>
          <RegulationCard delay={240} />
        </Suspense>
        <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
          <BidCard preview={preview} delay={300} />
        </Suspense>
      </div>
    </div>
    <SettingsGear />
    </>
  );
}

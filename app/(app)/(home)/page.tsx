import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid";
import { CardSkeleton } from "./_components/card";
import { HeaderDateTime } from "./_components/clock";
import { DeliveryTodayCard } from "./_components/delivery-today";
import { FxStrip, FxStripLoading } from "./_components/fx-strip";
import { NewsCard } from "./_components/news";
import { RegulationCard } from "./_components/regulation";
import { SettingsGear } from "./_components/settings-gear";
import { Snow } from "./_components/snow";
import { previewCaseOf } from "./_components/preview-toggle";
import { seoulHourMinute, todayFullLabel } from "./_lib/format";

// 홈(2026-12-06 담당자가 준 그림대로, 1600×900 한 화면에 다 보이게):
//   맨 위: 날짜 · 시각 · (예시 화면에서만 눈사람 · 눈 예보 알림) · 오른쪽 끝 관세환율. [예시 화면] 버튼은 '오늘 배차' 카드 머리
//     ('입찰 확인' · '배차 확인' 버튼은 2026-12-08 담당자 요청으로 뺐다. 카드 머리의 › 로 들어간다)
//   가운데(넓은 화면): 왼쪽 2칸 = [업계 주요 뉴스] 아래 [규제 동향][나라장터 입찰], 오른쪽 1칸 = [오늘 배차](세로로 길게)
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.
// 주소 끝에 ?preview=1 을 붙이면 '예시 화면': 눈 예보(눈사람)와 배차만 가짜 값(가명)으로 보여 준다. 뉴스 · 규제 · 입찰 · 환율은 늘 실제 값(2026-12-09 담당자 요청).

/** 블록 사이 간격: 화면이 높을수록 넓게(730px 높이 16px → 최대 24px) */
const GAP = "gap-[clamp(16px,calc((100dvh_-_730px)/8_+_16px),24px)]";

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
  // ?preview=1 · upcoming · none: 배차 예시 모습(오늘 있음 · 예정만 · 없음). 눈 예보는 셋 다 예시
  const previewCase = previewCaseOf((await searchParams).preview);
  const preview = previewCase !== null;
  return (
    <>
      {/* 위쪽 메뉴(64) + 본문 위아래 여백(48)을 뺀 높이를 채운다. 가운데 카드 묶음이 남는 높이를 가져간다.
          아래 여백(pb-2): 카드가 화면 아래 가까이까지 오게(2026-12-06 담당자 요청, 예전 pb-7) */}
      <div className={`flex flex-col ${GAP} min-[721px]:pb-2 min-[1100px]:[zoom:1.1] min-[1100px]:w-[calc(min(100vw-64px,1628px)/1.1)] min-[1100px]:ml-[calc(50%-min(100vw-64px,1628px)/2.2)] min-[1100px]:min-h-[calc((100dvh-112px)/1.1)]`}>
        {/* 제목 줄 + 관세환율: 눈이 내리는 자리(relative) */}
        <div className={`relative flex flex-col ${GAP}`}>
          <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {/* 제목 자리에 날짜와 시각(2026-12-09 담당자 요청). 제목 '오늘의 브리핑'은 화면 읽기용으로만 */}
            <h1 className="sr-only">오늘의 브리핑</h1>
            <HeaderDateTime initial={seoulHourMinute()} dateLabel={todayFullLabel()} />
            {/* 눈사람 · 눈 예보 알림은 예시 화면에서만 은은하게 나타나 그 자리에 머문다(2026-12-09 담당자 요청) */}
            <Suspense fallback={null}>
              <Snow preview={preview} />
            </Suspense>
            {/* 관세환율: 흰 카드 없이 배경 위에 국기 · 코드 · 오름/내림 · 환율을 나란히, 오른쪽 끝에 맞춤(2026-12-09 담당자 요청) */}
            <div className="flex min-w-0 flex-1 justify-end max-[1099px]:order-last max-[1099px]:basis-full max-[1099px]:justify-start">
              <Suspense fallback={<FxStripLoading />}>
                <FxStrip />
              </Suspense>
            </div>
            {/* '예시 화면' 버튼은 '오늘 배차' 카드 머리로 옮겼다(2026-12-09 담당자 요청, preview-toggle.tsx) */}
          </header>

        </div>

        {/* 가운데(넓은 화면): 3열 × 2줄. 왼쪽 2칸 = 뉴스(위) · 규제와 입찰(아래), 오른쪽 1칸 = 오늘 배차(두 줄).
            배차 카드는 줄을 나눠 받아(subgrid) 하늘 바탕 요약의 아래 끝이 뉴스 카드 아래 끝과 맞는다(2026-12-09 담당자 요청) */}
        <div className={`grid ${GAP} min-[1100px]:flex-1 min-[1100px]:grid-cols-3 min-[1100px]:grid-rows-[auto_minmax(0,1fr)]`}>
          <Suspense fallback={<CardSkeleton icon="news" title="업계 주요 뉴스" className="min-[1100px]:col-span-2" />}>
            <NewsCard delay={120} className="min-w-0 min-[1100px]:col-span-2" />
          </Suspense>
          <div className={`grid ${GAP} min-[721px]:grid-cols-2 min-[1100px]:col-span-2`}>
            <Suspense fallback={<CardSkeleton icon="regulation" title="규제 동향" />}>
              <RegulationCard delay={200} />
            </Suspense>
            <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
              <BidCard delay={280} />
            </Suspense>
          </div>
          {/* 오른쪽 1칸: 오늘 배차(두 줄 차지) */}
          <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" className="min-[1100px]:col-start-3 min-[1100px]:row-span-2 min-[1100px]:row-start-1" />}>
            <DeliveryTodayCard preview={previewCase} delay={360} className="min-[1100px]:col-start-3 min-[1100px]:row-span-2 min-[1100px]:row-start-1" />
          </Suspense>
        </div>
      </div>
      <SettingsGear />
    </>
  );
}

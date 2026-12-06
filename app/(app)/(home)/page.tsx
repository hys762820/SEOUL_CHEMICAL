import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { BidCard } from "./_components/bid";
import { CardSkeleton } from "./_components/card";
import { HeaderClock } from "./_components/clock";
import { DeliveryTodayCard } from "./_components/delivery-today";
import { FxStrip, FxStripLoading } from "./_components/fx-strip";
import { NewsCard } from "./_components/news";
import { PreviewNotice } from "./_components/preview-notice";
import { RegulationCard } from "./_components/regulation";
import { SettingsGear } from "./_components/settings-gear";
import { Snow } from "./_components/snow";
import { seoulHourMinute, todayFullLabel } from "./_lib/format";

// 홈(2026-12-06 담당자가 준 그림대로, 1600×900 한 화면에 다 보이게):
//   맨 위: 제목 '오늘의 브리핑' · 서울 시각 | 날짜 · (눈 예보 알림) · 오른쪽 [입찰 확인 →](남색) [배차 확인 →]
//     입찰은 중요해서 홈 요약만 보고 넘기지 말고 꼭 입찰 화면에서 보게 버튼을 둔다(2026-12-06 담당자 요청, 견적 접수 버튼 대신)
//   그 아래: 관세환율 흰 카드 한 줄. 눈 예보가 있으면 제목 줄 · 환율 카드 위에 눈이 10초 내림
//   가운데(넓은 화면): 왼쪽 2칸 = [업계 주요 뉴스] 아래 [규제 동향][나라장터 입찰], 오른쪽 1칸 = [오늘 배차](세로로 길게)
// 각 분야가 _lib/public.ts 로 내놓은 값만 쓴다(home.md). 카드마다 따로 불러와서 한 분야가 느리거나 실패해도 나머지는 보인다.
// 주소 끝에 ?preview=1 을 붙이면 '예시 화면': 뉴스·입찰·배차를 가짜 값(가명)으로 보여 준다.

/** 블록 사이 간격: 화면이 높을수록 넓게(730px 높이 16px → 최대 24px) */
const GAP = "gap-[clamp(16px,calc((100dvh_-_730px)/8_+_16px),24px)]";

const BUTTON = "inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[13px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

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
      {/* 위쪽 메뉴(64) + 본문 위아래 여백(48)을 뺀 높이를 채운다. 가운데 카드 묶음이 남는 높이를 가져간다.
          아래 여백(pb-2): 카드가 화면 아래 가까이까지 오게(2026-12-06 담당자 요청, 예전 pb-7) */}
      <div className={`flex flex-col ${GAP} min-[721px]:pb-2 min-[1100px]:min-h-[calc(100dvh-112px)]`}>
        {/* 제목 줄 + 관세환율: 눈이 내리는 자리(relative) */}
        <div className={`relative flex flex-col ${GAP}`}>
          <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <h1 className="text-[24px] leading-tight font-extrabold tracking-[-0.035em] text-ink">오늘의 브리핑</h1>
            <HeaderClock initial={seoulHourMinute()} dateLabel={todayFullLabel()} />
            {preview && <PreviewNotice />}
            {/* 눈 예보가 있을 때만 알림 + 눈 10초. 예보를 읽는 동안에도 나머지는 먼저 보인다 */}
            <Suspense fallback={null}>
              <Snow preview={preview} />
            </Suspense>
            <nav aria-label="바로가기" className="ml-auto flex flex-wrap gap-2">
              {/* 예시 화면 켜고 끄기(2026-12-06 담당자 요청). 켜져 있으면 노란 '예시 끄기'로 실제 화면에 돌아간다 */}
              <Link
                href={preview ? "/" : "/?preview=1"}
                title={preview ? "실제 값으로 돌아가기" : "뉴스·입찰·배차를 가짜 값(가명)으로 채운 예시 화면 보기"}
                className={`${BUTTON} px-3 ${preview ? "bg-[#fff4de] text-[#8a5300] hover:bg-[#ffecc4]" : "text-muted hover:bg-[#eef2f8] hover:text-brand-navy"}`}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                {preview ? "예시 끄기" : "예시 화면"}
              </Link>
              <Link href="/bid" className={`${BUTTON} bg-brand-navy text-white hover:bg-brand-navy-hover`}>
                입찰 확인
                <span aria-hidden="true">→</span>
              </Link>
              <Link href="/quote/delivery" className={`${BUTTON} border border-line bg-white text-ink hover:bg-[#f4f7fb]`}>
                배차 확인
                <span aria-hidden="true">→</span>
              </Link>
            </nav>
          </header>

          <Suspense fallback={<FxStripLoading />}>
            <FxStrip />
          </Suspense>
        </div>

        <div className={`grid ${GAP} min-[1100px]:flex-1 min-[1100px]:grid-cols-3`}>
          {/* 왼쪽 2칸: 업계 주요 뉴스(위) · 규제와 입찰(아래 나란히) */}
          <div className={`flex min-w-0 flex-col ${GAP} min-[1100px]:col-span-2`}>
            <Suspense fallback={<CardSkeleton icon="news" title="업계 주요 뉴스" />}>
              <NewsCard preview={preview} delay={120} />
            </Suspense>
            <div className={`grid flex-1 ${GAP} min-[721px]:grid-cols-2`}>
              <Suspense fallback={<CardSkeleton icon="regulation" title="규제 동향" />}>
                <RegulationCard delay={200} />
              </Suspense>
              <Suspense fallback={<CardSkeleton icon="bid" title="나라장터 입찰" />}>
                <BidCard preview={preview} delay={280} />
              </Suspense>
            </div>
          </div>

          {/* 오른쪽 1칸: 오늘 배차(세로로 길게) */}
          <Suspense fallback={<CardSkeleton icon="delivery" title="오늘 배차" />}>
            <DeliveryTodayCard preview={preview} delay={360} />
          </Suspense>
        </div>
      </div>
      <SettingsGear />
    </>
  );
}

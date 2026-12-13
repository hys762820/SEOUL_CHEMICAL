// 이 파일은 뉴스 화면을 불러오는 동안 보여 줄 "뼈대 화면" 역할을 한다. (2026-12-04)
// 기사를 DB 에서 읽는 몇 초 동안 화면이 비어 있으면 직원이 고장 난 줄 알고 다시 누르게 된다.
// 그래서 실제 화면과 같은 모양(주요 소식 한 칸 목록 → 탭 줄 → 기사 표)의 회색 막대를 은은하게 깜빡여 보여 준다(2026-12-11 UI 세부에 맞춰 다시 그림).
// 다 불러오면 같은 자리에 실제 기사가 들어와 화면이 덜 흔들린다. 서버·브라우저 어디서나 그려진다(상태 없음).

/** 회색 막대 하나 */
function Bar({ className }: { className: string }) {
  return <span className={`block rounded bg-line-soft ${className}`} />;
}

/** 기사 표 한 줄 모양 (제목·언론사 | 나라 | 구분 | 날짜, 실제 표 ROW_GRID 와 같은 칸) */
function Row({ wide = false }: { wide?: boolean }) {
  return (
    <span className="grid h-11 grid-cols-[minmax(0,1fr)_48px_104px_84px_88px] items-center gap-x-12 border-b border-line-soft px-4 max-[1280px]:gap-x-6 max-[900px]:flex max-[900px]:h-auto max-[900px]:min-h-11 max-[900px]:flex-wrap max-[900px]:gap-x-2 max-[900px]:py-2.5">
      <Bar className={`h-3.5 ${wide ? "w-11/12" : "w-3/4"}`} />
      {/* 900px 미만: 실제 표처럼 제목 아래 작은 줄 하나 */}
      <Bar className="h-3 w-48 min-[900px]:hidden" />
      <Bar className="h-3 w-8 max-[900px]:hidden" />
      <Bar className="h-3 w-20 max-[900px]:hidden" />
      <Bar className="h-3 w-20 max-[900px]:hidden" />
      <span className="max-[900px]:hidden" />
    </span>
  );
}

/** 주요 소식 목록 모양. 실제(news-overview.tsx 의 BriefList)와 같게 한 칸에 5줄(한 줄 44px: 구분 · 제목 · 언론사·날짜) */
function BriefList() {
  return (
    <span className="block">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="flex h-11 items-center gap-2 border-b border-line-soft last:border-b-0">
          <Bar className="h-3 w-8" />
          <Bar className={`h-3.5 flex-1 ${i % 2 === 0 ? "max-w-[60%]" : "max-w-[45%]"}`} />
          <Bar className="ml-auto h-3 w-32 max-[900px]:w-16" />
        </span>
      ))}
    </span>
  );
}

/** 기사 표 모양: 칸 이름 · 분류 버튼 · 머리줄 · 기사 줄 (안쪽 상자 없이) */
function Card() {
  return (
    <span className="block">
      <span className="block h-10 rounded-t-card border-b border-line bg-[#f3f5f9] max-[900px]:hidden" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Row key={i} wide={i % 2 === 0} />
      ))}
    </span>
  );
}

export function NewsSkeleton() {
  return (
    // 화면 읽기 프로그램에는 "불러오는 중"이라고 한 번만 알린다
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">뉴스를 불러오는 중입니다…</span>
      {/* 주요 소식 상자 */}
      {/* 실제 주요 소식과 같은 모양: 흰 바탕 + 빨간 윗줄, 한 칸 목록 (2026-12-11) */}
      <div aria-hidden="true" className="mb-4 rounded-card shadow-card border border-line border-t-4 border-t-red-700 bg-white px-4 pt-[11px] pb-3 sm:px-5">
        <span className="mb-1.5 flex items-center gap-2">
          <span className="text-card font-bold text-red-700">주요 소식</span>
          <Bar className="ml-auto h-3 w-8" />
          <Bar className="h-7 w-40 rounded-md" />
        </span>
        <BriefList />
      </div>
      {/* 탭·검색·목록 */}
      <div aria-hidden="true">
        {/* 한 줄: 왼쪽 탭, 오른쪽 품목·검색·기간. 카드 밖(실제 화면과 같게, 2026-12-12 뉴스 6·8) */}
        <span className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line">
          <span className="flex flex-wrap gap-1.5">
            {/* 고른 탭 하나만 진하게, 나머지는 글자 탭처럼 옅게 (실제 탭과 같은 모양) */}
            {["w-24", "w-24", "w-16", "w-36", "w-20"].map((w, i) => (
              <Bar key={i} className={`h-9 rounded-lg ${w} ${i === 0 ? "" : "opacity-50"}`} />
            ))}
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <Bar className="h-8 w-28 rounded-md" />
            <Bar className="h-8 w-36 rounded-md" />
            <Bar className="h-8 w-72 rounded-md" />
          </span>
        </span>
        {/* 표 자체가 카드 (2026-12-12) */}
        <div className="rounded-card shadow-card border border-line bg-white">
          <Card />
          <p className="py-3 text-center text-body text-muted">기사를 불러오는 중입니다…</p>
        </div>
      </div>
    </div>
  );
}

// 이 파일은 뉴스 화면을 불러오는 동안 보여 줄 "뼈대 화면" 역할을 한다. (2026-12-04)
// 기사를 DB 에서 읽는 몇 초 동안 화면이 비어 있으면 직원이 고장 난 줄 알고 다시 누르게 된다.
// 그래서 실제 화면과 같은 모양(주요 소식 상자 → 탭 줄 → 나란한 두 칸)의 회색 막대를 은은하게 깜빡여 보여 준다.
// 다 불러오면 같은 자리에 실제 기사가 들어와 화면이 덜 흔들린다. 서버·브라우저 어디서나 그려진다(상태 없음).

/** 회색 막대 하나 */
function Bar({ className }: { className: string }) {
  return <span className={`block rounded bg-line-soft ${className}`} />;
}

/** 기사 한 줄 모양 (제목 + 언론사·날짜) */
function Row({ wide = false }: { wide?: boolean }) {
  return (
    <span className="block border-b border-line-soft py-2.5 last:border-b-0">
      <Bar className={`h-4 ${wide ? "w-11/12" : "w-4/5"}`} />
      <Bar className="mt-2 h-3 w-1/3" />
    </span>
  );
}

/**
 * 주요 소식 한 칸 모양. 실제 칸(news-overview.tsx 의 BriefColumn)과 같게:
 * 상자 없이 칸 이름 + 기사 3줄(한 줄 80px, 제목 아래 언론사·날짜). 2026-12-05 디자인 정리에 맞춰 다시 그림
 */
function BriefColumn() {
  return (
    <span className="block min-w-0 lg:px-5 lg:first:pl-0 lg:last:pr-0">
      <span className="mb-0.5 flex items-center border-b border-line-soft pb-2">
        <Bar className="h-5 w-20" />
        <Bar className="ml-auto h-3 w-24" />
      </span>
      {[0, 1, 2].map((i) => (
        <span key={i} className="flex h-20 flex-col justify-center gap-2 border-b border-line-soft last:border-b-0">
          <Bar className={`h-4 ${i % 2 === 0 ? "w-4/5" : "w-3/5"}`} />
          <Bar className="h-3 w-28" />
        </span>
      ))}
    </span>
  );
}

/** 기사 칸 하나 모양 */
function Card() {
  return (
    <span className="block rounded-card border border-line-soft">
      <span className="flex items-center justify-between border-b border-line-soft px-4 py-3">
        <Bar className="h-4 w-32" />
        <Bar className="h-3 w-10" />
      </span>
      <span className="flex gap-1.5 px-4 pt-3">
        {["w-14", "w-16", "w-12", "w-16"].map((w, i) => (
          <Bar key={i} className={`h-7 rounded-full ${w}`} />
        ))}
      </span>
      <span className="block px-4 py-1">
        {[0, 1, 2, 3].map((i) => (
          <Row key={i} wide={i % 2 === 0} />
        ))}
      </span>
    </span>
  );
}

export function NewsSkeleton() {
  return (
    // 화면 읽기 프로그램에는 "불러오는 중"이라고 한 번만 알린다
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">뉴스를 불러오는 중입니다…</span>
      {/* 주요 소식 상자 */}
      {/* 실제 주요 소식과 같은 모양: 흰 바탕 + 얇은 빨간 윗줄, 두 칸은 세로줄로만 나눔 (2026-12-05) */}
      <div aria-hidden="true" className="mb-3 rounded-card shadow-card border border-line border-t-4 border-t-[#c62828] bg-white px-4 pt-[11px] pb-3 sm:px-5">
        <span className="mb-3 flex items-center gap-2">
          <span className="text-card font-bold text-[#b71c1c]">주요 소식</span>
          <Bar className="h-3 w-12" />
          <Bar className="ml-auto h-7 w-24 rounded-md" />
        </span>
        <span className="grid gap-4 lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-line-soft">
          <BriefColumn />
          <BriefColumn />
        </span>
      </div>
      {/* 탭·검색·목록 */}
      <div aria-hidden="true" className="rounded-card shadow-card border border-line bg-white px-3 py-3 sm:px-5">
        <span className="mb-3 flex flex-wrap gap-1.5">
          {/* 고른 탭 하나만 진하게, 나머지는 글자 탭처럼 옅게 (실제 탭과 같은 모양) */}
          {["w-28", "w-28", "w-24", "w-24", "w-28", "w-16"].map((w, i) => (
            <Bar key={i} className={`h-9 rounded-lg ${w} ${i === 0 ? "" : "opacity-50"}`} />
          ))}
        </span>
        <span className="mb-3 flex flex-wrap items-center gap-2">
          <Bar className="h-9 w-64 rounded-lg" />
          <Bar className="h-9 w-48 rounded-lg" />
          <span className="ml-auto text-body text-muted">기사를 불러오는 중입니다…</span>
        </span>
        <span className="grid gap-4 lg:grid-cols-2">
          <Card />
          <Card />
        </span>
      </div>
    </div>
  );
}

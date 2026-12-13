import Link from "next/link";
import { SearchBox } from "./search-box";
import { viewHref } from "./view";
import type { ViewState } from "./view";

// 규제 화면 검색창 줄과 검색 결과 글(2026-12-08, 61단계). 서버에서 그린다.
// - SearchRow: 검색창 칸(2026-12-08 자리 옮김). 따로 한 줄을 쓰지 않고 표 위 줄 오른쪽, 기간 버튼(또는 그 탭의 버튼 묶음) 바로 왼쪽에 끼운다.
//   폭은 260px, 줄 폭이 모자라면 120px 까지 줄어든다(ListToolbar 오른쪽 칸이 줄바꿈하지 않고 줄인다, 휴대폰 폭은 줄바꿈).
// - SearchResult: 왼쪽 표 상자 맨 위 한 줄 "‘단어’ 검색 결과 N건 ×" (+ 기간 밖 결과가 있으면 "기간 밖에 N건 더 있어요 · 전체 기간에서 찾기").
// - SearchEmpty: 0건일 때 표 상자 안 글 "찾는 내용이 없어요. 다른 단어로 찾아보세요."(+ 기간 밖 링크).

export function SearchRow({ view }: { view: ViewState }) {
  return (
    <div className="w-[260px] max-w-full min-w-[120px] shrink">
      {/* key 를 주지 않는다: 주소가 바뀔 때마다 새로 그리면 치는 중에 글자 칸을 놓친다(바깥 변경은 search-box.tsx 가 맞춘다) */}
      <SearchBox value={view.q} baseHref={viewHref(view, { q: "" })} />
    </div>
  );
}

/** 기간 밖 결과 안내(기간이 있는 목록만). 없으면 null */
function OutsideLink({ view, outside }: { view: ViewState; outside: number | undefined }) {
  if (!outside || view.period === "all") return null;
  return (
    <span className="text-ink">
      기간 밖에 {outside}건 더 있어요 ·{" "}
      <Link href={viewHref(view, { period: "all", from: null, to: null })} className="font-semibold text-brand-sky hover:underline">
        전체 기간에서 찾기
      </Link>
    </span>
  );
}

export function SearchResult({ view, total, outside }: { view: ViewState; total: number; outside?: number }) {
  if (!view.q.trim()) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-soft px-4 py-2 text-body">
      <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
        &lsquo;<b className="font-bold">{view.q.trim()}</b>&rsquo; 검색 결과 <b className="font-bold">{total}</b>건
        <Link
          href={viewHref(view, { q: "" })}
          aria-label="검색 지우기"
          title="검색 지우기"
          className="ml-1.5 inline-flex size-6 items-center justify-center rounded text-body leading-none text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          ×
        </Link>
      </span>
      {total > 0 && <OutsideLink view={view} outside={outside} />}
    </div>
  );
}

export function SearchEmpty({ view, outside }: { view: ViewState; outside?: number }) {
  return (
    <div className="space-y-2">
      <p>{outside && outside > 0 ? "선택한 기간에 검색 결과가 없습니다." : "검색 결과가 없습니다. 검색어나 필터를 확인하세요."}</p>
      {outside ? (
        <p className="text-body">
          <OutsideLink view={view} outside={outside} />
        </p>
      ) : null}
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { REMOVED_LABEL, splitRemoved } from "../_lib/removed-item";
import { LIST_ANCHOR } from "./pager";
import { FitFrame } from "./fit-frame";
import { RowKeys } from "./row-keys";
import { Marked, markNode } from "./marked";

// 규제 화면 탭들이 같이 쓰는 "왼쪽 표 + 오른쪽 상세" 틀(2026-12-05). 서버에서 그린다(펼치기·화살표 키만 row-keys.tsx).
// - 넓은 화면(md 이상): 왼쪽 표 약 40% | 사이 16px | 오른쪽 상세 약 60%. 두 상자는 같은 높이로 고정(창 아래 끝까지, 최소 640px, fit-frame.tsx).
//   왼쪽은 한 쪽 줄 수(?size=)를 상자 높이에 맞춘다. 줄바꿈으로 넘칠 때만 목록 안에서 스크롤하고, 쪽 넘김("전체 N건" + ‹ 1 2 ›)은 왼쪽 상자 맨 아래.
//   오른쪽 상세가 길면 오른쪽 상자 안에서만 스크롤(다른 줄을 고르면 맨 위). 머리줄 메뉴가 상자 밖으로 펼쳐져야 해서 왼쪽 상자는 넘침을 자르지 않는다.
//   (2026-12-08) 오른쪽 상자는 relative: 안쪽 링크의 sr-only(absolute) 글자가 상자 밖 페이지 기준으로 놓여 바깥 페이지가 빈 공간만큼 더 스크롤되던 것을 막는다.
// - 좁은 화면: 높이 고정 없이 10줄, 오른쪽 상자 없이 한 줄씩 쌓고, 고른 줄(주소에 ?sel= 이 있을 때) 바로 아래에 상세.
// - 상자: 흰 바탕, 1px 테두리 #dfe4ee, 모서리 6px. 머리줄: 옅은 회색 #f3f5f9, 회색 글자 600, 아래 1px 선.
//   줄(2026-12-13): 위아래 8px · 좌우 16px · 최소 높이 50px · 줄 간격 1.5, 이름·품목은 보통 굵기(팀 굵기 규칙에 500이 없어 400). 변경 내역이 좁아 칸이 위아래로 쌓일 때만 위아래 6px.
//   줄 사이 1px 옅은 선, 세로 가운데. 마우스를 올리면 아주 옅은 바탕. 고른 줄은 옅은 하늘색 #e8f4fb 만(왼쪽 띠 없음).

export const MD_BORDER = "border-[#dfe4ee]";
export const MD_HEAD_BG = "bg-[#f3f5f9]";
export const MD_SELECTED_BG = "bg-[#e8f4fb]";
/** 넓은 화면 두 상자 높이(fit-frame.tsx 가 재서 --md-h 로 준다. 재기 전에는 600px) */
export const MD_FIT_HEIGHT = "md:h-[var(--md-h,600px)]";
/** 머리줄 거르기가 걸렸을 때 글자 색 */
export const MD_FILTER_ON = "text-[#1c6f99]";

/** 왼쪽 표 칸: 품목 | 이름 + 작은 줄 | 날짜(오른쪽). 넓은 화면만 칸으로 나누고 좁은 화면은 쌓는다 */
export const MD_COLS = "grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-0.5 md:max-xl:gap-x-2 md:grid-cols-[min(88px,22%)_minmax(0,1fr)_fit-content(39%)] md:items-center";
// 변경 내역 전용(2026-12-13): 품목 | 이름 | 구분 | 날짜. 1280px 화면에서도 한 줄로 나란히 두고, 휴대폰처럼 더 좁을 때만 품목과 날짜를 위아래로 쌓는다.
const CHANGE_COLS = "grid grid-cols-[minmax(0,1fr)_min(32%,110px)] items-center gap-x-2 gap-y-0.5 @min-[380px]:grid-cols-[74px_minmax(0,1fr)_56px_102px] @min-[450px]:grid-cols-[74px_minmax(0,1fr)_var(--md-cat,78px)_var(--md-date,102px)] @min-[570px]:gap-x-4";
const WIDE_CELL = "col-span-2 @min-[380px]:col-span-1";

/** 품목 칸이 없는 표(알림 받는 사람): 이름 + 작은 줄 | 오른쪽 */
export const MD_COLS_2 = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5";

/** 한 줄의 모양(왼쪽 표) */
export type MasterRow = {
  key: string; // ?sel= 값
  href: string; // 이 줄을 고르는 주소
  item: ReactNode; // 품목 칸(글자, 링크 아님: 줄 전체가 링크)
  /**
   * 품목이 여러 개일 때 전체 이름(2026-12-08). 있으면 품목 칸을 두 줄로: 첫 품목 이름(칸보다 길 때만 "…") / 아래 작은 회색 "외 N개".
   * 마우스를 올리면 전체 이름("글루콘산소다, 인산, …")이 뜬다. 없거나 하나면 item 글자 그대로 한 줄
   */
  itemNames?: string[];
  title: string; // 이름(한 줄로 자르고 전체는 title. 변경 내역은 긴 이름만 두 줄까지)
  titleLang?: string;
  sub?: ReactNode; // 이름 아래 작은 회색 한 줄
  date?: ReactNode; // 오른쪽 날짜(공간이 부족하면 줄바꿈)
};

export function MasterDetail({
  head,
  rows,
  selectedKey,
  mobileOpenKey,
  detail,
  empty,
  footer,
  label,
  above,
  categoryColumn = false,
  dateBadge = false,
  noItem = false,
  size,
  page,
  highlight = [],
}: {
  highlight?: readonly string[]; // 검색 단어(61단계, list-search.ts searchTerms): 품목·이름·작은 줄에서 걸린 글자를 굵게
  head: ReactNode; // 머리줄(MasterHead)
  rows: MasterRow[];
  selectedKey: string | null; // 넓은 화면에서 고른 줄(없으면 첫 줄)
  mobileOpenKey: string | null; // 좁은 화면에서 상세를 펼칠 줄(주소에 ?sel= 이 있을 때만)
  detail: ReactNode; // 고른 줄 상세(오른쪽 상자 안, 좁은 화면은 그 줄 아래)
  empty: ReactNode; // 줄이 없을 때 왼쪽 상자 안 글
  footer?: ReactNode; // 쪽 넘김("전체 N건" 포함). 왼쪽 상자 맨 아래
  label: string; // 화면 읽기 프로그램용 목록 이름
  above?: ReactNode; // 왼쪽 상자 머리줄 위(조건 칩 등)
  categoryColumn?: boolean; // 변경 내역의 보조 문구를 별도 구분 열에 표시
  dateBadge?: boolean; // 날짜 옆에 D-N 배지가 붙는 목록(변경 내역): 1440px 화면에서 날짜 칸을 넓히고 구분 칸을 줄인다
  noItem?: boolean; // 품목 칸 없이 두 칸(알림 받는 사람)
  size: number; // 지금 한 쪽 줄 수(?size=)
  page: number; // 지금 쪽(줄 수가 바뀌면 보던 첫 줄이 든 쪽으로)
}) {
  return (
    <FitFrame size={size} page={page} anchor={anchorOf(rows, mobileOpenKey, size, page)} className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section
        id={LIST_ANCHOR}
        aria-label={label}
        data-list-box
        className={`${categoryColumn ? "@container" : ""} ${dateBadge ? "[--md-cat:56px] [--md-date:144px]" : ""} flex min-w-0 scroll-mt-4 flex-col overflow-visible rounded-card shadow-card border ${MD_BORDER} bg-white ${MD_FIT_HEIGHT}`}
      >
        {above && <div data-list-above>{above}</div>}
        {head}
        {rows.length === 0 ? (
          <div className="flex-1 px-4 py-10 text-center text-body text-ink">{empty}</div>
        ) : (
          <RowKeys className="flex-1 md:min-h-0 md:overflow-y-auto">
            <ul className="divide-y divide-line-soft">
              {rows.map((r) => {
                const on = r.key === selectedKey;
                return (
                  <li key={r.key}>
                    <Link
                      href={r.href}
                      scroll={false}
                      data-row
                      aria-current={on ? "true" : undefined}
                      className={`${categoryColumn ? `${CHANGE_COLS} py-1.5 @min-[380px]:py-2` : `${noItem ? MD_COLS_2 : MD_COLS} py-2`} min-h-[50px] px-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky ${
                        on ? MD_SELECTED_BG : "hover:bg-canvas"
                      }`}
                    >
                      {!noItem &&
                        (r.itemNames && r.itemNames.length > 1 ? (
                          <span className={categoryColumn ? `min-w-0 ${WIDE_CELL}` : "min-w-0"} title={r.itemNames.join(", ")}>
                            <span className="block truncate text-body leading-normal font-normal text-ink">{markNode(splitRemoved(r.itemNames[0]).name, highlight)}</span>
                            <span className="block text-sub leading-normal text-muted">외 {r.itemNames.length - 1}개</span>
                          </span>
                        ) : typeof r.item === "string" && splitRemoved(r.item).removed ? (
                          <span className={categoryColumn ? `min-w-0 ${WIDE_CELL}` : "min-w-0"} title={r.item}>
                            <span className="block truncate text-body leading-normal font-normal text-ink">{markNode(splitRemoved(r.item).name, highlight)}</span>
                            <span className="block text-sub leading-normal text-muted">{REMOVED_LABEL}</span>
                          </span>
                        ) : (
                          <span title={typeof r.item === "string" ? r.item : undefined} className={`min-w-0 truncate text-body leading-normal font-normal text-ink ${categoryColumn ? WIDE_CELL : ""}`}>{markNode(r.item, highlight)}</span>
                        ))}
                      <span className="min-w-0">
                        <span lang={r.titleLang} title={r.title} className={`${categoryColumn ? "line-clamp-2 break-keep [overflow-wrap:anywhere]" : "block truncate"} text-body leading-normal font-normal text-ink`}>
                          <Marked text={r.title} terms={highlight} />
                        </span>
                        {!categoryColumn && r.sub && <span title={typeof r.sub === "string" ? r.sub : undefined} className="block truncate text-sub leading-normal text-muted">{markNode(r.sub, highlight)}</span>}
                      </span>
                      {categoryColumn && (
                        <span className="min-w-0 break-keep text-sub leading-normal text-muted [overflow-wrap:anywhere]">
                          {markNode(r.sub, highlight)}
                        </span>
                      )}
                      {r.date ? <span className={`${categoryColumn ? WIDE_CELL : ""} min-w-0 ${categoryColumn ? "text-sub" : "text-body"} text-ink tabular-nums ${noItem ? "text-right whitespace-nowrap" : "break-keep [overflow-wrap:anywhere] md:text-right"}`}>{r.date}</span> : <span />}
                    </Link>
                    {/* 좁은 화면: 고른 줄 바로 아래 상세 */}
                    {r.key === mobileOpenKey && <div className="border-t border-line-soft bg-white px-4 py-4 [overflow-wrap:anywhere] md:hidden">{detail}</div>}
                  </li>
                );
              })}
            </ul>
          </RowKeys>
        )}
        {footer && (
          <div data-list-foot className="border-t border-line-soft px-4 py-3">
            {footer}
          </div>
        )}
      </section>
      {/* 고른 줄이 바뀌면 새로 그려 스크롤이 맨 위로(key) */}
      <section
        key={selectedKey ?? "none"}
        aria-label="자세히"
        tabIndex={0}
        data-detail-box
        className={`relative hidden min-w-0 rounded-card shadow-card border ${MD_BORDER} bg-white px-6 py-5 [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky md:block md:overflow-y-auto ${MD_FIT_HEIGHT}`}
      >
        {rows.length === 0 ? <p className="py-10 text-center text-body text-ink">고를 줄이 없습니다.</p> : detail}
      </section>
    </FitFrame>
  );
}

/** 줄 수가 바뀔 때 놓치지 않을 줄: 주소로 고른 줄(?sel=)이 이 쪽에 있으면 그 줄의 전체 순번, 없으면 undefined(지금 쪽 첫 줄) */
function anchorOf(rows: MasterRow[], explicitKey: string | null, size: number, page: number): number | undefined {
  const i = explicitKey == null ? -1 : rows.findIndex((r) => r.key === explicitKey);
  return i < 0 ? undefined : (page - 1) * size + i;
}

/** 머리줄: 품목 | 이름 | 날짜 칸 이름(거르기 단추가 들어간다) */
export function MasterHead({ item, title, category, date, noItem = false }: { category?: ReactNode; item?: ReactNode; title: ReactNode; date?: ReactNode; noItem?: boolean }) {
  return (
    <div data-list-head className={`${category ? CHANGE_COLS : noItem ? MD_COLS_2 : MD_COLS} rounded-t-card border-b ${MD_BORDER} ${MD_HEAD_BG} px-4 py-2.5 text-body font-semibold text-muted`}>
      {!noItem && <div className={category ? `min-w-0 ${WIDE_CELL}` : "min-w-0"}>{item}</div>}
      <div className="min-w-0">{title}</div>
      {category && <div className="min-w-0">{category}</div>}
      <div className={category ? `${WIDE_CELL} min-w-0 text-right` : noItem ? "text-right" : "md:text-right"}>{date}</div>
    </div>
  );
}

// ---- 오른쪽 상세 조각(위에서 아래 순서: 태그 줄 → 제목 + 원문 링크 → 날짜 상자 → 적용 여부 → 관련 품목 → 원문 글 → 출처) ----

/** 태그 줄: 구분(작은 남색 테두리) + 세부 글자 + 기한 배지 */
export function DetailTags({ kind, detail, badges }: { kind: ReactNode; detail?: ReactNode; badges?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 text-body">
      <span className="inline-block rounded border border-brand-navy px-1.5 py-px text-sub font-bold text-brand-navy">{kind}</span>
      {detail && <span className="font-semibold text-brand-navy">{detail}</span>}
      {badges}
    </div>
  );
}

/** 제목(20~21px 남색 굵게) + 바로 아래 원문 링크들 */
export function DetailTitle({ title, lang, links = [], note }: { title: string; lang?: string; links?: { label: string; url: string }[]; note?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 lang={lang} className="text-card leading-snug font-bold tracking-[-0.02em] break-keep [overflow-wrap:anywhere] text-brand-navy">
        {title}
      </h2>
      {note}
      {links.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-body">
          {links.map((l) => (
            <a key={l.url + l.label} href={l.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-sky hover:underline">
              {l.label} ↗<span className="sr-only"> (새 창에서 열림)</span>
            </a>
          ))}
        </p>
      )}
    </div>
  );
}

/** 날짜 상자(옅은 회색 작은 상자 가로로): 공포 / 시행(+ 배지) / 의결 등 */
export function DateBoxes({ boxes }: { boxes: { label: string; value: ReactNode; badge?: ReactNode }[] }) {
  if (boxes.length === 0) return null;
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {boxes.map((b) => (
        <div key={b.label} className="min-w-[120px] rounded-md bg-canvas px-3 py-2">
          <p className="text-sub font-normal text-muted">{b.label}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink tabular-nums">
            {b.value}
            {b.badge}
          </p>
        </div>
      ))}
    </div>
  );
}

/**
 * 한눈에 보는 칸(2026-12-12): 공포일 · 시행일(D-N) · 적용 여부처럼 같은 폭의 작은 칸을 한 줄로(휴대폰 폭은 두 칸씩)
 */
/** wideLast: 마지막 칸 제목이 길 때(지정 고시 "우리 제품 적용") 첫 칸을 줄이고 마지막 칸을 넓혀 1280 화면에서도 배지가 제목 옆에 들어가게 */
export function SummaryBoxes({ boxes, wideLast = false }: { boxes: { label: string; labelExtra?: ReactNode; value: ReactNode; badge?: ReactNode }[]; wideLast?: boolean }) {
  return (
    <div className={`mb-3 grid grid-cols-2 gap-2 ${boxes.length < 3 ? "" : wideLast ? "sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.2fr)]" : "sm:grid-cols-3"}`}>
      {boxes.map((b) => (
        <div key={b.label} className="min-w-0 rounded-md bg-canvas px-3 py-2 [overflow-wrap:anywhere]">
          {b.labelExtra ? (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-sub font-normal text-muted">
              <p>{b.label}</p>
              {b.labelExtra}
            </div>
          ) : (
            <p className="text-sub font-normal text-muted">{b.label}</p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink tabular-nums">
            {b.value}
            {b.badge}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 원문 링크 한 줄(2026-12-12): 첫 링크는 굵게, 나머지는 그 옆 작은 글자. "(국가법령정보센터)"는 짧게 빼고 마우스를 올리면 보인다 */
export function DetailLinks({ links }: { links: { label: string; url: string }[] }) {
  if (links.length === 0) return null;
  return (
    <p className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      {links.map((l, i) => (
        <a
          key={l.url + l.label}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          title={l.label}
          className={`text-brand-sky hover:underline ${i === 0 ? "text-body font-bold" : "text-sub"}`}
        >
          {l.label.replace(/\s*\(국가법령정보센터\)$/, "")} ↗<span className="sr-only"> (새 창에서 열림)</span>
        </a>
      ))}
    </p>
  );
}

/** 상세 한 칸(작은 남색 제목 + 내용) */
export function DetailSection({ title, titleExtra, children }: { title: string; titleExtra?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-4 text-body text-ink">
      {titleExtra ? (
        <div className="mb-1 flex flex-wrap items-center gap-x-1.5 gap-y-2">
          <h3 className="text-body font-bold text-brand-navy">{title}</h3>
          {titleExtra}
        </div>
      ) : (
        <h3 className="mb-1 text-body font-bold text-brand-navy">{title}</h3>
      )}
      {children}
    </section>
  );
}

/** 맨 아래 가는 선 위 출처 한 줄 */
export function DetailSource({ children }: { children: ReactNode }) {
  return <p className="mt-5 border-t border-line-soft pt-3 text-sub text-muted">{children}</p>;
}

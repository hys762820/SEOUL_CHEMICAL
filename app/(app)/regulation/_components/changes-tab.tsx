import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { APPLIES_MEANING } from "../_lib/applicability";
import type { Applies } from "../_lib/applicability";
import { APPLIES_ORDER } from "../_lib/alert";
import type { ChangesPage, LastRun } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { ChangeItem } from "./change-item";
import { FILTER_LABEL, PERIOD_LABEL, seoulDateTime, viewHref } from "./view";
import type { Period, ViewState } from "./view";

// 바뀐 내역 탭: 설명 한 줄 + 해당 여부 범례 → 기간 버튼(최근 7일 기본 / 30일 / 전체) → 목록(한 페이지 20줄) → 페이지 나누기.
// 정렬: 감지일 최신 순 → 같은 날이면 해당 여부 순서. 줄을 누르면 자세히 보기(change-item.tsx).
// [확인했음]·"확인한 것도 보기"는 화면에서 뺐다(DB reviewed 칸과 actions.ts의 markChangeReviewed는 그대로 둔다).

const PERIODS: Period[] = [7, 30, "all"];

export function ChangesTab({
  data,
  lastRun,
  view,
  alertsOff,
  today,
}: {
  data: ChangesPage;
  lastRun: LastRun | null;
  view: ViewState;
  alertsOff: Set<number>; // 알림 꺼진 품목: 목록에는 보이고 "알림 꺼짐" 표시
  today: string; // 서울 오늘 YYYY-MM-DD ("시행 예정" 표시용)
}) {
  if (view.filter === "failed") return <FailedSources lastRun={lastRun} view={view} />;
  const { rows, total, page, pageCount, pageSize } = data;
  const first = rows.length ? (page - 1) * pageSize + 1 : 0;
  const last = rows.length ? first + rows.length - 1 : 0;

  return (
    <Panel>
      {/* 설명 한 줄과 범례 */}
      <p className="text-[12px] text-faint">
        구분 · 이름 · 무엇이 바뀌었나 · 우리 해당 여부 · 날짜 순서로 보여줍니다. 줄을 누르면 자세한 내용과 원문 링크가 나옵니다.
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-faint">
        {APPLIES_ORDER.map((a: Applies) => (
          <li key={a} className="inline-flex items-center gap-1">
            <AppliesBadge applies={a} /> = {APPLIES_MEANING[a]}
          </li>
        ))}
      </ul>

      {/* 거르기 표시와 기간 버튼 */}
      <div className="mt-3 mb-1 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3 text-[12.5px]">
        <div className="text-muted">
          {view.filter ? (
            <>
              <b className="text-ink">{FILTER_LABEL[view.filter]}</b>만 보는 중 ·{" "}
              <Link href={viewHref(view, { filter: null })} className="text-brand-sky hover:underline">
                모두 보기
              </Link>
            </>
          ) : (
            <>바뀐 규제와 법령</>
          )}
        </div>
        <div className="inline-flex overflow-hidden rounded-md border border-line" role="group" aria-label="기간">
          {PERIODS.map((p) => {
            const active = view.period === p;
            return (
              <Link
                key={String(p)}
                href={viewHref(view, { period: p })}
                aria-current={active ? "true" : undefined}
                className={`px-3 py-1 font-semibold ${active ? "bg-brand-navy text-white" : "bg-white text-muted hover:text-ink"} ${
                  p !== 7 ? "border-l border-line" : ""
                }`}
              >
                {PERIOD_LABEL[String(p)]}
              </Link>
            );
          })}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted">{emptyText(view.period)}</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((c) => (
            <ChangeItem key={c.id} c={c} alertsOff={c.itemNo != null && alertsOff.has(c.itemNo)} today={today} />
          ))}
        </ul>
      )}

      {/* 페이지 나누기 */}
      {total > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3 text-[12.5px]">
          <span className="text-muted tabular-nums">
            전체 {total}건 중 {first}~{last}
          </span>
          {pageCount > 1 && (
            <nav className="flex items-center gap-1" aria-label="페이지">
              <PageLink view={view} page={page - 1} disabled={page <= 1} label="이전" />
              {pageNumbers(page, pageCount).map((n, i) =>
                n === null ? (
                  <span key={`gap${i}`} className="px-1 text-faint">
                    …
                  </span>
                ) : (
                  <PageLink key={n} view={view} page={n} active={n === page} label={String(n)} />
                ),
              )}
              <PageLink view={view} page={page + 1} disabled={page >= pageCount} label="다음" />
            </nav>
          )}
        </div>
      )}
    </Panel>
  );
}

function emptyText(period: Period): string {
  const span = period === "all" ? "지금까지" : `최근 ${period}일 동안`;
  return `${span} 바뀐 규제·법령이 없습니다. 매일 오전 7시 10분에 확인합니다.`;
}

/** 보여줄 페이지 번호: 처음·끝·지금 앞뒤 1개, 사이는 … (null) */
function pageNumbers(page: number, count: number): (number | null)[] {
  const keep = new Set([1, count, page - 1, page, page + 1].filter((n) => n >= 1 && n <= count));
  const out: (number | null)[] = [];
  let prev = 0;
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (n - prev > 1) out.push(null);
    out.push(n);
    prev = n;
  }
  return out;
}

function PageLink({
  view,
  page,
  label,
  active = false,
  disabled = false,
}: {
  view: ViewState;
  page: number;
  label: string;
  active?: boolean;
  disabled?: boolean;
}) {
  const cls = "min-w-7 rounded-md border px-2 py-0.5 text-center font-semibold tabular-nums";
  if (disabled) return <span className={`${cls} border-line-soft text-faint`}>{label}</span>;
  return (
    <Link
      href={viewHref(view, { page })}
      aria-current={active ? "page" : undefined}
      className={`${cls} ${active ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:text-ink"}`}
    >
      {label}
    </Link>
  );
}

function FailedSources({ lastRun, view }: { lastRun: LastRun | null; view: ViewState }) {
  return (
    <Panel>
      <div className="mb-3 text-[12.5px] text-muted">
        <b className="text-ink">조회 실패</b>만 보는 중 ·{" "}
        <Link href={viewHref(view, { filter: null })} className="text-brand-sky hover:underline">
          모두 보기
        </Link>
      </div>
      {!lastRun ? (
        <p className="py-10 text-center text-muted">아직 실행 기록이 없습니다.</p>
      ) : lastRun.failedSources.length === 0 ? (
        <p className="py-10 text-center text-muted">
          가장 최근 실행({seoulDateTime(lastRun.startedAt)})에서 실패한 출처가 없습니다.
        </p>
      ) : (
        <div className="py-2 text-[13.5px] text-ink">
          <p>가장 최근 실행({seoulDateTime(lastRun.startedAt)})에서 조회에 실패한 출처:</p>
          <ul className="mt-2 list-disc pl-5">
            {lastRun.failedSources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] text-muted">
            실패한 출처는 삭제 여부를 판단하지 않고 다음 실행에서 다시 확인합니다. 자세한 오류는 collection_runs 표에 있습니다.
          </p>
        </div>
      )}
    </Panel>
  );
}

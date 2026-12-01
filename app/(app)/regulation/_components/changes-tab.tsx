import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { APPLIES_ORDER } from "../_lib/alert";
import type { LawItems } from "../_lib/change-words";
import type { ChangesPage, LastRun } from "../_lib/screen-data";
import { AppliesInfo } from "./applies-info";
import { ChangeItem } from "./change-item";
import { HeaderMenu } from "./header-menu";
import type { MenuOption } from "./header-menu";
import { ItemSelect } from "./item-select";
import {
  APPLIES_CODES,
  KIND_LABEL,
  LIST_COLS_MD,
  LIST_GAP,
  PERIOD_LABEL,
  SORT_LABEL,
  TYPE_LABEL,
  seoulDateTime,
  viewHref,
} from "./view";
import type { AppliesCode, ListKind, ListSort, ListType, Period, ViewState } from "./view";

// 바뀐 내역 탭: [품목 선택] [기간 버튼] → 걸린 조건 한 줄 → 표 머리줄 → 목록(한 페이지 20줄) → 페이지 나누기.
// 머리줄(구분 | 대상 법령·품목 | 변경 내용 | 적용 여부 (i) | 일자)의 칸 이름을 누르면 거르기·정렬 선택 상자(header-menu.tsx).
// 상태는 주소(?kind=&type=&applies=&sort=&item=)에 담고, 거르기는 서버에서 DB 조회로 한다(screen-data.ts loadChangesPage).
// 머리줄과 줄은 같은 칸 정의(view.ts LIST_COLS_MD)를 쓴다. 줄을 누르면 자세히 보기(change-item.tsx).
// [확인했음]·"확인한 것도 보기"는 화면에서 뺐다(DB reviewed 칸과 actions.ts의 markChangeReviewed는 그대로 둔다).

const PERIODS: Period[] = [7, 30, "all"];
const KINDS: ListKind[] = ["law", "regulation"];
const TYPES: ListType[] = ["added", "removed", "modified", "revised"];
const SORTS: ListSort[] = ["new", "old"];
const APPLIES_KEYS = Object.keys(APPLIES_CODES) as AppliesCode[];

export function ChangesTab({
  data,
  lastRun,
  view,
  alertsOff,
  today,
  items,
  lawItems,
}: {
  data: ChangesPage;
  lastRun: LastRun | null;
  view: ViewState;
  alertsOff: Set<number>; // 알림 꺼진 품목: 목록에는 보이고 "알림 꺼짐" 표시
  today: string; // 서울 오늘 YYYY-MM-DD ("시행 예정" 표시용)
  items: { no: number; nameKo: string }[]; // 지금 품목 목록(품목 선택 상자)
  lawItems: Map<string, LawItems>; // 법령 이름 → 관련 품목(law-items.ts)
}) {
  if (view.filter === "failed") return <FailedSources lastRun={lastRun} view={view} />;
  const { rows, total, page, pageCount, pageSize } = data;
  const first = rows.length ? (page - 1) * pageSize + 1 : 0;
  const last = rows.length ? first + rows.length - 1 : 0;

  // 머리줄 선택 상자: "전체"는 그 조건을 푼다.
  const opts = <T extends string>(all: string | null, values: T[], label: (v: T) => string, cur: T | null, key: keyof ViewState) => {
    const list: MenuOption[] = all ? [{ label: all, href: viewHref(view, { [key]: null }), selected: cur == null }] : [];
    for (const v of values) list.push({ label: label(v), href: viewHref(view, { [key]: v }), selected: cur === v });
    return list;
  };
  // 적용 여부 순서는 화면 정렬·메일과 같다(alert.ts APPLIES_ORDER).
  const appliesKeys = [...APPLIES_KEYS].sort(
    (a, b) => APPLIES_ORDER.indexOf(APPLIES_CODES[a]) - APPLIES_ORDER.indexOf(APPLIES_CODES[b]),
  );
  const appliesShort = (c: AppliesCode) => (c === "none" ? "해당 없음" : APPLIES_CODES[c]);
  const itemName = (no: number) => {
    const it = items.find((x) => x.no === no);
    return it ? `${it.no}. ${it.nameKo}` : `${no}번 품목`;
  };

  // 걸린 조건 한 줄
  const conds: string[] = [];
  if (view.item != null) conds.push(`품목=${itemName(view.item)}`);
  if (view.kind) conds.push(`구분=${KIND_LABEL[view.kind]}`);
  if (view.type) conds.push(`변경 내용=${TYPE_LABEL[view.type]}`);
  if (view.applies) conds.push(`적용 여부=${appliesShort(view.applies)}`);
  if (view.sort !== "new") conds.push(`일자=${SORT_LABEL[view.sort]}`);

  return (
    <Panel>
      {/* 품목 선택과 기간 버튼 */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <div className="text-muted">바뀐 규제와 법령</div>
        <div className="flex flex-wrap items-center gap-2">
          <ItemSelect
            value={view.item != null ? String(view.item) : ""}
            options={[
              { value: "", label: "전체 품목", href: viewHref(view, { item: null }) },
              ...items.map((it) => ({ value: String(it.no), label: `${it.no}. ${it.nameKo}`, href: viewHref(view, { item: it.no }) })),
            ]}
          />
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
      </div>

      {conds.length > 0 && (
        <p className="mb-2 text-[12.5px] text-muted">
          걸린 조건: <b className="text-ink">{conds.join(" · ")}</b>{" "}
          <Link
            href={viewHref(view, { kind: null, type: null, applies: null, sort: "new", item: null })}
            className="ml-1 rounded border border-line px-1.5 py-px text-brand-sky hover:border-brand-sky"
          >
            모두 풀기
          </Link>
        </p>
      )}

      {/* 표 머리줄: 아래 줄과 같은 칸. 칸 이름을 누르면 거르기·정렬. 좁은 화면에서는 줄이 세로로 쌓여 숨긴다 */}
      <div
        className={`hidden rounded-md border-b border-line bg-canvas py-1.5 text-[11.5px] font-bold text-muted md:grid md:items-center ${LIST_GAP} ${LIST_COLS_MD}`}
      >
        <span>
          <HeaderMenu
            label="구분"
            current={view.kind ? KIND_LABEL[view.kind] : null}
            options={opts("전체", KINDS, (v) => KIND_LABEL[v], view.kind, "kind")}
          />
        </span>
        <span>대상 법령·품목</span>
        <span>
          <HeaderMenu
            label="변경 내용"
            current={view.type ? TYPE_LABEL[view.type] : null}
            options={opts("전체", TYPES, (v) => (v === "revised" ? "개정(법령)" : TYPE_LABEL[v]), view.type, "type")}
          />
        </span>
        <span className="inline-flex items-center">
          <HeaderMenu
            label="적용 여부"
            current={view.applies ? appliesShort(view.applies) : null}
            options={opts("전체", appliesKeys, appliesShort, view.applies, "applies")}
          />
          <AppliesInfo />
        </span>
        <span className="text-right">
          <HeaderMenu
            label="일자"
            current={view.sort !== "new" ? SORT_LABEL[view.sort] : null}
            options={opts(null, SORTS, (v) => SORT_LABEL[v], view.sort, "sort")}
            align="right"
          />
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted">
          {conds.length > 0 ? "걸린 조건에 맞는 바뀐 내역이 없습니다." : emptyText(view.period)}
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((c) => (
            <ChangeItem
              key={c.id}
              c={c}
              alertsOff={c.itemNo != null && alertsOff.has(c.itemNo)}
              today={today}
              related={c.source === "law" ? (lawItems.get(c.nameKo ?? "") ?? null) : undefined}
            />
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
            실패한 출처는 삭제 여부를 판단하지 않고 다음 실행에서 다시 확인합니다. 자세한 오류는 실행 기록에 남아 있습니다.
          </p>
        </div>
      )}
    </Panel>
  );
}

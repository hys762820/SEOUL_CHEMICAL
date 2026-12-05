import Link from "next/link";
import { LIST_ANCHOR, Pager } from "./pager";
import { Panel } from "@/app/(app)/page-frame";
import { lawPageUrl } from "../_adapters/law-go-kr";
import { SOURCE_INFO } from "../_lib/change-words";
import { LAW_WATCH } from "../_lib/law-watch";
import { adLawKind } from "../_lib/antidumping-view";
import { GAZETTE_AD_FIELD, GAZETTE_CORRECTION_FIELD, gazetteLawName, isGazetteField } from "../_lib/gazette-view";
import { billPageUrl } from "../_adapters/assembly";
import { APPLIES_ORDER } from "../_lib/alert";
import type { LawItems } from "../_lib/change-words";
import type { ChangesPage } from "../_lib/screen-data";
import type { NoticesPage } from "../_lib/notice-screen";
import { NoticeItem } from "./notice-parts";
import { AppliesInfo } from "./applies-info";
import { ChangeItem } from "./change-item";
import { ConditionChips } from "./condition-chips";
import type { Chip } from "./condition-chips";
import { HeaderMenu } from "./header-menu";
import type { MenuOption } from "./header-menu";
import { ItemMultiSelect } from "./item-multi-select";
import { PeriodRange } from "./period-range";
import {
  APPLIES_CODES,
  KIND_LABEL,
  LIST_MAX_W,
  LIST_MENU_ROW_CHANGES,
  PERIOD_LABEL,
  SORT_LABEL,
  TYPE_LABEL,
  viewHref,
} from "./view";
import type { AppliesCode, ListKind, ListSort, ListType, ViewState } from "./view";

// 변경 내역 탭: 제목 줄("규제·법령 변경 내역", [품목 선택] [최근 7일] [최근 30일] [기간 설정]) → 걸린 조건 칩 줄 → 메뉴 줄 → 목록(한 쪽 10줄) → 쪽 넘김.
// 메뉴 줄(2026-12-03, 머리줄 자리): 각 칸 위에 품목 선택 | 구분 ▾ · 변경 내용 ▾ | 적용 여부 ▾ (i) | 정렬: 최신 순 ▾(header-menu.tsx).
// 한 건 = 세 줄(change-item.tsx): [품목 태그] 이름 + 해당 여부 / 무엇이 바뀌었나 / 구분 · 공포 · 시행 · 출처 · 원문 ↗.
// 상태는 주소(?kind=&type=&applies=&sort=&item=&period=&from=&to=)에 담고, 거르기는 서버에서 DB 조회로 한다(screen-data.ts loadChangesPage).
// 칩(condition-chips.tsx)은 머리줄 메뉴로 거는 조건(구분·변경 내용·적용 여부·일자 정렬)에만 있고 ✕로 하나씩 푼다. 없으면 칩 줄을 숨긴다.
// 기간은 오른쪽 버튼에만 보인다: 눌린 [최근 7일]·[최근 30일]을 한 번 더 누르면 전체 기간(?period=all), [기간 설정]은 날짜를 정하면 "11/01~11/30"과 ✕.
// 전체 기간이면 버튼 줄 앞에 작은 글씨 "전체 기간". 품목은 오른쪽 품목 체크 목록에만 보인다(item-multi-select.tsx, 여러 개 고를 수 있음, [전체 해제]로 풀림).
// 구분 "예고"(?kind=notice, 2026-12-04): 입법예고·행정예고 표(regulation_law_notices)를 따로 읽어 같은 줄 모양으로(notice-parts.tsx NoticeItem).
//   날짜 칸은 "의견 마감 YYYY.MM.DD" / 상태(예고 중 · D-N, 종료, 예고 취소) / "공고 YYYY.MM.DD". 기간은 처음 본 날(공고일 09:00)로 거른다.
//   "전체"에는 넣지 않고, 예고에는 변경 내용 거르기가 없어 "예고"를 고르면 변경 내용 조건을 풀고 그 메뉴를 숨긴다. 첫 화면 카드 숫자에도 넣지 않는다.
// [확인했음]·"확인한 것도 보기"는 화면에서 뺐다(DB reviewed 칸과 actions.ts의 markChangeReviewed는 그대로 둔다).

const QUICK_PERIODS: (7 | 30)[] = [7, 30];
const KINDS: ListKind[] = ["law", "regulation"];
const TYPES: ListType[] = ["added", "removed", "modified", "revised"];
const SORTS: ListSort[] = ["new", "old"];
const APPLIES_KEYS = Object.keys(APPLIES_CODES) as AppliesCode[];

export function ChangesTab({
  data,
  view,
  alertsOff,
  today,
  items,
  lawItems,
  checkedText,
  notices = null,
}: {
  data: ChangesPage;
  notices?: NoticesPage | null; // 구분 "예고"일 때만(page.tsx). 그때는 data 대신 이것을 그린다
  view: ViewState;
  alertsOff: Set<number>; // 알림 꺼진 품목: 목록에는 보이고 "알림 꺼짐" 표시
  today: string; // 서울 오늘 YYYY-MM-DD ("시행 예정" 표시용)
  items: { no: number; nameKo: string; use?: string }[]; // 지금 품목 목록(품목 선택 상자, "용도에 따라" 질문의 등록된 용도)
  lawItems: Map<string, LawItems>; // 법령 이름 → 관련 품목(law-items.ts)
  checkedText: string | null; // 마지막 확인 "12/01 07:30"(빈 목록 문구 끝에 붙인다). 기록 없으면 null
}) {
  const noticeMode = view.kind === "notice" && notices != null;
  const { rows } = data;
  const { total, page, pageCount } = noticeMode ? notices : data;
  // 줄 3번째 줄 끝 원문 링크(도착지 이름): 법령은 그 법령 원문(법률·시행령·시행규칙·고시), MSDS·위험물은 그 출처 화면. 세관장확인·화학물질 정보는 자세히 보기 링크만
  const sourceLinkFor = (c: (typeof rows)[number]): { label: string; url: string } | null => {
    if (c.source === "law" && isGazetteField(c.field)) {
      // 관보 공고(2026-12-05, 37단계): 관보 PDF 화면(열쇠에 주소를 둔다)
      return { label: "관보 원문", url: c.key };
    }
    if (c.source === "law" && c.field === "국회 본회의 가결") {
      // 국회 법률안(2026-12-04): 의안 상세(의안정보시스템)
      return { label: "의안 원문", url: billPageUrl(c.key) };
    }
    if (c.source === "law") {
      const name = c.nameKo ?? "";
      const kind = LAW_WATCH.find((w) => w.name === name)?.kind ?? adLawKind(name); // 덤핑방지관세 규칙·고시(28단계)
      const role =
        kind === "admrul" ? "고시" : name.endsWith(" 시행령") ? "시행령" : name.endsWith(" 시행규칙") ? "시행규칙" : /부과에 관한 규칙$/.test(name) ? "규칙" : "법률";
      return name ? { label: `${role} 원문`, url: lawPageUrl(kind, name) } : null;
    }
    const info = SOURCE_INFO[c.source];
    return info.url ? { label: `${info.short} 원문`, url: info.url } : null;
  };
  // "용도에 따라" 줄의 질문에 쓸 품목: 규제 줄은 그 품목, 법령 줄은 관련 품목(모든 품목이면 없음)
  const itemByNo = new Map(items.map((it) => [it.no, it]));
  // 법령 줄 관련 품목: 법령 이름으로(law-items.ts). 관보 공고(37단계)는 이름이 공고 제목이라 — 무역위원회·덤핑 공고는 걸린 품목, 정정 공고는 제목에 든 감시 법령의 관련 품목
  const relatedFor = (c: (typeof rows)[number]): LawItems | null => {
    if (c.field === GAZETTE_AD_FIELD && c.itemNo != null) {
      return { all: false, reason: "", items: [{ no: c.itemNo, nameKo: itemByNo.get(c.itemNo)?.nameKo ?? "", reason: "" }] };
    }
    if (c.field === GAZETTE_CORRECTION_FIELD) return lawItems.get(gazetteLawName(c.nameKo ?? "") ?? "") ?? null;
    return lawItems.get(c.nameKo ?? "") ?? null;
  };
  const usesFor = (c: (typeof rows)[number]) => {
    const nos = c.source === "law" ? (lawItems.get(c.nameKo ?? "")?.all ? [] : (lawItems.get(c.nameKo ?? "")?.items ?? []).map((i) => i.no)) : c.itemNo != null ? [c.itemNo] : [];
    return nos.flatMap((no) => {
      const it = itemByNo.get(no);
      return it ? [{ no, nameKo: it.nameKo, use: it.use ?? "미확인" }] : [];
    });
  };

  // 머리줄 선택 상자: "전체"는 그 조건을 푼다.
  const opts = <T extends string>(all: string | null, values: T[], label: (v: T) => string, cur: T | null, key: keyof ViewState) => {
    const list: MenuOption[] = all ? [{ label: all, href: viewHref(view, { [key]: null }), selected: cur == null }] : [];
    for (const v of values) list.push({ label: label(v), href: viewHref(view, { [key]: v }), selected: cur === v });
    return list;
  };
  // 적용 여부 순서는 화면 정렬·메일과 같다(alert.ts APPLIES_ORDER).
  const appliesKeys = [...APPLIES_KEYS].sort((a, b) => APPLIES_ORDER.indexOf(APPLIES_CODES[a]) - APPLIES_ORDER.indexOf(APPLIES_CODES[b]));
  const appliesShort = (c: AppliesCode) => (c === "none" ? "해당 없음" : APPLIES_CODES[c]);

  // 걸린 조건 칩: 머리줄 메뉴 조건만(구분 → 변경 내용 → 적용 여부 → 일자). ✕ 주소는 그 조건만 푼 것(1쪽으로).
  const chips: Chip[] = [];
  if (view.kind) chips.push({ label: "구분", value: KIND_LABEL[view.kind], clearHref: viewHref(view, { kind: null }) });
  if (view.type && !noticeMode) chips.push({ label: "변경 내용", value: TYPE_LABEL[view.type], clearHref: viewHref(view, { type: null }) });
  if (view.applies) chips.push({ label: "적용 여부", value: appliesShort(view.applies), clearHref: viewHref(view, { applies: null }) });
  if (view.sort !== "new") chips.push({ label: "일자", value: SORT_LABEL[view.sort], clearHref: viewHref(view, { sort: "new" }) });
  const filtered = chips.some((c) => !(noticeMode && c.label === "구분")) || view.itemList.length > 0; // 기간 말고 걸린 조건이 있는지(빈 목록 안내 글)

  return (
    <Panel>
      <div className={`mx-auto ${LIST_MAX_W}`}>
        {/* 제목 줄: 품목 선택과 기간 버튼 */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <div className="font-semibold text-ink">규제·법령 변경 내역</div>
          <div className="flex flex-wrap items-center gap-2">
            {/* 변경 내용 ▾ | 기간 버튼(2026-12-03 목록 위 메뉴 줄에서 옮김). 품목 ▾는 목록 머리줄 품목 칸 위 */}
            <span className={`text-[12.5px] font-semibold text-ink ${noticeMode ? "hidden" : ""}`}>
              <HeaderMenu
                label="변경 내용"
                current={view.type ? TYPE_LABEL[view.type] : null}
                options={opts("전체", TYPES, (v) => (v === "revised" ? "개정(법령)" : TYPE_LABEL[v]), view.type, "type")}
                align="right"
              />
            </span>
            {view.period === "all" && <span className="text-[11.5px] text-ink">전체 기간</span>}
            {/* 눌린 버튼을 한 번 더 누르면 기간 없음(전체 기간). [기간 설정] 상자가 잘리지 않게 overflow-hidden을 쓰지 않는다 */}
            <div className="inline-flex rounded-md border border-line" role="group" aria-label="기간">
              {QUICK_PERIODS.map((p, i) => {
                const active = view.period === p;
                return (
                  <Link
                    key={p}
                    href={viewHref(view, { period: active ? "all" : p, from: null, to: null })}
                    aria-current={active ? "true" : undefined}
                    title={active ? "한 번 더 누르면 전체 기간" : undefined}
                    className={`px-3 py-1 font-semibold ${i === 0 ? "rounded-l-md" : "border-l border-line"} ${
                      active ? "bg-brand-navy text-white" : "bg-white text-ink"
                    }`}
                  >
                    {PERIOD_LABEL[String(p)]}
                  </Link>
                );
              })}
              <PeriodRange key={`${view.from}~${view.to}`} view={view} />
            </div>
          </div>
        </div>

        <ConditionChips chips={chips} />

        {/* 쪽을 넘기면 여기(목록 표 맨 위)로 온다 */}
        <div id={LIST_ANCHOR} className="scroll-mt-4" />
        {/* 목록 위 메뉴 줄(2026-12-03, 머리줄 자리): 각 칸 바로 위에 칸 폭에 맞춰 — 품목 ▾ | "규제·법령" | 구분 ▾ | 적용 여부 ▾ (i) | 정렬(오른쪽). 칸은 LIST_ROW_CHANGES 와 같다. 변경 내용 ▾는 위쪽 기간 버튼 왼쪽.
            휴대폰 폭은 한 줄로 모아 줄바꿈 */}
        <div className={LIST_MENU_ROW_CHANGES}>
          <span className="hidden md:block" />
          <div className="min-w-0">
            <ItemMultiSelect key={view.itemList.join(",")} view={view} items={items} />
          </div>
          <span>규제·법령</span>
          <div>
            <HeaderMenu
              label="구분"
              current={view.kind ? KIND_LABEL[view.kind] : null}
              options={opts("전체", KINDS, (v) => KIND_LABEL[v], view.kind, "kind").map((o, i) =>
                // "예고"를 고르면 변경 내용 조건을 푼다(예고에는 변경 내용이 없다)
                KINDS[i - 1] === "notice" ? { ...o, href: viewHref(view, { kind: "notice", type: null }) } : o,
              )}
            />
          </div>
          <div className="inline-flex items-center">
            <HeaderMenu
              label="적용 여부"
              current={view.applies ? appliesShort(view.applies) : null}
              options={opts("전체", appliesKeys, appliesShort, view.applies, "applies")}
            />
            <AppliesInfo />
          </div>
          <div className="md:justify-self-end">
            <HeaderMenu sort label={`정렬: ${SORT_LABEL[view.sort]}`} current={null} options={opts(null, SORTS, (v) => SORT_LABEL[v], view.sort, "sort")} align="right" />
          </div>
        </div>

        {noticeMode ? (
          notices.rows.length === 0 ? (
            <p className="py-10 text-center text-ink">{filtered ? "걸린 조건에 맞는 예고가 없습니다." : noticeEmptyText(view)}</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {notices.rows.map((n) => (
                <NoticeItem key={n.id} n={n} related={lawItems.get(n.lawName) ?? null} today={today} view={view} />
              ))}
            </ul>
          )
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-ink">{filtered ? "걸린 조건에 맞는 변경 내역이 없습니다." : emptyText(view, checkedText)}</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {rows.map((c) => (
              <ChangeItem
                key={c.id}
                c={c}
                alertsOff={c.itemNo != null && alertsOff.has(c.itemNo)}
                today={today}
                related={c.source === "law" ? relatedFor(c) : undefined}
                view={view}
                uses={c.applies === "용도에 따라" ? usesFor(c) : []}
                sourceLink={sourceLinkFor(c)}
              />
            ))}
          </ul>
        )}

        {/* 쪽 넘김: 왼쪽 "전체 N건", 가운데 ‹ 쪽 번호 ›(pager.tsx). 목록과 사이에 선 없이 여백만 */}
        {total > 0 && <Pager view={view} page={page} pageCount={pageCount} total={total} />}
      </div>
    </Panel>
  );
}

function periodWords(view: ViewState): string {
  return view.period === "all"
    ? "지금까지"
    : view.period === "range"
      ? `${view.from ?? "처음"} ~ ${view.to ?? "오늘"} 동안`
      : `최근 ${view.period}일 동안`;
}

function noticeEmptyText(view: ViewState): string {
  return `${periodWords(view)} 공고된 입법예고·행정예고가 없습니다. 기간을 넓혀 보세요.`;
}

function emptyText(view: ViewState, checkedText: string | null): string {
  const span =
    view.period === "all"
      ? "지금까지"
      : view.period === "range"
        ? `${view.from ?? "처음"} ~ ${view.to ?? "오늘"} 동안`
        : `최근 ${view.period}일 동안`;
  return `${span} 변경된 규제·법령이 없습니다.${checkedText ? ` (마지막 확인 ${checkedText})` : " 매일 오전 7시 30분에 확인합니다."}`;
}

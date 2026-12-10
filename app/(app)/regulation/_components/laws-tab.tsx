import type { ReactNode } from "react";
import { groupLaws, hasUpcoming } from "../_lib/law-groups";
import type { LawRowView } from "../_lib/screen-data";
import type { NoticeView } from "../_lib/notice-view";
import type { BillView } from "../_lib/bill-view";
import type { AntidumpingView } from "../_lib/antidumping-screen";
import type { LawItems } from "../_lib/change-words";
import { AD_GROUP_NAME } from "../_lib/antidumping-view";
import { AntidumpingDetail } from "./antidumping-row";
import { HeaderMenu } from "./header-menu";
import { LawGroupDetail } from "./law-group-row";
import { ItemMultiSelect } from "./item-multi-select";
import { ButtonGroup, ListToolbar } from "./list-toolbar";
import { MasterDetail, MasterHead, type MasterRow } from "./master-detail";
import type { LawGroup } from "../_lib/law-groups";
import { Pager } from "./pager";
import { dotDate, shortDateTime, viewHref } from "./view";
import { SearchEmpty, SearchResult } from "./search-row";
import { antidumpingHaystack, lawGroupHaystack, matcher } from "./search-text";
import type { SearchContext } from "./search-text";
import type { LawSort, ViewState } from "./view";

// 관련 법령 탭(2026-12-05 왼쪽 표 + 오른쪽 상세, master-detail.tsx). 화면만 그린다(자료는 screen-data.ts loadLawView 그대로).
// 감시 법령을 "법률 + 시행령 + 시행규칙" 묶음 한 줄씩(세관장확인 고시는 혼자 한 줄, law-groups.ts) + 덤핑방지관세 묶음. 묶음 이름 가나다순.
// 왼쪽 표: 품목 | 법령 묶음 이름 + 작은 줄 "시행규칙 · 일부개정"(가장 최근 판) | 시행일. 한 쪽 10줄, 쪽 넘김은 표 맨 아래.
// 표 위 한 줄: 왼쪽 "감시 37건 · 덤핑방지관세 41건", 오른쪽 [전체][곧 시행·시행 예정 N](?soon=1, list-toolbar.tsx).
// 머리줄: 품목 ▼(거르기, "모든 품목" 묶음은 늘 보임) · 날짜 칸 ▼ = 정렬(이름 순 기본 / 시행일 최신 / 시행일 오래된 순, ?lsort=eff|eff_old).
//   시행일이 없는 묶음(덤핑방지관세 포함)은 정렬 방향과 상관없이 맨 뒤, 같으면 이름 순.
// 오른쪽: 고른 묶음(?sel=묶음 열쇠, 없으면 첫 줄)의 예전 펼친 내용(law-group-row.tsx LawGroupDetail, antidumping-row.tsx AntidumpingDetail).
// (2026-12-08, 61단계) 검색창(?q=): 묶음 이름·안의 법령 이름·최근 판·관련 품목(이름·다른 이름·CAS·HS)으로 거른다(search-text.ts). 기간이 없는 목록이라 "기간 밖"은 없다.

const AD_KEY = "antidumping";
const LAW_SORT_TEXT: Record<LawSort, string> = { name: "이름 순", eff: "시행일 최신", eff_old: "시행일 오래된 순" };

export function LawsTab({
  rows,
  lastCheckedAt,
  headerCheckedAt,
  today,
  view,
  items,
  notices = [],
  antidumping = null,
  bills = [],
  searchCtx = null,
  search = null,
}: {
  searchCtx?: SearchContext | null; // 검색창(61단계). 검색어가 없으면 null
  search?: ReactNode; // 검색창 칸(2026-12-08): 표 위 줄 오른쪽, 버튼 묶음 바로 왼쪽
  rows: LawRowView[];
  notices?: NoticeView[]; // 입법예고·행정예고(notice-screen.ts loadNotices, 2026-12-04). 묶음마다 붙인다
  /** 덤핑방지관세 묶음(2026-12-04, 28단계). 표가 없으면 null → 묶음 없음. related = law-items.ts 의 묶음 관련 품목 */
  antidumping?: { view: AntidumpingView; related: LawItems | null } | null;
  bills?: BillView[]; // 국회 법률안(bill-screen.ts loadBills, 2026-12-04 30단계). 법률 묶음마다 붙인다
  lastCheckedAt: string | null; // 법령 확인 실행이 끝난 시각
  headerCheckedAt: string | null; // 화면 제목 줄의 마지막 확인 시각
  today: string;
  view: ViewState;
  items: { no: number; nameKo: string }[]; // 품목 거르기 메뉴
}) {
  // 품목 거르기(?item=19,4): 고른 품목이 관련 품목에 들어 있는 묶음만("모든 품목" 묶음은 늘 보인다). 곧 시행 거르기와 같이 쓴다
  const byItem = (g: LawGroup) =>
    view.itemList.length === 0 || Boolean(g.related?.all) || Boolean(g.related?.items.some((i) => view.itemList.includes(i.no)));
  const groupMatch = searchCtx ? matcher(searchCtx, lawGroupHaystack) : undefined;
  const groups = groupLaws(rows, today, notices, bills)
    .filter(byItem)
    .filter((g) => !groupMatch || groupMatch(g));
  const soonCount = groups.filter(hasUpcoming).length;
  // 덤핑방지관세 묶음: 다른 묶음과 가나다순으로 섞는다. 품목 거르기는 걸린 품목으로, "곧 시행·시행 예정"에는 넣지 않는다(시행일 개념이 아님)
  const adShown =
    antidumping != null &&
    !view.soon &&
    (view.itemList.length === 0 || Boolean(antidumping.related?.items.some((i) => view.itemList.includes(i.no)))) &&
    (!searchCtx ||
      Boolean(
        matcher(searchCtx, antidumpingHaystack)?.({ name: AD_GROUP_NAME, rules: antidumping.view.rules, related: antidumping.related }) ?? true,
      ));
  type Entry = { key: string; name: string; g: LawGroup | null; eff: string | null };
  const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name, "ko");
  const shown: Entry[] = [
    ...(view.soon ? groups.filter(hasUpcoming) : groups).map((g) => ({ key: g.key, name: g.name, g, eff: g.shownEffective })),
    ...(adShown ? [{ key: AD_KEY, name: AD_GROUP_NAME, g: null, eff: null }] : []),
  ].sort((a, b) => {
    if (view.lawSort === "name") return byName(a, b);
    // 시행일 정렬: 시행일이 없는 묶음은 늘 맨 뒤
    if (!a.eff || !b.eff) return a.eff ? -1 : b.eff ? 1 : byName(a, b);
    const d = view.lawSort === "eff" ? b.eff.localeCompare(a.eff) : a.eff.localeCompare(b.eff);
    return d || byName(a, b);
  });
  const total = shown.length;
  const pageCount = Math.max(1, Math.ceil(total / view.size));
  const page = Math.min(view.page, pageCount);
  const pageRows = shown.slice((page - 1) * view.size, page * view.size);
  const sel = pageRows.find((e) => e.key === view.sel) ?? pageRows[0] ?? null;
  const lawText = lastCheckedAt ? shortDateTime(lastCheckedAt) : null;
  const sameAsHeader = lawText != null && headerCheckedAt != null && lawText === shortDateTime(headerCheckedAt);
  // 상세의 관련 품목 태그는 품목 상세로 간다
  const itemText = (r: LawItems | null | undefined, noneText: string) => {
    if (r?.all) return "모든 품목";
    if (!r || r.items.length === 0) return r?.note ? "확인 필요" : noneText;
    return r.items.length > 1 ? `${r.items[0].nameKo} 외 ${r.items.length - 1}` : r.items[0].nameKo;
  };
  // 품목 칸 두 줄용 전체 이름(2026-12-08, master-detail.tsx MasterRow.itemNames)
  const itemNamesOf = (r: LawItems | null | undefined) => (r && !r.all && r.items.length > 1 ? r.items.map((i) => i.nameKo) : undefined);

  const rowsView: MasterRow[] = pageRows.map((e) =>
    e.g
      ? {
          key: e.key,
          href: viewHref(view, { sel: e.key, page }),
          item: itemText(e.g.related, "-"),
          itemNames: itemNamesOf(e.g.related),
          title: e.g.name,
          sub: e.g.latest ? `${e.g.latest.role} · ${e.g.latest.revisionType}` : "아직 확인 전",
          date: `시행 ${dotDate(e.g.shownEffective)}`,
        }
      : {
          key: e.key,
          href: viewHref(view, { sel: e.key, page }),
          item: itemText(antidumping!.related, "해당 품목 없음"),
          itemNames: itemNamesOf(antidumping!.related),
          title: AD_GROUP_NAME,
          sub: `규칙 ${antidumping!.view.rules.filter((r) => r.kind === "부령").length} · 잠정 고시 ${antidumping!.view.rules.filter((r) => r.kind !== "부령").length}`,
          date: `최근 공포 ${dotDate(antidumping!.view.latestPromulgatedOn)}`,
        },
  );

  return (
    <div>
      <ListToolbar
        left={
          <p className="text-[13px] text-ink">
            {lawText && !sameAsHeader ? `마지막 확인 ${lawText} · ` : ""}감시 {rows.length}건
            {antidumping ? ` · 덤핑방지관세 ${antidumping.view.rules.length}건` : ""}
          </p>
        }
        right={
          <>
          {search}
          <ButtonGroup
            label="시행"
            buttons={[
              { text: "전체", href: viewHref(view, { soon: false }), active: !view.soon },
              { text: `곧 시행·시행 예정 ${soonCount}`, href: viewHref(view, { soon: true }), active: view.soon },
            ]}
          />
          </>
        }
      />
      <MasterDetail
        size={view.size}
        page={page}
        label="관련 법령 목록"
        highlight={searchCtx?.terms ?? []}
        above={view.q.trim() ? <SearchResult view={view} total={total} /> : null}
        head={
          <MasterHead
            item={<ItemMultiSelect head key={view.itemList.join(",")} view={view} items={items} />}
            title="법령"
            date={
              // 날짜 칸 ▼ = 정렬(2026-12-05). 기본(이름 순)이 아니면 하늘색. 바꾸면 ?sel= 과 쪽은 처음으로
              <HeaderMenu
                head
                label={LAW_SORT_TEXT.name}
                current={view.lawSort === "name" ? null : LAW_SORT_TEXT[view.lawSort]}
                align="right"
                options={(Object.keys(LAW_SORT_TEXT) as LawSort[]).map((k) => ({
                  label: LAW_SORT_TEXT[k] + (k === "name" ? "(기본)" : ""),
                  href: viewHref(view, { lawSort: k }),
                  selected: view.lawSort === k,
                }))}
              />
            }
          />
        }
        rows={rowsView}
        selectedKey={sel?.key ?? null}
        mobileOpenKey={view.sel}
        detail={
          sel == null ? null : sel.g ? (
            <LawGroupDetail g={sel.g} today={today} />
          ) : (
            <AntidumpingDetail
              ad={antidumping!.view}
              notices={notices.filter((n) => n.lawName === AD_GROUP_NAME)}
              related={antidumping!.related}
              today={today}
              view={view}
            />
          )
        }
        empty={
          view.q.trim() ? <SearchEmpty view={view} /> : view.soon ? "곧 시행되거나 시행 예정인 법령이 없습니다." : "고른 품목에 맞는 법령이 없습니다."
        }
        footer={total > 0 ? <Pager view={view} page={page} pageCount={pageCount} total={total} className="" /> : null}
      />
    </div>
  );
}

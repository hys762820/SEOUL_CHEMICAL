import Link from "next/link";
import { Suspense, cache } from "react";
import { Pager } from "./pager";
import { lawPageUrl, lawVersionUrls } from "../_adapters/law-go-kr";
import { LAW_ENDED_FIELD, SOURCE_INFO, parseLawVersionText } from "../_lib/change-words";
import { designationVersionOf, isDesignationField } from "../_lib/designation-view";
import { inForceLinkLabel } from "../_lib/law-in-force";
import { LAW_WATCH } from "../_lib/law-watch";
import { adLawKind } from "../_lib/antidumping-view";
import {
  GAZETTE_AD_FIELD,
  GAZETTE_CORRECTION_FIELD,
  gazetteLawName,
  isGazetteField,
} from "../_lib/gazette-view";
import { isMfdsField, mfdsLinkLabel } from "../_lib/mfds-view";
import { isFeedImportField } from "../_lib/feed-view";
import { isStrategicField } from "../_lib/strategic-view";
import { isSupplyField } from "../_lib/supply-view";
import { GAZETTE_SUPPLY_FIELD } from "../_lib/gazette-view";
import { billPageUrl } from "../_adapters/assembly";
import { loadChangeDetail } from "../_lib/detail-actions";
import type { LawItems } from "../_lib/change-words";
import type { ChangeRow, ChangesPage } from "../_lib/screen-data";
import type { NoticesPage } from "../_lib/notice-screen";
import { noticeState, noticeStateText } from "../_lib/notice-view";
import type { NoticeView } from "../_lib/notice-view";
import { NoticeDetailBody } from "./notice-parts";
import { ChangeDetailBody } from "./change-item";
import type { VersionItem } from "./change-item";
import { changeInfo, lawRole } from "./change-info";
import { ConditionChips } from "./condition-chips";
import type { Chip } from "./condition-chips";
import { ItemMultiSelect } from "./item-multi-select";
import { MasterDetail, MasterHead, type MasterRow } from "./master-detail";
import { LawsTab } from "./laws-tab";
import { LawGroupDetail } from "./law-group-row";
import { AntidumpingDetail } from "./antidumping-row";
import { groupLaws } from "../_lib/law-groups";
import type { LawRowView } from "../_lib/screen-data";
import type { BillView } from "../_lib/bill-view";
import type { AntidumpingView } from "../_lib/antidumping-screen";
import { AD_GROUP_NAME } from "../_lib/antidumping-view";
import { HeaderMenu } from "./header-menu";
import { ListToolbar, PeriodButtons } from "./list-toolbar";
import { SearchEmpty, SearchResult, SearchRow } from "./search-row";
import { searchTerms } from "../_lib/list-search";
import type { SearchContext } from "./search-text";
import {
  APPLIES_CODES,
  KIND_LABEL,
  SORT_LABEL,
  TYPE_LABEL,
  dotDate,
  viewHref,
} from "./view";
import type { AppliesCode, ListKind, ViewState } from "./view";

// 변경 내역 탭(2026-12-05 왼쪽 표 + 오른쪽 상세, master-detail.tsx).
// 왼쪽 표: 품목 | 규제·법령 이름 + 작은 줄("법령 · 시행령") | 날짜(시행 / 의결 / 발행 / 적용 중 하나). 한 쪽 10줄, 쪽 넘김은 표 맨 아래.
// 표 위 한 줄: 왼쪽 "변경 내역 | 입법·행정예고"(?kind=notice), 오른쪽 기간 버튼 [최근 7일][최근 30일][최근 90일(기본, 62단계)][기간 설정(전체 기간·직접 지정)](list-toolbar.tsx).
// 머리줄: 품목 ▼(거르기) · 날짜 칸 ▼ = 정렬(?sort=new|old). 정렬 기준 = 날짜 칸 날짜(screen-data.ts compareByListDate: 시행·의결·발행·적용, 없으면 맨 뒤).
//   예고는 날짜 칸이 의견 마감이라 마감 가까운 순(기본) / 마감 먼 순(notice-screen.ts compareByDeadline).
// 변경 내용·적용 여부는 화면에서 뺐다. 예전 주소(?kind=&type=&applies=)로 오면 그대로 걸리고 표 위 조건 칩 + [조건 지우기]로 보인다.
// 오른쪽 상세: 고른 줄(?sel=줄 번호, 없으면 첫 줄)의 예전 펼친 내용(change-item.tsx ChangeDetailBody). 원문 글은 여기(서버)서 고른 줄만 읽는다.
// 구분 "예고"(?kind=notice): 입법예고·행정예고 표를 따로 읽어 같은 틀(이름 + "입법예고 · 기관" | "의견 마감"), 상세는 notice-parts.tsx NoticeDetailBody.
// 상태는 주소에 담고, 거르기는 서버에서 DB 조회로 한다(screen-data.ts loadChangesPage, notice-screen.ts loadNoticesPage).
// (2026-12-07, 51단계) 관련 법령 탭을 합쳤다:
// - 구분 열에서 규제·법령·예고·법률안·지정·HS 코드를 거른다.
// - 법령 줄 상세 아래에 그 법령 묶음(법률·시행령·시행규칙)의 지금 판·시행일·예고·국회 법률안(law-group-row.tsx LawGroupDetail),
//   덤핑방지관세 규칙·무역위원회 공고 줄은 덤핑방지관세 묶음(antidumping-row.tsx AntidumpingDetail).
// - "감시 중인 법령"(?watch=1, 옛 ?tab=laws): 예전 관련 법령 목록 그대로(laws-tab.tsx, 곧 시행 거르기·정렬·묶음 상세) + "← 변경 내역" 링크.
// 구분 드롭다운은 규제·법령 오른쪽 열에 둔다. 시행일과 공포·발령일은 같은 크기로 표시한다.
//   상세 "판 비교"에 같은 법령의 판들. 메일 링크(하루 목록)로 지난 판을 열면 펼친 채. 감시 법령 묶음은 "이 법령 묶음" 접는 칸 안.
// (2026-12-08, 61단계) 검색창: 표 위 줄 바로 위(search-row.tsx). 거르기는 서버(page.tsx 가 목록 읽기에 search-text.ts 함수를 넘김).
//   표 상자 맨 위 "‘단어’ 검색 결과 N건 ×"·"기간 밖에 N건 더 있어요", 걸린 글자는 굵게(master-detail.tsx highlight).

const APPLIES_KEYS = Object.keys(APPLIES_CODES) as AppliesCode[];

/** 고른 줄의 원문 글: 한 요청 안에서 한 번만 읽는다(넓은 화면 오른쪽과 좁은 화면 줄 아래가 같이 쓴다) */
const changeDetailOnce = cache(async (id: number) => {
  try {
    return await loadChangeDetail(id);
  } catch {
    return null;
  }
});

export function ChangesTab({
  data,
  view,
  alertsOff,
  today,
  items,
  lawItems,
  checkedText,
  notices = null,
  laws = null,
  searchCtx = null,
}: {
  /** 검색창(61단계): 감시 중인 법령 보기의 묶음 거르기에 쓴다(page.tsx). 검색어가 없으면 null */
  searchCtx?: SearchContext | null;
  data: ChangesPage;
  notices?: NoticesPage | null; // 구분 "예고"일 때만(page.tsx). 그때는 data 대신 이것을 그린다
  view: ViewState;
  alertsOff: Set<number>; // 알림 꺼진 품목: 목록에는 보이고 상세에 "알림 꺼짐"
  today: string; // 서울 오늘 YYYY-MM-DD ("시행 예정" 표시용)
  items: { no: number; nameKo: string; use?: string }[]; // 지금 품목 목록(품목 거르기, "용도에 따라" 질문의 등록된 용도)
  lawItems: Map<string, LawItems>; // 법령 이름 → 관련 품목(law-items.ts)
  checkedText: string | null; // 마지막 수집 "2026-12-01 07:30"(빈 목록 문구 끝에 붙인다). 기록 없으면 null
  /** 감시 중인 법령(51단계): 법령 줄 상세의 묶음 내용·"감시 중인 법령" 보기. 읽지 못했으면 null */
  laws?: {
    rows: LawRowView[];
    lastCheckedAt: string | null;
    notices: NoticeView[];
    bills: BillView[];
    antidumping: { view: AntidumpingView; related: LawItems | null } | null;
  } | null;
}) {
  const noticeMode = view.kind === "notice" && notices != null;
  const { total, page, pageCount } = noticeMode ? notices : data;
  const outside = noticeMode ? notices.outside : data.outside;
  const terms = searchTerms(view.q);
  const itemByNo = new Map(items.map((it) => [it.no, it]));

  // 원문 링크(도착지 이름): 법령은 그 법령 원문(법률·시행령·시행규칙·고시), MSDS·위험물은 그 출처 화면. 세관장확인·화학물질 정보는 상세 링크만
  const sourceLinkFor = (
    c: ChangeRow,
  ): { label: string; url: string } | null => {
    if (c.source === "law" && isGazetteField(c.field))
      return { label: "관보 원문", url: c.key }; // 관보 공고(37단계): 열쇠에 주소
    if (c.source === "law" && isMfdsField(c.field))
      return { label: mfdsLinkLabel(c.field), url: c.key }; // 식약처 공지·공고(77단계)·수입식품정보마루(78단계): 열쇠에 주소
    if (c.source === "law" && isSupplyField(c.field))
      return { label: "고시 원문", url: lawPageUrl("admrul", c.nameKo ?? "") }; // 84단계 새 매점매석 고시·별표 비교
    // 지정 고시는 행정규칙이라 법령 주소가 아니라 고시 주소로(2026-12-12: "법률 원문"으로 잘못 붙던 것을 고침)
    if (c.source === "law" && isDesignationField(c.field)) return { label: "고시 원문", url: lawPageUrl("admrul", c.nameKo ?? "") };
    if (c.source === "law" && c.field === "국회 본회의 가결")
      return { label: "의안 원문", url: billPageUrl(c.key) }; // 국회 법률안(30단계)
    if (c.source === "law") {
      const name = c.nameKo ?? "";
      const kind =
        LAW_WATCH.find((w) => w.name === name)?.kind ?? adLawKind(name); // 덤핑방지관세 규칙·고시(28단계)
      return name
        ? { label: `${lawRole(name)} 원문`, url: lawPageUrl(kind, name) }
        : null;
    }
    const info = SOURCE_INFO[c.source];
    return info.url ? { label: `${info.short} 원문`, url: info.url } : null;
  };
  // 법령 판 줄의 제목 옆 "이번 개정 판"(그 공포 판 원문)과 아래 줄의 "지금 시행 중인 법"(2026-12-13).
  // 공포(발령) 판 번호가 없는 줄은 null → 원문 링크 하나만 제목 옆에(sourceLinkFor)
  const versionLinksFor = (c: ChangeRow): { version: { label: string; url: string }; currentLabel: string | null } | null => {
    const name = c.nameKo ?? "";
    if (c.source !== "law" || !name) return null;
    const desig = isDesignationField(c.field);
    const v = desig ? designationVersionOf(c.afterValue ?? c.beforeValue) : parseLawVersionText(c.afterValue);
    if (!v?.no || !v.promulgatedOn) return null;
    const kind = desig ? "admrul" : (LAW_WATCH.find((w) => w.name === name)?.kind ?? adLawKind(name));
    const revisionType = "revisionType" in v ? v.revisionType : null;
    return {
      version: { label: "이번 개정 판", url: lawVersionUrls(kind, name, v.no, v.promulgatedOn).page },
      currentLabel: inForceLinkLabel(desig ? "고시" : lawRole(name), revisionType, c.effectiveOn, today, c.field === LAW_ENDED_FIELD),
    };
  };
  // 법령 줄 관련 품목: 법령 이름으로(law-items.ts). 관보 공고(37단계)는 이름이 공고 제목이라 — 무역위원회·덤핑 공고는 걸린 품목, 정정 공고는 제목에 든 감시 법령의 관련 품목
  const relatedFor = (c: ChangeRow): LawItems | null => {
    if ((c.field === GAZETTE_AD_FIELD || c.field === GAZETTE_SUPPLY_FIELD || isMfdsField(c.field) || isFeedImportField(c.field) || isStrategicField(c.field) || isSupplyField(c.field)) && c.itemNo != null) {
      return {
        all: false,
        reason: "",
        items: [
          {
            no: c.itemNo,
            nameKo: itemByNo.get(c.itemNo)?.nameKo ?? "",
            reason: "",
          },
        ],
      };
    }
    if (c.field === GAZETTE_CORRECTION_FIELD)
      return lawItems.get(gazetteLawName(c.nameKo ?? "") ?? "") ?? null;
    return lawItems.get(c.nameKo ?? "") ?? null;
  };
  // 품목 칸 글자: "글리세린", "글리세린 외 2", "모든 품목", 없으면 "-"(줄 전체가 링크라 품목은 글자만)
  const itemText = (
    related: LawItems | null | undefined,
    one: number | null,
    /** 지금 품목 목록에 없는 품목(뺀 추가 품목)의 줄에 저장된 이름 */
    savedName: string | null = null,
  ): string => {
    if (related?.all) return "모든 품목";
    const nos = related
      ? related.items.map((i) => i.no)
      : one != null
        ? [one]
        : [];
    if (nos.length === 0) return "-";
    const first = itemByNo.get(nos[0])?.nameKo ?? savedName ?? String(nos[0]);
    return nos.length > 1 ? `${first} 외 ${nos.length - 1}` : first;
  };
  // 품목 칸 두 줄용 전체 이름(2026-12-08, master-detail.tsx MasterRow.itemNames). 모든 품목·하나뿐이면 undefined
  const itemNamesOf = (related: LawItems | null | undefined): string[] | undefined =>
    related && !related.all && related.items.length > 1 ? related.items.map((i) => itemByNo.get(i.no)?.nameKo ?? i.nameKo) : undefined;

  // 걸린 조건 칩: 화면에서 뺀 거르기(구분·변경 내용·적용 여부)가 예전 주소로 걸려 왔을 때만. ✕ 는 그 조건만 푼다
  const appliesShort = (c: AppliesCode) =>
    c === "none" ? "해당 없음" : APPLIES_CODES[c];
  const chips: Chip[] = [];
  if (view.type && !noticeMode)
    chips.push({
      label: "변경 내용",
      value: view.type === "revised" ? "개정(법령)" : TYPE_LABEL[view.type],
      clearHref: viewHref(view, { type: null }),
    });
  if (view.applies && APPLIES_KEYS.includes(view.applies))
    chips.push({
      label: "적용 여부",
      value: appliesShort(view.applies),
      clearHref: viewHref(view, { applies: null }),
    });
  const filtered = chips.length > 0 || view.kind != null || view.itemList.length > 0; // 기간 말고 걸린 조건(빈 목록 안내 글)

  // 정렬 이름: 변경 내역은 날짜 칸(시행·의결·발행·적용) 기준 최신 순·오래된 순, 예고는 의견 마감 기준
  const sortText = noticeMode ? { new: "마감 가까운 순", old: "마감 먼 순" } : SORT_LABEL;
  const kinds: (ListKind | null)[] = [null, "regulation", "law", "notice", "bill", "hazmat", "hs"];
  const head = (
    <MasterHead
      item={
        <ItemMultiSelect
          head
          key={view.itemList.join(",")}
          view={view}
          items={items}
        />
      }
      title={<span className="sr-only">규제·법령</span>}
      category={
        <HeaderMenu
          head
          keepTextColor
          label="구분"
          current={view.kind ? KIND_LABEL[view.kind] : null}
          options={kinds.map((k) => ({
            label: k ? KIND_LABEL[k] : "전체",
            href: viewHref(view, { kind: k, soon: false, ...(k === "notice" ? { type: null } : {}) }),
            selected: view.kind === k,
          }))}
        />
      }
      date={
        // 날짜 칸 ▼ = 정렬(2026-12-05). 기본(최신 순)이 아니면 하늘색. 바꾸면 ?sel= 과 쪽은 처음으로
        // 예고는 날짜 칸이 의견 마감이라 마감 기준(notice-screen.ts compareByDeadline): 가까운 순(기본) / 먼 순(예전 ?sort=old)
        <HeaderMenu
          head
          label={sortText.new}
          current={view.sort === "new" ? null : sortText[view.sort]}
          align="right"
          options={(["new", "old"] as const).map((v) => ({
            label: sortText[v] + (v === "new" ? "(기본)" : ""),
            href: viewHref(view, { sort: v }),
            selected: view.sort === v,
          }))}
        />
      }
    />
  );
  const footer =
    total > 0 ? (
      <Pager
        view={view}
        page={page}
        pageCount={pageCount}
        total={total}
        className=""
      />
    ) : null;
  const chipLine =
    chips.length > 0 ? (
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
        <ConditionChips chips={chips} />
        <Link
          href={viewHref(view, {
            kind: null,
            type: null,
            applies: null,
          })}
          className="mb-2 text-body font-semibold text-brand-sky hover:underline"
        >
          조건 지우기
        </Link>
      </div>
    ) : null;
  // 표 상자 맨 위: 검색 결과 줄(61단계) + 조건 칩
  const above =
    view.q.trim() || chipLine ? (
      <>
        <SearchResult view={view} total={total} outside={outside} />
        {chipLine}
      </>
    ) : null;
  const searchEmpty = view.q.trim() ? <SearchEmpty view={view} outside={outside} /> : null;

  const groupsAll = laws ? groupLaws(laws.rows, today, laws.notices, laws.bills) : [];
  // 54단계: "품목 분류 변경" 카드의 "시행 예정 N건"에서 온 보기(?kind=hazmat&soon=1) — 시행일이 오늘 이후인 지정·해제만
  const soonNote =
    view.soon && view.kind === "hazmat" ? (
      <span className="text-body font-semibold text-ink">
        시행 예정만{" "}
        <Link href={viewHref(view, { soon: false, sel: null })} className="text-brand-sky hover:underline">
          모두 보기
        </Link>
      </span>
    ) : null;

  // 표 위 한 줄: 오른쪽 검색창 + 기간 버튼(2026-12-08 검색창을 이 줄로 옮김)
  const toolbar = (
    <ListToolbar
      left={soonNote}
      right={
        <>
          <SearchRow view={view} />
          <PeriodButtons view={view} />
        </>
      }
    />
  );

  // 감시 중인 법령(51단계, 옛 관련 법령 탭): 예전 목록 그대로 + 돌아가는 링크
  if (view.lawWatch && laws) {
    return (
      <div>
        <p className="mb-2 text-body">
          <Link href={viewHref(view, { lawWatch: false, sel: null, soon: false })} className="font-semibold text-brand-sky hover:underline">
            ← 변경 내역
          </Link>
          <span className="ml-2 font-bold text-ink">감시 중인 법령</span>
        </p>
        <LawsTab
          rows={laws.rows}
          lastCheckedAt={laws.lastCheckedAt}
          headerCheckedAt={null}
          notices={laws.notices}
          bills={laws.bills}
          antidumping={laws.antidumping}
          today={today}
          view={view}
          items={items.map((it) => ({ no: it.no, nameKo: it.nameKo }))}
          searchCtx={searchCtx}
          search={<SearchRow view={view} />}
        />
      </div>
    );
  }

  if (noticeMode) {
    const attention = notices.attention;
    const list = notices.rows;
    const sel = list.find((n) => String(n.id) === view.sel) ?? list[0] ?? null;
    const rows: MasterRow[] = list.map((n: NoticeView) => ({
      key: String(n.id),
      href: viewHref(view, { sel: String(n.id) }),
      item: itemText(lawItems.get(n.lawName) ?? null, null),
      itemNames: itemNamesOf(lawItems.get(n.lawName)),
      title: n.title,
      sub: n.agency ? "행정예고" : `${n.kind}예고`,
      date: noticeListDate(n, today),
    }));
    return (
      <div>
        {toolbar}
        {attention && (attention.due > 0 || attention.unknown > 0) && (
          <div className="flex flex-wrap gap-3 py-2 text-sub text-brand-navy">
            {attention.due > 0 && <a className="underline" href={viewHref(view, { sel: String(attention.dueId) })}>오늘부터 7일 이내 마감 {attention.due}건 · 가장 가까운 예고 보기</a>}
            {attention.unknown > 0 && <a className="underline" href={viewHref(view, { sel: String(attention.unknownId) })}>마감일 원문 확인 {attention.unknown}건</a>}
          </div>
        )}
        <MasterDetail
          categoryColumn
        size={view.size}
        page={page}
          label="입법예고·행정예고 목록"
          highlight={terms}
          above={above}
          head={head}
          rows={rows}
          selectedKey={sel ? String(sel.id) : null}
          mobileOpenKey={view.sel}
          detail={
            sel ? (
              <NoticeDetailBody
                n={sel}
                related={lawItems.get(sel.lawName) ?? null}
                today={today}
                view={view}
              />
            ) : null
          }
          empty={
            searchEmpty ?? (filtered
              ? "걸린 조건에 맞는 예고가 없습니다."
              : `${periodWords(view)} 공고된 입법예고·행정예고가 없습니다. 기간을 넓혀 보세요.`)
          }
          footer={footer}
        />
      </div>
    );
  }

  const list = data.rows;
  const sel = list.find((c) => String(c.id) === view.sel) ?? list[0] ?? null;
  const rows: MasterRow[] = list.map((c) => {
    const info = changeInfo(c, today);
    const lawRelated = info.isLaw && !isDesignationField(c.field);
    return {
      key: String(c.id),
      href: viewHref(view, { sel: String(c.id) }),
      item: lawRelated ? itemText(relatedFor(c), null) : itemText(null, c.itemNo, info.isLaw ? null : c.nameKo),
      itemNames: lawRelated ? itemNamesOf(relatedFor(c)) : undefined,
      title: info.name,
      sub: `${info.kind} · ${info.role}`,
      date: info.lawDates ? <LawDates {...info.lawDates} /> : info.dateMain,
    };
  });
  // 상세 "판 비교"에 넘길 판들(법령 "개정" 줄만, 최근 판 먼저)
  const versions: VersionItem[] = (data.selVersions ?? []).map(({ row, inList }) => {
    const name = row.nameKo ?? "";
    const v = parseLawVersionText(row.afterValue);
    const urls = name && v?.no && v.promulgatedOn ? lawVersionUrls(LAW_WATCH.find((w) => w.name === name)?.kind ?? adLawKind(name), name, v.no, v.promulgatedOn) : null;
    return { row, url: urls?.page ?? null, compareUrl: urls?.compare ?? null, inList };
  });
  // 법령 줄의 묶음(51단계): 이름이 묶음 이름이거나 묶음 안 법령 이름인 것. 정정 공고는 제목에 든 감시 법령. 지정 고시 줄 말고.
  // 국회 법률안(본회의 가결) 줄도 이름 칸이 감시 법률 이름이라 그 법률 묶음을 붙인다(95단계: 제목 "이 법률의 지금 판")
  const groupOf = (c: ChangeRow) => {
    if (c.source !== "law" || isDesignationField(c.field)) return null;
    const name = c.field === GAZETTE_CORRECTION_FIELD ? gazetteLawName(c.nameKo ?? "") : c.nameKo;
    return name ? (groupsAll.find((g) => g.name === name || g.members.some((m) => m.name === name)) ?? null) : null;
  };
  const isAd = (c: ChangeRow) =>
    c.source === "law" &&
    (c.field === GAZETTE_AD_FIELD || c.field.startsWith("덤핑방지관세") || Boolean(laws?.antidumping?.view.rules.some((r) => r.name === c.nameKo)));
  const selGroup = sel ? groupOf(sel) : null;
  const groupFold =
    sel && selGroup
      ? {
          label: sel.field === "국회 본회의 가결" ? "이 법률의 최근 공포 판" : "이 법령 묶음",
          node: <LawGroupDetail g={selGroup} today={today} compact />,
        }
      : sel && laws?.antidumping && isAd(sel)
        ? {
            label: `${AD_GROUP_NAME} 묶음`,
            node: (
              <AntidumpingDetail
                ad={laws.antidumping.view}
                notices={laws.notices.filter((n) => n.lawName === AD_GROUP_NAME)}
                related={laws.antidumping.related}
                today={today}
                view={view}
              />
            ),
          }
        : null;
  const detailProps = sel
    ? {
        c: sel,
        itemName: sel.itemNo != null ? (itemByNo.get(sel.itemNo)?.nameKo ?? null) : null,
        alertsOff: sel.itemNo != null && alertsOff.has(sel.itemNo),
        today,
        related: sel.source === "law" ? relatedFor(sel) : undefined,
        view,
        sourceLink: sourceLinkFor(sel),
        versionLinks: versionLinksFor(sel),
        // 정정 공고는 제목에 든 감시 법령, 규제 줄(세관장확인)은 항목 앞의 법령 이름
        appliesLaw: sel.source !== "law" ? sel.field : sel.field === GAZETTE_CORRECTION_FIELD ? gazetteLawName(sel.nameKo ?? "") : sel.nameKo,
        versions,
        openVersion: data.selIsOld === true,
        groupFold,
      }
    : null;
  return (
    <div>
      {toolbar}
      <MasterDetail
        categoryColumn
        size={view.size}
        page={page}
        label="규제·법령 변경 내역"
        highlight={terms}
        above={above}
        head={head}
        rows={rows}
        selectedKey={sel ? String(sel.id) : null}
        mobileOpenKey={view.sel}
        detail={
          detailProps ? (
            <Suspense fallback={<ChangeDetailBody {...detailProps} detail={null} pending />}>
              <LoadedChangeDetail {...detailProps} />
            </Suspense>
          ) : null
        }
        empty={
          searchEmpty ??
          (filtered
            ? "걸린 조건에 맞는 변경 내역이 없습니다."
            : emptyText(view, checkedText))
        }
        footer={footer}
      />
    </div>
  );
}

/** 고른 줄의 원문 글을 읽어 상세를 그린다(서버). 읽는 동안은 Suspense 의 "원문을 불러오는 중…" */
async function LoadedChangeDetail(
  props: Omit<
    React.ComponentProps<typeof ChangeDetailBody>,
    "detail" | "pending"
  >,
) {
  const detail = await changeDetailOnce(props.c.id);
  return <ChangeDetailBody {...props} detail={detail} />;
}

function noticeListDate(n: NoticeView, today: string) {
  const state = noticeState(n, today);
  if (state.kind === "canceled" || !n.endsOn) return noticeStateText(state);
  return `${state.kind === "open" ? "마감" : "종료"} ${dotDate(n.endsOn)}`;
}

/** 목록은 날짜만 표시한다. 남은 일수는 상세와 일정에서 확인한다. */
function LawDates({ effectiveOn, promulgatedOn, word }: { effectiveOn: string | null; promulgatedOn: string | null; word: string }) {
  return (
    <span className="block text-sub">
      {effectiveOn && <span className="block leading-snug">시행 {dotDate(effectiveOn)}</span>}
      {!effectiveOn && <span className="block leading-snug text-muted">시행일 미확인</span>}
      {promulgatedOn && (
        <span className="block leading-snug text-muted">
          {word} {dotDate(promulgatedOn)}
        </span>
      )}
    </span>
  );
}

function periodWords(view: ViewState): string {
  return view.period === "all"
    ? "지금까지"
    : view.period === "range"
      ? `${view.from ?? "처음"} ~ ${view.to ?? "오늘"} 동안`
      : `최근 ${view.period}일 동안`;
}

function emptyText(view: ViewState, checkedText: string | null): string {
  return `${periodWords(view)} 변경된 규제·법령이 없습니다.${checkedText ? ` (마지막 수집 ${checkedText})` : " 매일 오전 7시 30분에 확인합니다."}`;
}

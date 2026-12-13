// 홈 화면·환경설정(다른 분야)에 내놓는 규제 값(2026-12-05 38단계, 품목 관리는 2026-12-11 110단계). AGENTS.md "분야 사이 연결": 값만 돌려주고 화면 조각은 돌려주지 않는다.
// 로그인·허용 목록 확인은 부르는 화면(홈)이 한다. 함수 이름이나 돌려주는 칸을 바꾸면 홈 담당(minji)에게 먼저 알린다.
//
// 숫자·D-N 은 규제 화면과 같은 계산을 그대로 불러 쓴다(새로 복사하지 않음):
//   요약 카드 = screen-data.ts loadSummary · overseas-screen.ts loadOverseasSummary(규제 화면 맨 위 카드와 같은 함수),
//   자동 확인 실패 = failure-streak.ts alertingStreaks(규제 화면 오른쪽 아래 "3일 연속 실패" 팝업과 같은 기준),
//   시행 예정 = law-groups.ts groupLaws 의 묶음 상태(관련 법령 탭 "곧 시행 · D-N"), 의견 마감 = notice-view.ts noticeState("예고 중 · D-N"),
//   반덤핑 부과 종료 = antidumping-view.ts adPeriod·adDaysLeft("부과 중 · D-N").
// 서버에서만 쓴다(secret 키로 DB 를 읽는다).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SCREEN_CARD_LINKS, noticeHref, parseView, viewHref } from "../_components/view";
import { changedTotal, screenCardCount, type ScreenCardKey } from "./summary-card-counts";
import type { ViewState } from "../_components/view";
import { seoulDate } from "./alert";
import { loadAntidumpingView } from "./antidumping-screen";
import { AD_GROUP_NAME, adDaysLeft, adPeriod } from "./antidumping-view";
import { FAILURE_NOTICE_ON } from "./failure-notice";
import { alertingStreaks, loadRecentRuns } from "./failure-streak";
import { loadItemList, loadRemovedNames } from "./item-list";
import { allAlertsOff, lawAlertsOff, noticeAlertsOff } from "./alert-scope";
import { alertsOffItemNos, loadItemSettings } from "./item-settings";
import { groupLaws, hasUpcoming } from "./law-groups";
import type { LawGroup } from "./law-groups";
import { loadLawItems } from "./law-items";
import { loadNotices } from "./notice-screen";
import { noticeState } from "./notice-view";
import type { NoticeView } from "./notice-view";
import { OVERSEAS_NEW_DAYS, loadOverseasSummary } from "./overseas-screen";
import { SUMMARY_DAYS, loadLawView, loadSummary } from "./screen-data";
import { DESIGNATION_OR, designationShort } from "./designation-view";
import { pendingVersions } from "./deadlines";
import { addItemFor, listItemsView, previewItemFor, removeCustomItem, searchCandidates, searchHs6, setItemAlerts, type RegulationItemView, type RegulationNewItemInput } from "./item-manage";
import { REAL_ITEM_DEPS } from "./item-manage-deps";
import { hsUploadGate } from "./hs-admin";
import { loadHsListStatus, type HsListStatus } from "./hs-upload";
import type { HsCandidates, ItemCandidates, NewItemPreview, SaveNewItemResult } from "./custom-items";
import type { SaveResult as RegulationSaveResult } from "./item-settings";

// ---------- 1. 요약 카드 ----------

export type RegulationSummaryCard = {
  /** 109단계: 규제 화면 맨 위 카드와 같은 4개(예전 "regulation" | "law" | "overseas") */
  key: ScreenCardKey;
  title: string; // "국내 변경" / "위험물·유해화학물질 지정" / "HS 코드 변경" / "새 해외 문서"
  count: number;
  basis: string; // "최근 7일"
  href: string; // 규제 화면 그 탭(카드를 눌렀을 때와 같은 주소)
};

export type RegulationSummary = {
  cards: RegulationSummaryCard[];
  /**
   * 109단계: 최근 7일 바뀐 건수 합계(겹치지 않게 = 국내 변경 + 새 해외 문서). 지정·HS 카드는 국내 변경 안의 일부라
   * 카드 숫자를 모두 더하면 같은 줄이 두 번 세어진다 → 합계는 이 값을 쓴다.
   */
  total: number;
  /** 자동 확인이 3일 이상 이어서 실패한 출처가 있는지(규제 화면 오른쪽 아래 알림과 같은 기준) */
  checkFailing: boolean;
  /** 실패 중인 출처 이름(화면에 보이는 이름, 겹치면 하나) */
  failingSources: string[];
};

/**
 * 홈 화면용 카드 4개(최근 7일, 서울 날짜). 109단계(2026-12-11)부터 규제 화면 맨 위 카드와 같다:
 * 국내 변경 · 위험물·유해화학물질 지정 · HS 코드 변경 · 새 해외 문서(이름·주소 view.ts SCREEN_CARD_LINKS, 숫자 summary-card-counts.ts screenCardCount).
 * 지정·HS 는 국내 변경 안의 일부라 합계는 total(국내 변경 + 새 해외 문서)을 쓴다.
 */
export async function getRegulationSummary(): Promise<RegulationSummary> {
  const db = createSupabaseAdminClient();
  const today = seoulDate(new Date());
  const [settings, lawItems, runs] = await Promise.all([loadItemSettings(db), loadLawItems(db), loadRecentRuns(db)]);
  const off = alertsOffItemNos(settings);
  const [summary, overseas] = await Promise.all([loadSummary(db, off, today, lawItems), loadOverseasSummary(db, today, off)]);
  const base = parseView({});
  const streaks = FAILURE_NOTICE_ON ? alertingStreaks(runs) : []; // 이관 전까지 꺼 둠(failure-notice.ts)
  return {
    cards: SCREEN_CARD_LINKS.map((c) => ({
      key: c.key,
      title: c.title,
      count: screenCardCount(c.key, summary, overseas.count),
      basis: `최근 ${c.key === "overseas" ? OVERSEAS_NEW_DAYS : SUMMARY_DAYS}일`,
      href: viewHref(base, c.link),
    })),
    total: changedTotal(summary, overseas.count),
    checkFailing: streaks.length > 0,
    failingSources: [...new Set(streaks.map((s) => s.label))],
  };
}

// ---------- 2. 다가오는 기한 ----------

export type RegulationDeadline = {
  kind: "의견 마감" | "시행 예정" | "일부 조항 시행" | "반덤핑 부과 종료";
  name: string; // 예고 제목·법령 이름·규칙 이름(원문 그대로)
  items: string; // 관련 품목: "가성소다" / "가성소다 외 2" / "모든 품목"
  date: string; // YYYY-MM-DD
  dDay: number; // 오늘이면 0
  href: string; // 규제 화면 관련 법령 탭(그 품목으로 거름). 111단계: 의견 마감 줄은 그 예고 줄(noticeHref)
};

/** 관련 품목 묶음(법령 묶음의 관련 품목, 덤핑방지관세 걸린 품목) */
type ItemSet = { all: boolean; items: { no: number; nameKo: string }[] };

/** 우리 품목에 걸린 묶음인지: 관련 품목이 있고(모든 품목 포함) 해당 여부가 "확인 필요"·"해당 없음"이 아닌 것 */
function counts(g: Pick<LawGroup, "applies" | "related">): boolean {
  const li = g.related;
  return g.applies !== "확인 필요" && g.applies !== "해당 없음(다른 물질)" && Boolean(li && (li.all || li.items.length > 0));
}

function itemsText(li: ItemSet): string {
  if (li.all) return "모든 품목";
  const names = li.items.map((i) => i.nameKo);
  return names.length > 1 ? `${names[0]} 외 ${names.length - 1}` : (names[0] ?? "");
}

function lawsHref(base: ViewState, li: ItemSet, soon: boolean): string {
  return viewHref(base, { tab: "laws", itemList: li.all ? [] : li.items.map((i) => i.no), soon });
}

/** 오늘(서울) 이후의 기한 전부(가까운 날짜 순). getRegulationDeadlines 가 기간으로 자른다 */
async function allDeadlines(today: string): Promise<RegulationDeadline[]> {
  const db = createSupabaseAdminClient();
  const [lawView, notices, ad, items, removed, settings, lawItems] = await Promise.all([
    loadLawView(db), loadNotices(db), loadAntidumpingView(db, today), loadItemList(db), loadRemovedNames(db), loadItemSettings(db), loadLawItems(db),
  ]);
  const off = alertsOffItemNos(settings); // 알림 끈 품목만 걸린 기한은 뺀다(2026-12-13, alert-scope.ts)
  const base = parseView({});
  const out: RegulationDeadline[] = [];
  const pushNotice = (n: NoticeView, li: ItemSet) => {
    if (noticeAlertsOff(n, off, lawItems)) return;
    const s = noticeState(n, today);
    // 111단계: 의견 마감 줄은 그 예고를 바로 연다(예전에는 관련 법령 전체 목록 ?watch=1)
    if (s.kind === "open" && n.endsOn) out.push({ kind: "의견 마감", name: n.title, items: itemsText(li), date: n.endsOn, dDay: s.dDay, href: noticeHref(base, n.id) });
  };

  const lawRows = new Map(lawView.rows.map((r) => [r.watch.name, r]));
  // 관련 법령 탭 묶음: 시행 예정(묶음 상태) + 묶음에 걸린 예고의 의견 마감
  for (const g of groupLaws(lawView.rows, today, notices)) {
    if (!counts(g) || !g.related) continue;
    const lawOff = lawAlertsOff(g.related, off);
    if (!lawOff && hasUpcoming(g) && g.status.date && g.status.dDay != null) {
      out.push({
        kind: g.status.kind === "partial" ? "일부 조항 시행" : "시행 예정",
        name: g.name,
        items: itemsText(g.related),
        date: g.status.date,
        dDay: g.status.dDay,
        href: lawsHref(base, g.related, true),
      });
    }
    // 2026-12-13: 같은 법령에 먼저 시행될 공포 판이 더 있으면 시행일마다 한 줄(규제 시행·대응 일정과 같은 계산, deadlines.ts)
    for (const m of lawOff ? [] : g.members) {
      const row = lawRows.get(m.name);
      for (const v of row ? pendingVersions(row, today) : []) {
        if (out.some((d) => d.name === m.name && d.date === v.effectiveOn)) continue;
        const dDay = Math.round((Date.parse(v.effectiveOn) - Date.parse(today)) / 86_400_000);
        out.push({ kind: "시행 예정", name: m.name, items: itemsText(g.related), date: v.effectiveOn, dDay, href: lawsHref(base, g.related, true) });
      }
    }
    for (const n of g.notices) pushNotice(n, g.related);
  }

  // 덤핑방지관세 묶음: 우리 품목에 "걸림"인 규칙의 부과 종료 + 그 묶음 예고의 의견 마감("확인 필요"만인 규칙은 뺀다)
  const nameOf = new Map([...removed, ...items.map((it) => [it.no, it.nameKo] as const)]);
  const adItems = new Map<number, string>();
  for (const r of ad?.hits ?? []) {
    const hit = r.matched.filter((m) => m.level === "걸림");
    if (!hit.length || allAlertsOff(hit.map((m) => m.no), off)) continue;
    for (const m of hit) adItems.set(m.no, nameOf.get(m.no) ?? String(m.no));
    const li = { all: false, items: hit.map((m) => ({ no: m.no, nameKo: nameOf.get(m.no) ?? String(m.no) })) };
    const p = adPeriod(r);
    const left = adDaysLeft(p, today);
    if (p.kind !== "unknown" && left != null && left >= 0) {
      out.push({ kind: "반덤핑 부과 종료", name: r.name, items: itemsText(li), date: p.end, dDay: left, href: lawsHref(base, li, false) });
    }
  }
  if (adItems.size) {
    const li = { all: false, items: [...adItems].map(([no, nameKo]) => ({ no, nameKo })) };
    for (const n of notices.filter((x) => x.lawName === AD_GROUP_NAME)) pushNotice(n, li);
  }

  // 유해화학물질 지정 고시(2026-12-07, 50단계 3): 우리 품목 지정·해제 줄 중 시행일이 오늘 이후인 것(종류는 기존 "시행 예정")
  const dz = await db
    .from("regulation_changes")
    .select("item_no, field, change_type, name_ko, effective_on")
    .eq("source", "law")
    .or(DESIGNATION_OR) // 73단계: 기준 변경 줄도 시행 예정에(값 모양은 그대로)
    .gte("effective_on", today)
    .limit(200);
  for (const r of dz.data ?? []) {
    if (r.item_no == null || !r.effective_on || off.has(Number(r.item_no))) continue;
    const li = { all: false, items: [{ no: Number(r.item_no), nameKo: nameOf.get(Number(r.item_no)) ?? String(r.item_no) }] };
    const date = String(r.effective_on).slice(0, 10);
    const dDay = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    out.push({
      kind: "시행 예정",
      name: `${designationShort(r.name_ko)} ${r.change_type === "삭제" ? "지정 해제" : r.change_type === "값 변경" ? "기준 변경" : "지정"}(${r.name_ko ?? ""})`,
      items: itemsText(li),
      date,
      dDay,
      href: viewHref(base, { tab: "changes", item: Number(r.item_no), period: "all", from: null, to: null }),
    });
  }

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind, "ko") || a.name.localeCompare(b.name, "ko"));
}

/** 오늘(서울)부터 days 일 안에 오는 기한(우리 품목에 걸린 것만, 가까운 날짜 순). 없으면 빈 목록 */
export async function getRegulationDeadlines(days = 30): Promise<RegulationDeadline[]> {
  const today = seoulDate(new Date());
  return (await allDeadlines(today)).filter((d) => d.dDay >= 0 && d.dDay <= days);
}

// ---------- 3. 품목 관리(110단계, 2026-12-11) ----------
// 환경설정(톱니, app/(app)/settings/) 규제 탭이 쓰는 함수. 공통 함수(item-manage.ts + item-manage-deps.ts)를 부른다.
// 110단계 3번부터 품목 추가·알림 켜고 끄기·빼기는 여기로만 한다(규제 탭에는 편집 칸이 없다). 빼면 다시 맞춘 화학 전반 줄도 되돌린다.
// 로그인·허용 목록 확인은 부르는 쪽(환경설정 서버 동작의 requireAllowedUser)이 한다. 바꾸는 함수는 바꾼 사람 이메일(by)을 받는다(기록표·품목표에 남음).
// 부른 뒤 화면 새로 그리기(refresh)도 부르는 쪽이 한다. 품목 추가에 "용도"는 받지 않는다("미확인"으로 저장, 판단에 쓰이지 않음).

export type { RegulationItemView, RegulationNewItemInput } from "./item-manage";
export type { HsCandidates, ItemCandidates, NewItemPreview, SaveNewItemResult } from "./custom-items";
export type { SaveResult as RegulationSaveResult } from "./item-settings";

/** 규제 품목 목록(기본 28종 + 켜진 추가 품목, 번호 순): 이름·CAS·지금 조회하는 HS 10자리·알림 켜짐·추가 품목 여부·마지막 알림 변경 */
export async function listRegulationItems(): Promise<RegulationItemView[]> {
  return listItemsView(REAL_ITEM_DEPS, createSupabaseAdminClient());
}

/** 알림 받기 켜기·끄기. 없는 품목이면 { ok: false } */
export async function setRegulationItemAlerts(itemNo: number, enabled: boolean, by: string): Promise<RegulationSaveResult> {
  return setItemAlerts(REAL_ITEM_DEPS, createSupabaseAdminClient(), itemNo, enabled, by);
}

/** 품목 추가: 물질 이름으로 CAS·HS 후보 찾기(DB 쓰기 없음) */
export async function searchRegulationItemCandidates(name: string): Promise<ItemCandidates> {
  return searchCandidates(REAL_ITEM_DEPS, name);
}

/** 품목 추가: HS 6자리 아래 10자리 찾기(DB 쓰기 없음) */
export async function searchRegulationHs6(hs6: string): Promise<HsCandidates> {
  return searchHs6(REAL_ITEM_DEPS, hs6);
}

/** 품목 추가 미리보기(DB 쓰기 없음): 막는 이유·되살리기·HS 확인·화학 정보·감시 안 하는 법령. 저장 전에 보여 준다 */
export async function previewRegulationItem(input: RegulationNewItemInput): Promise<NewItemPreview> {
  return previewItemFor(REAL_ITEM_DEPS, createSupabaseAdminClient(), input);
}

/** 품목 추가 저장(규제 탭 [저장]과 같음: 품목 + 세관장확인·A·B·C 지금 기준 + 기록 + 화학 전반 줄 다시 맞추기) */
export async function addRegulationItem(input: RegulationNewItemInput, by: string): Promise<SaveNewItemResult> {
  return addItemFor(REAL_ITEM_DEPS, createSupabaseAdminClient(), input, by);
}

/** 추가 품목 빼기. 기본 28종·없는 품목은 { ok: false } */
export async function removeRegulationItem(itemNo: number, by: string): Promise<RegulationSaveResult> {
  return removeCustomItem(REAL_ITEM_DEPS, createSupabaseAdminClient(), itemNo, by);
}

// ---------- 4. HS 목록 파일(2026-12-12, 현재 적용 규제 탭에서 환경설정으로 옮김) ----------
// 화면은 환경설정 톱니 › 규제(settings/_components/regulation-hs-panel.tsx), 동작·규칙은 여기 그대로(hs-upload-actions.ts → hs-upload.ts).
// 아래 동작은 스스로 로그인·허용 목록과 관리자(hs-admin.ts)를 확인한다. 부르는 쪽은 감싸기만 한다.

export type { HsCheck as RegulationHsCheck, HsListStatus as RegulationHsStatus } from "./hs-upload";
export {
  abortHsSaveAction as abortRegulationHsSave,
  checkHsUploadAction as checkRegulationHsUpload,
  finishHsSaveAction as finishRegulationHsSave,
  saveHsChunkAction as saveRegulationHsChunk,
  startHsSaveAction as startRegulationHsSave,
  startHsUploadAction as startRegulationHsUpload,
} from "./hs-upload-actions";

/** canUpload: 이 사람에게 [새 파일 올리기]를 보일지(관리자만). reason: 못 올릴 때 화면에 보일 말(관리자가 아니면 null) */
export type RegulationHsInfo = { status: HsListStatus[]; canUpload: boolean; reason: string | null };

/** HS부호·표준품명 지금 판과, 이 사람(email)이 새 파일을 올릴 수 있는지 */
export async function getRegulationHsInfo(email: string): Promise<RegulationHsInfo> {
  const gate = hsUploadGate(email);
  return { status: await loadHsListStatus(createSupabaseAdminClient()), canUpload: gate.allowed, reason: gate.allowed ? null : gate.reason };
}

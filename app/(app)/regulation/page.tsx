import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { activeCodes, alertsOffItemNos, hsCodeIssues, loadItemSettings } from "./_lib/item-settings";
import { loadHsList } from "./_lib/hs-codes";
import { loadStrategicState } from "./_lib/strategic-state";
import { loadGazetteGap } from "./_lib/gazette";
import { loadSupplyState } from "./_lib/supply-state";
import { hsKnownCodes, hsListInfo } from "./_lib/hs-files";
import { seoulDate } from "./_lib/alert";
import {
  loadChangesPage,
  loadItemDetails,
  loadLastFinishedAt,
  loadLastSuccessAt,
  loadLastRun,
  loadLawView,
  loadRecentItemChangeCounts,
  loadRecipients,
  loadSummary,
  periodRange,
  periodStart,
} from "./_lib/screen-data";
import { BROAD_TERMS_CS } from "./_lib/chem-broad";
import { OVERSEAS_TABLE } from "./_lib/overseas-check";
import { loadHiddenBisIds } from "./_lib/india-bis";
import type { ListItem } from "./_lib/item-list";
import { alertingStreaks, failureStreaks, loadRecentRuns } from "./_lib/failure-streak";
import type { FailureStreak, RunRecord } from "./_lib/failure-streak";
import { FailurePopup } from "./_components/failure-popup";
import type { PopupFailure } from "./_components/failure-popup";
import { ChangesTab } from "./_components/changes-tab";
import { ItemsTab } from "./_components/items-tab";
import { OverseasTab } from "./_components/overseas-tab";
import { loadOverseasLawLines, loadOverseasPage, loadOverseasSummary } from "./_lib/overseas-screen";
import { SiteSources } from "./_components/site-sources";
import { buildBanners, NoticeBanners } from "./_components/notice-banners";
import { RecipientsTab } from "./_components/recipients-tab";
import { CheckLine, SummaryCards } from "./_components/summary-cards";
import type { CardChecks } from "./_components/summary-cards";
import { Tabs } from "./_components/tabs";
import { DeadlinePanel } from "./_components/deadline-panel";
import { domesticDates, schedule } from "./_lib/deadlines";
import { extraDates } from "./_lib/deadline-data";
import { APPLIES_CODES, parseView, shortDateTime } from "./_components/view";
import { loadItemList } from "./_lib/item-list";
import { lawGroupCountForItem, lawNamesForItem, loadLawItems, loadUnwatchedLaws } from "./_lib/law-items";
import { getAlertRecipients } from "./_lib/alert";
import { missingCoreItems } from "./_lib/core-watch";
import { isRealSendOn } from "./_adapters/email";
import { noticeGaps, loadNotices, loadNoticesPage } from "./_lib/notice-screen";
import { adGazetteLines, adItemLines, loadAntidumpingView } from "./_lib/antidumping-screen";
import { loadBillCheckedOn, loadBills } from "./_lib/bill-screen";
import { AD_GROUP_NAME } from "./_lib/antidumping-view";
import { itemWordsMap, searchTerms } from "./_lib/list-search";
import { changeHaystack, matcher, noticeHaystack, overseasHaystack } from "./_components/search-text";
import type { SearchContext } from "./_components/search-text";

// 규제 화면: 안내 띠 → 요약 카드 3개(국내 변경·품목 분류 변경·새 해외 문서, 제목 줄 오른쪽에 기준·확인 시각, 2026-12-07) → 탭(변경 내역 / 현재 적용 규제 / 해외 규제 / 알림 받는 사람) → 출처·안내 두 줄.
// 탭 화면은 "왼쪽 표 + 오른쪽 상세"(2026-12-05, _components/master-detail.tsx). 고른 줄은 ?sel= 이고, 그 줄의 상세까지 여기(서버)서 그려 보낸다.
// 해외 규제 탭: ?tab=overseas&country=&item=&period=(또는 &from=&to=)&page= (기간 기본 30일, overseas-screen.ts).
// 하위 주소 대신 ?tab=, ?period=(또는 ?from=&to=), ?page= 로 나눈다(예전 ?filter=failed 는 무시). DB는 서버에서만 secret 키로 읽는다.
// 변경 내역 거르기·정렬: ?kind=, ?type=, ?applies=, ?sort=, ?item= (view.ts). 품목·법령-품목 짝은 품목 목록과 DB에서 읽는다(law-items.ts).
// 제목 줄 오른쪽에 "국내 마지막 확인 12/01 07:30"(진한 색, 국내 규제 매일 실행 기록 중 가장 최근에 끝난 시각, 성공·실패 말 없음. 기록 없으면 안 그림).
// 조회 실패는 평소에 보이지 않고, 3일 연속 실패만 오른쪽 아래 팝업(failure-popup.tsx, failure-streak.ts).
// searchParams와 로그인 확인은 요청마다 달라지므로 Suspense 안에서 읽는다(Cache Components).
// 검색창(2026-12-08, 61단계, ?q=): 단어가 모두 든 줄만(_lib/list-search.ts). 줄 글자 모으기는 _components/search-text.ts, 거르기는 목록 읽기 함수 안(서버).

/** 해외 출처 이름 앞글자(failure-streak.ts failureKeys 와 같음) */
const OVERSEAS_LABEL = "해외 규제 · ";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function RegulationPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <>
          <PageHead title="규제" />
          <Panel>
            <p className="py-10 text-center text-ink">불러오는 중</p>
          </Panel>
        </>
      }
    >
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const sp = await searchParams;
  const view = parseView(sp);
  const db = createSupabaseAdminClient();

  const today = seoulDate(new Date());
  // 지금 품목 목록(기본 28종 + 추가 품목)은 item-list.ts 하나로 읽는다.
  const [lastRun, settings, items, unwatchedLaws, runs, lawItems, lastFinishedAt, lastSuccess, recipients] = await Promise.all([
    loadLastRun(db),
    loadItemSettings(db),
    loadItemList(db),
    loadUnwatchedLaws(db),
    loadRecentRuns(db),
    loadLawItems(db), // 목록의 관련 품목과 카드의 해당 품목 태그가 같이 쓴다
    loadLastFinishedAt(db),
    loadLastSuccessAt(db), // 카드 위 한 줄(국내·해외 마지막 성공 확인)
    loadRecipients(db),
  ]);
  const checkedText = lastFinishedAt ? shortDateTime(lastFinishedAt) : null;
  // ?item=: 지금 품목 목록에 없는 번호는 무시한다(item = 남은 것 중 첫 번호, 품목 탭은 이것 하나를 고른 것으로 본다).
  const known = new Set(items.map((it) => it.no));
  view.itemList = view.itemList.filter((no) => known.has(no));
  view.item = view.itemList[0] ?? null;
  const streaks = alertingStreaks(withDemoFailures(runs, sp.demo === "failures", today));
  const alertsOff = alertsOffItemNos(settings);
  // 76단계: HS 목록은 DB 지금 판(우리 품목 6자리 아래 + 그 밖 번호는 있는지만 묻기). 지금 판이 없으면 저장소 JSON
  const [hsList, hsKnown, hsInfo] = await Promise.all([
    loadHsList(db, items),
    hsKnownCodes(items.flatMap((it) => activeCodes(it, settings.get(it.no)))),
    hsListInfo(),
  ]);
  const hsIssues = hsCodeIssues(settings, items, hsList, hsKnown);
  // 검색창(61단계): 검색어가 있을 때만 거르는 함수를 만든다(없으면 undefined = 예전과 같음)
  const terms = searchTerms(view.q);
  const searchCtx: SearchContext | null = terms.length ? { terms, today, itemWords: itemWordsMap(items), lawItems } : null;
  const listView = view.tab === "changes" && !view.lawWatch;
  const noticeList = listView && view.kind === "notice"; // 변경 내역 구분 "예고": 예고 표를 따로 읽는다(2026-12-04)
  const listQuery = {
    kind: view.kind,
    type: view.type,
    applies: view.applies ? APPLIES_CODES[view.applies] : null,
    sort: view.sort,
    items: view.itemList,
    itemLawNames: [...new Set(view.itemList.flatMap((no) => lawNamesForItem(lawItems, no)))],
    // 54단계: 카드 "시행 예정 N건"(?kind=hazmat&soon=1) = 시행일이 오늘 이후인 지정·해제만(카드 숫자와 같은 기준)
    upcomingFrom: view.soon && view.kind === "hazmat" ? today : null,
  };
  // 덤핑방지관세(2026-12-04, 28단계): 관련 법령 탭 묶음과 품목 상세 한 줄에만 읽는다
  // (51단계) 관련 법령 탭을 변경 내역 탭 안으로 옮겨, 변경 내역 탭에서도 읽는다(법령 줄 상세의 묶음·감시 중인 법령 보기)
  const antidumping = view.tab === "changes" || view.tab === "items" ? await loadAntidumpingView(db, today) : null;
  const lawData =
    view.tab === "changes"
      ? await (async () => {
          const [lawView, lawNotices, lawBills, extra] = await Promise.all([
            loadLawView(db), loadNotices(db), loadBills(db), extraDates(db, today),
          ]);
          return {
            deadlines: schedule([...domesticDates(lawView.rows, lawNotices, lawItems, antidumping?.rules), ...extra.rows], today),
            missing: extra.missing,
            rows: lawView.rows,
            lastCheckedAt: lawView.lastCheckedAt,
            notices: lawNotices,
            bills: lawBills,
            antidumping: antidumping ? { view: antidumping, related: lawItems.get(AD_GROUP_NAME) ?? null } : null,
          };
        })()
      : null;
  const [summary, overseasSummary, changesPage, noticesPage] = await Promise.all([
    loadSummary(db, alertsOff, today, lawItems),
    loadOverseasSummary(db, today),
    listView && !noticeList
      ? loadChangesPage(db, {
          query: listQuery,
          range: periodRange(view, today),
          page: view.page,
          pageSize: view.size,
          match: searchCtx ? matcher(searchCtx, changeHaystack) : undefined,
          sel: view.sel, // 75단계: 고른 줄이 있는 쪽을 연다
          newerOfSel: view.period === "range" && view.from != null && view.from === view.to, // 메일 [자세히 보기] 주소(하루)
        })
      : null,
    noticeList
      ? loadNoticesPage(db, {
          query: listQuery,
          range: periodRange(view, today),
          page: view.page,
          pageSize: view.size,
          match: searchCtx ? matcher(searchCtx, noticeHaystack) : undefined,
          sel: view.sel,
        })
      : null,
  ]);
  const banners = buildBanners({
    hsIssueCount: hsIssues.length,
    // 76-2b: 새 판을 올려 지금 판의 원본 수정일이 포털 수정일과 같아지면(또는 더 새로우면) 다음 매일 확인을 기다리지 않고 띠를 내린다
    newHsFileModified: stillNewer(lastRun?.newHsFileModified, hsInfo.hs.sourceModified),
    newStdFileModified: stillNewer(lastRun?.newStdFileModified, hsInfo.std.sourceModified),
    // 83단계: 60일을 넘게 관보를 받지 못한 기간이 최근 2주 안 기록에 있으면 안내
    gazetteMissedFrom: await loadGazetteGap(db),
    now: new Date(),
    // "코드(번호. 품명)"에서 번호를 읽어 추가 품목인지 본다(안내 문구가 다르다).
    hsApiMissing: (lastRun?.hsApiMissing ?? []).map((text) => {
      const no = Number(text.match(/\((\d+)\./)?.[1]);
      return { text, custom: items.find((it) => it.no === no)?.custom === true };
    }),
    unwatchedLaws,
  });

  const missingCore = missingCoreItems(items);
  const gaps = noticeGaps(runs, lastSuccess.domestic);
  const failedNow = [...new Set(failureStreaks(withDemoFailures(runs, sp.demo === "failures", today)).map((f) => f.label))];
  const checks: CardChecks = {
    domestic: lastSuccess.domestic,
    overseas: lastSuccess.overseas,
    domesticCut: lastSuccess.domesticCut,
    noticesMissing: gaps.some((g) => g.source === "regulation-lawmaking"),
    failed: {
      domestic: failedNow.filter((l) => !l.startsWith(OVERSEAS_LABEL)),
      overseas: failedNow.filter((l) => l.startsWith(OVERSEAS_LABEL)).map((l) => l.slice(OVERSEAS_LABEL.length)),
    },
    today,
  };

  return (
    <>
      {/* 제목 줄(공용 PageHead와 같은 모양) + 오른쪽 작은 글씨 마지막 확인 */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-title leading-tight font-extrabold tracking-[-0.035em] text-ink">규제</h1>
        <CheckLine checks={checks} />
      </div>
      {items.some(it => it.cas === "7758-11-4" && !it.hsk10.length) && (
        <p className="mb-1 text-sub text-ink">DKP는 CAS·물질명으로 감시합니다. HSK 10자리 미확정으로 세관장확인은 제외됩니다.</p>
      )}
      {missingCore.length > 0 && (
        <p className="mb-1 text-sub text-ink">핵심 6종 중 감시 목록에 없는 품목 · {missingCore.join(", ")}</p>
      )}
      {!recipients.some((r) => r.enabled) && !getAlertRecipients().length ? (
        <p role="status" className="mb-2 text-body font-semibold text-brand-navy">규제 메일을 받을 사람이 없습니다. ‘알림 받는 사람’에서 수신자를 추가하거나 받기를 켜세요.</p>
      ) : !isRealSendOn() && (
        <p className="mb-1 text-sub text-ink">규제 메일은 모의 발송 상태입니다. 수신자에게 전달되지 않습니다.</p>
      )}
      {gaps.map((g) => (
        <p key={g.source} className="mb-1 text-sub text-ink">
          {g.label} · {g.reason}{g.last ? ` · 마지막 성공 실행 ${shortDateTime(g.last)}` : " · 최근 성공 기록 없음"}
        </p>
      ))}
      <NoticeBanners banners={banners} />
      {/* 예고 단계만 못 받았으면 국내 변경 카드 안에 한 줄 */}
      <SummaryCards
        summary={summary}
        overseas={overseasSummary}
        view={view}
        checks={checks}
      />
      <Tabs view={view} />
      {lawData && (
        <DeadlinePanel rows={lawData.deadlines} missing={lawData.missing} today={today}
          items={items.map(({ no, nameKo }) => ({ no, nameKo }))} />
      )}
      {view.tab === "changes" && (
        <ChangesTab
          data={changesPage ?? { rows: [], total: 0, page: 1, pageCount: 1, pageSize: view.size }}
          view={view}
          alertsOff={alertsOff}
          today={today}
          items={items.map((it) => ({ no: it.no, nameKo: it.nameKo, use: it.use }))}
          lawItems={lawItems}
          checkedText={checkedText}
          notices={noticesPage}
          laws={lawData}
          searchCtx={searchCtx}
        />
      )}
      {view.tab === "items" && (
        <ItemsTab
          failures={failureStreaks(withDemoFailures(runs, sp.demo === "failures", today))}
          details={await loadItemDetails(
            db,
            view.q,
            settings,
            view.hsIssues ? new Set(hsIssues.map((i) => i.itemNo)) : undefined,
            items,
          )}
          view={view}
          recentCounts={await loadRecentItemChangeCounts(
            db,
            today,
            lawItems,
            items.map((it) => it.no),
          )}
          lawCounts={new Map(items.map((it) => [it.no, lawGroupCountForItem(lawItems, it.no)]))}
          adLines={adItemLines(antidumping)}
          adGazette={adGazetteLines(antidumping)}
          lawLines={await loadOverseasLawLines(db, items)}
          overseasCounts={await loadOverseasItemCounts(db, today)}
          strategic={await loadStrategicState(db)}
          supply={await loadSupplyState(db)}
        />
      )}
      {/* 관련 법령 탭은 변경 내역 탭의 "감시 중인 법령" 보기로 옮겼다(51단계, changes-tab.tsx) */}
      {view.tab === "overseas" && (
        <OverseasTab
          data={await loadOverseasPage(db, {
            countries: view.countries,
            docKind: view.docKind,
            sort: view.overseasSort,
            items: view.itemList,
            period: view.period,
            from: view.from,
            to: view.to,
            page: view.page,
            pageSize: view.size,
            today,
            match: searchCtx ? matcher(searchCtx, overseasHaystack) : undefined,
            sel: view.sel,
            newOnly: view.newOnly, // 111단계: 카드에서 오면 카드와 같은 줄만
          })}
          view={view}
          items={items.map((it) => ({ no: it.no, nameKo: it.nameKo }))}
          today={today}
          auAccessedOn={overseasSummary.auAccessedOn ?? today}
        />
      )}
      {view.tab === "recipients" && <RecipientsTab recipients={recipients} view={view} />}
      <FailurePopup failures={popupFailures(streaks, items)} today={today} />
      {/* 맨 아래 출처(모든 탭 같은 한 줄 + 참고용 안내 + 펼치면 국내·해외 출처·라이선스, site-sources.tsx) */}
      <SiteSources auAccessedOn={overseasSummary.auAccessedOn ?? today} billCheckedOn={await loadBillCheckedOn(db)} />
    </>
  );
}

/**
 * 팝업에 보일 연속 실패: 출처 이름, 품목(있으면), 연속 날 수, 처음 실패한 날. 품목 열쇠(HS 10자리, CAS)를 지금 품목 목록에서 찾아
 * "번호. 품명"으로 바꾼다(법령은 법령 이름, 못 찾으면 열쇠 그대로). 오류 원문·주소·키는 넘기지 않는다.
 */
function popupFailures(streaks: FailureStreak[], items: ListItem[]): PopupFailure[] {
  return streaks.map((st) => {
    const hit = st.key ? items.find((it) => it.cas === st.key || it.hsk10.some((h) => h.code === st.key)) : undefined;
    return { label: st.label, item: hit ? `${hit.no}. ${hit.nameKo}` : st.key, days: st.days, firstDay: st.firstDay };
  });
}

/**
 * 화면 시험용: 개발 서버(next dev)에서 주소에 ?demo=failures 를 붙이면 오늘까지 3일 동안 실패 2곳(세관장확인 1번 품목, MSDS 3번 품목)이
 * 이어진 것처럼 실행 기록을 메모리 안에서만 더한다(DB 쓰기 없음). 운영(production)에서는 무시한다.
 */
function withDemoFailures(runs: RunRecord[], on: boolean, today: string): RunRecord[] {
  if (process.env.NODE_ENV !== "development" || !on) return runs;
  const demo: RunRecord[] = [];
  for (let back = 0; back < 3; back++) {
    const d = new Date(`${today}T23:59:00+09:00`);
    d.setUTCDate(d.getUTCDate() - back);
    const startedAt = d.toISOString(); // 그날 마지막 기록이 되게 23:59
    demo.push({ source: "regulation-customs", startedAt, success: false, error: "2827200000: 시험" });
    demo.push({ source: "regulation-chem", startedAt, success: false, error: "B 7647-14-5: 시험" });
  }
  return [...runs, ...demo];
}

/**
 * 품목 상세 "해외 규제 탭에 이 품목 문서 N건 (최근 90일)"(2026-12-08, 71단계). 읽기만.
 * 해외 규제 목록 [최근 90일]과 같은 조건: 켜진 줄, 처음 본 날(first_seen_at) 최근 90일, 화학 전반(숨김) 줄 빼고, 관련 품목에 그 품목.
 */
async function loadOverseasItemCounts(db: ReturnType<typeof createSupabaseAdminClient>, today: string): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const { data, error } = await db
    .from(OVERSEAS_TABLE)
    .select("id, item_nos")
    .eq("is_active", true)
    .gte("first_seen_at", periodStart(90, today))
    .not("matched_terms", "cs", BROAD_TERMS_CS)
    .limit(10_000);
  if (error) return out; // 못 읽으면 칸을 그리지 않는다
  const hiddenBis = await loadHiddenBisIds(db).catch(() => new Set<number>()); // 86단계: 화학부 줄과 같은 명령인 인도 표준국 줄은 목록처럼 뺀다
  for (const r of data ?? []) {
    if (hiddenBis.has(Number(r.id))) continue;
    for (const no of (r.item_nos as number[] | null) ?? []) out.set(no, (out.get(no) ?? 0) + 1);
  }
  return out;
}

/** 매일 확인이 찾은 "새 파일" 수정일이 지금 판보다 여전히 새로우면 그 날짜, 지금 판이 같거나 더 새로우면 null(76-2b). 지금 판 수정일을 모르면 그대로 */
function stillNewer(found: string | null | undefined, current: string | null): string | null {
  if (!found) return null;
  return current && current >= found ? null : found;
}

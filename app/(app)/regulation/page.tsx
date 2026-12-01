import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { alertsOffItemNos, hsCodeIssues, loadItemSettings } from "./_lib/item-settings";
import { seoulDate } from "./_lib/alert";
import {
  PAGE_SIZE,
  loadChangesPage,
  loadItemDetails,
  loadLastRun,
  loadLawView,
  loadRecipients,
  loadSummary,
  periodRange,
} from "./_lib/screen-data";
import type { LastRun } from "./_lib/screen-data";
import type { ListItem } from "./_lib/item-list";
import { CheckStatus } from "./_components/check-status";
import type { StatusFailure } from "./_components/check-status";
import { ChangesTab } from "./_components/changes-tab";
import { ItemsTab } from "./_components/items-tab";
import { LawsTab } from "./_components/laws-tab";
import { buildBanners, NoticeBanners } from "./_components/notice-banners";
import { RecipientsTab } from "./_components/recipients-tab";
import { SummaryCards } from "./_components/summary-cards";
import { Tabs } from "./_components/tabs";
import { APPLIES_CODES, parseView, seoulDateTime } from "./_components/view";
import { loadItemList } from "./_lib/item-list";
import { ITEM_USES } from "./_lib/custom-items";
import { lawNamesForItem, loadLawItems, loadUnwatchedLaws } from "./_lib/law-items";

// 규제 화면: 안내 띠 → 확인 상태 한 줄 → 요약 카드 2개 → 탭(바뀐 내역 / 품목별 현재 규제 / 관련 법령 / 알림 받는 사람) → 출처·안내 두 줄.
// 하위 주소 대신 ?tab=, ?period=(또는 ?from=&to=), ?page= 로 나눈다(예전 ?filter=failed 는 확인 상태 상자를 펼친다). DB는 서버에서만 secret 키로 읽는다.
// 바뀐 내역 거르기·정렬: ?kind=, ?type=, ?applies=, ?sort=, ?item= (view.ts). 품목·법령-품목 짝은 품목 목록과 DB에서 읽는다(law-items.ts).
// searchParams와 로그인 확인은 요청마다 달라지므로 Suspense 안에서 읽는다(Cache Components).

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function RegulationPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <>
          <PageHead title="규제" />
          <Panel>
            <p className="py-10 text-center text-muted">불러오는 중</p>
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
  const [realLastRun, settings, items, unwatchedLaws] = await Promise.all([
    loadLastRun(db),
    loadItemSettings(db),
    loadItemList(db),
    loadUnwatchedLaws(db),
  ]);
  const lastRun = withDemoFailures(realLastRun, sp.demo === "failures");
  const alertsOff = alertsOffItemNos(settings);
  const hsIssues = hsCodeIssues(settings, items);
  const listView = view.tab === "changes";
  const lawItems = listView ? await loadLawItems(db) : new Map();
  const [summary, changesPage] = await Promise.all([
    loadSummary(db, alertsOff, today),
    listView
      ? loadChangesPage(db, {
          query: {
            kind: view.kind,
            type: view.type,
            applies: view.applies ? APPLIES_CODES[view.applies] : null,
            sort: view.sort,
            item: view.item,
            itemLawNames: view.item != null ? lawNamesForItem(lawItems, view.item) : [],
          },
          range: periodRange(view, today),
          page: view.page,
        })
      : null,
  ]);
  const banners = buildBanners({
    hsIssueCount: hsIssues.length,
    newHsFileModified: lastRun?.newHsFileModified ?? null,
    now: new Date(),
    // "코드(번호. 품명)"에서 번호를 읽어 추가 품목인지 본다(안내 문구가 다르다).
    hsApiMissing: (lastRun?.hsApiMissing ?? []).map((text) => {
      const no = Number(text.match(/\((\d+)\./)?.[1]);
      return { text, custom: items.find((it) => it.no === no)?.custom === true };
    }),
    unwatchedLaws,
  });

  return (
    <>
      <PageHead title="규제" />
      <NoticeBanners banners={banners} />
      <CheckStatus
        checkedAt={lastRun ? seoulDateTime(lastRun.startedAt) : null}
        failures={statusFailures(lastRun, items)}
        defaultOpen={view.filter === "failed"}
      />
      <SummaryCards summary={summary} view={view} />
      <Tabs view={view} />
      {view.tab === "changes" && (
        <ChangesTab
          data={changesPage ?? { rows: [], total: 0, page: 1, pageCount: 1, pageSize: PAGE_SIZE }}
          view={view}
          alertsOff={alertsOff}
          today={today}
          items={items.map((it) => ({ no: it.no, nameKo: it.nameKo }))}
          lawItems={lawItems}
        />
      )}
      {view.tab === "items" && (
        <ItemsTab
          details={await loadItemDetails(
            db,
            view.q,
            settings,
            view.hsIssues ? new Set(hsIssues.map((i) => i.itemNo)) : undefined,
            items,
          )}
          view={view}
          uses={ITEM_USES}
        />
      )}
      {view.tab === "laws" && <LawsTab {...await loadLawView(db)} today={today} />}
      {view.tab === "recipients" && <RecipientsTab recipients={await loadRecipients(db)} />}
      <footer className="mt-6 space-y-0.5 text-[11.5px] text-faint">
        <p>출처: 관세청(세관장확인대상물품, HS부호), 한국환경공단, 한국산업안전보건공단, 소방청, 법제처 국가법령정보센터</p>
        <p>이 화면의 정보는 참고용이며 법적 효력이 없습니다. 최종 확인은 관보와 담당 기관에서 하세요.</p>
      </footer>
    </>
  );
}

/**
 * 확인 상태 [자세히]에 보일 실패 목록: 출처 이름과 품목(있으면). 실행 기록의 오류 줄 앞 열쇠(HS 10자리, CAS)를 지금 품목 목록에서 찾아
 * "번호. 품명"으로 바꾼다. 못 찾으면 품목 없이 출처 이름만. 오류 원문·주소·키는 넘기지 않는다.
 */
function statusFailures(lastRun: LastRun | null, items: ListItem[]): StatusFailure[] {
  if (!lastRun) return [];
  const label: Record<string, string> = { A: "화학물질정보(한국환경공단)", B: "MSDS(안전보건공단)", C: "위험물(소방청)" };
  return lastRun.failures.map((f) => {
    const names = new Set<string>();
    for (const key of f.keys) {
      const hit = items.find((it) => it.cas === key || it.hsk10.some((h) => h.code === key));
      if (hit) names.add(`${hit.no}. ${hit.nameKo}`);
    }
    return { source: label[f.source] ?? f.source, items: [...names] };
  });
}

/**
 * 화면 시험용: 개발 서버(next dev)에서 주소에 ?demo=failures 를 붙이면 가장 최근 실행에 실패 2곳(세관장확인 1번 품목, MSDS 3번 품목)을
 * 메모리 안에서만 더한다(DB 쓰기 없음). 운영(production)에서는 무시한다.
 */
function withDemoFailures(lastRun: LastRun | null, on: boolean): LastRun | null {
  if (process.env.NODE_ENV !== "development" || !on || !lastRun) return lastRun;
  const demo = [
    { source: "세관장확인", keys: ["2827200000"] },
    { source: "B", keys: ["7647-14-5"] },
  ];
  return { ...lastRun, success: false, failedSources: demo.map((d) => d.source), failures: demo };
}

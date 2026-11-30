import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { alertsOffItemNos, hsCodeIssues, loadItemSettings } from "./_lib/item-settings";
import { loadChanges, loadItemDetails, loadLastRun, loadRecipients, summarize } from "./_lib/screen-data";
import { ChangesTab } from "./_components/changes-tab";
import { ItemsTab } from "./_components/items-tab";
import { buildBanners, NoticeBanners } from "./_components/notice-banners";
import { RecipientsTab } from "./_components/recipients-tab";
import { SummaryCards } from "./_components/summary-cards";
import { Tabs } from "./_components/tabs";
import { parseView, seoulDateTime } from "./_components/view";

// 규제 화면: 안내 띠 → 요약 카드 → 탭(바뀐 내역 / 품목별 현재 규제 / 알림 받는 사람).
// 하위 주소 대신 ?tab=, ?filter= 로 나눈다. DB는 서버에서만 secret 키로 읽는다.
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
  const view = parseView(await searchParams);
  const db = createSupabaseAdminClient();

  const [changes, lastRun, settings] = await Promise.all([loadChanges(db), loadLastRun(db), loadItemSettings(db)]);
  const alertsOff = alertsOffItemNos(settings);
  const hsIssues = hsCodeIssues(settings);
  const summary = summarize(changes, lastRun, alertsOff);
  const banners = buildBanners({
    hsIssueCount: hsIssues.length,
    newHsFileModified: lastRun?.newHsFileModified ?? null,
    now: new Date(),
  });
  const note = lastRun
    ? `마지막 확인: ${seoulDateTime(lastRun.startedAt)} (${lastRun.success ? "성공" : "실패"})`
    : "마지막 확인: 기록 없음";

  return (
    <>
      <PageHead title="규제" note={note} />
      <NoticeBanners banners={banners} />
      <SummaryCards summary={summary} view={view} />
      <Tabs view={view} />
      {view.tab === "changes" && <ChangesTab changes={changes} lastRun={lastRun} view={view} alertsOff={alertsOff} />}
      {view.tab === "items" && (
        <ItemsTab
          details={await loadItemDetails(
            db,
            view.q,
            settings,
            view.hsIssues ? new Set(hsIssues.map((i) => i.itemNo)) : undefined,
          )}
          view={view}
        />
      )}
      {view.tab === "recipients" && <RecipientsTab recipients={await loadRecipients(db)} />}
    </>
  );
}

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ActionButton } from "../_components/action-button";
import { ItemForm } from "../_components/item-form";
import { formatDateTime } from "@/lib/shared/date-format";
import { addItemAction, toggleItemAction } from "../_lib/item-actions";
import { CATALOG_SEARCH_LIMIT, listAllItems, searchCatalogCandidates } from "../_lib/items";
import { getBackfillState, type BackfillState } from "../_lib/backfill";
import { AnalysisRebuild } from "../_components/analysis-rebuild";
import { REBUILD_STEPS } from "../_lib/analysis";
import { currentSource } from "../_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidItemsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireAllowedUser();
  const raw = (await searchParams).q;
  const keyword = ((Array.isArray(raw) ? raw[0] : raw) ?? "").trim();

  const [items, search, backfill] = await Promise.all([listAllItems(), searchCatalogCandidates(keyword, user.email), currentSource() === "g2b" ? getBackfillState(new Date()) : Promise.resolve(null)]);
  const { candidates } = search;
  const registered = new Set(items.filter((item) => item.is_active).map((item) => item.detail_item_no));
  const turnedOff = new Set(items.filter((item) => !item.is_active).map((item) => item.detail_item_no));

  return (
    <>
      <PageHead title="품목 관리" note="여기 등록한 품목의 공고를 수집합니다" />

      <Panel>
        <h2 className="mb-2 text-body font-bold text-ink">등록된 품목</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-body">
            <thead>
              <tr className="border-b border-line text-left text-sub text-faint">
                <th className="px-2 py-2 font-semibold">품목</th>
                <th className="px-2 py-2 font-semibold">세부품명번호</th>
                <th className="px-2 py-2 font-semibold">상태</th>
                <th className="px-2 py-2 font-semibold">마지막 변경</th>
                <th className="px-2 py-2 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className={`border-b border-line-soft ${item.is_active ? "text-ink" : "text-faint"}`}>
                  <td className="px-2 py-2 font-semibold">{item.name}</td>
                  <td className="px-2 py-2">{item.detail_item_no ?? "-"}</td>
                  <td className="px-2 py-2">{item.is_active ? "수집 중" : "사용 안 함"}</td>
                  <td className="px-2 py-2 text-sub text-muted">{item.updated_at ? `${formatDateTime(item.updated_at)} · ${item.updated_by ?? "-"}` : "-"}</td>
                  <td className="px-2 py-2 text-right">
                    <ActionButton
                      action={toggleItemAction}
                      fields={{ id: item.id, active: item.is_active ? "0" : "1" }}
                      label={item.is_active ? "사용 안 함" : "다시 켜기"}
                      pendingLabel="저장 중…"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sub text-muted">품목은 지우지 않고 &lsquo;사용 안 함&rsquo;으로만 끕니다. 꺼도 이미 받은 공고와 단가 기록은 남습니다.</p>
        {backfill && <BackfillStatus state={backfill} />}
      </Panel>

      <Panel>
        <h2 className="mb-2 text-body font-bold text-ink">품목 추가</h2>
        <p className="mb-3 text-sub text-muted">세부품명번호(숫자 10자리)로 등록합니다. 번호를 모르면 이름으로 찾아 고르세요. 조달청 물품 목록에서 찾고, 이름은 조달청이 정한 세부품명으로 들어갑니다.</p>

        <form action="/bid/items" className="mb-3 flex flex-wrap items-center gap-2">
          <input type="search" name="q" defaultValue={keyword} minLength={2} placeholder="품목 이름으로 찾기 (두 글자 이상)" aria-label="품목 이름으로 찾기" className="h-8 w-64 rounded-md border border-line bg-white px-2 text-body text-ink" />
          <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-body font-bold text-brand-navy hover:bg-brand-sky-pale">
            찾기
          </button>
        </form>

        {keyword.length >= 2 && search.problem && (
          <p role="status" className="mb-2 text-body font-semibold text-red-700">
            조달청 물품 목록에 묻지 못해, 지금까지 받은 공고에 나온 품목에서 찾았습니다. ({search.problem})
          </p>
        )}
        {keyword.length >= 2 &&
          (candidates.length === 0 ? (
            <p className="mb-3 text-body text-muted">
              {search.from === "catalog" ? "조달청 물품 목록에" : "받은 공고 중에"} &lsquo;{keyword}&rsquo;이 들어간 품목이 없습니다.{" "}
              <a href="https://www.g2b.go.kr" target="_blank" rel="noreferrer" className="font-semibold text-brand-navy hover:underline">
                나라장터 ↗
              </a>
              다른 말로 찾거나, 번호를 알면 아래 칸에 직접 넣어 주세요.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-line-soft border-y border-line-soft text-body">
                {candidates.map((candidate) => (
                  <li key={candidate.no} className="flex items-center justify-between gap-3 px-2 py-2">
                    <div className="min-w-0">
                      <div className="text-ink">
                        <b>{candidate.name}</b> <span className="text-muted">{candidate.no}</span>{" "}
                        <span className="text-sub text-faint">
                          · 받은 공고 {candidate.noticeCount}건{!candidate.inUse && " · 조달청이 쓰지 않는 번호"}
                        </span>
                      </div>
                      {candidate.description && <div className="mt-0.5 line-clamp-2 text-sub text-muted">{candidate.description}</div>}
                    </div>
                    <div className="shrink-0">
                      {registered.has(candidate.no) ? (
                        <span className="text-sub text-faint">등록됨</span>
                      ) : (
                        <ActionButton action={addItemAction} fields={{ name: candidate.name, no: candidate.no }} label={turnedOff.has(candidate.no) ? "다시 켜기" : "추가"} pendingLabel="추가 중…" primary />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mb-3 mt-1.5 text-sub text-muted">
                {search.total > candidates.length
                  ? `${search.total}건 중 ${CATALOG_SEARCH_LIMIT}건만 보여 줍니다. 더 길게 적으면 줄어듭니다. `
                  : `${candidates.length}건. `}
                이름이 같아도 다른 품목이 있으니 설명을 보고 고르세요.
              </p>
            </>
          ))}

        <div className="text-sub text-muted">번호를 알면 직접 넣기 (조달청에서 번호를 확인하고 이름을 채웁니다)</div>
        <div className="mt-1.5">
          <ItemForm />
        </div>
      </Panel>
    </>
  );
}

/**
 * 과거 자료(5년) 받기의 진행 상황 한 줄과 '전체 다시 집계' 단추. 받는 일은 예약 실행(매시 30분)이 하고, 화면에는 상황만 보인다.
 * 업체 분석의 자동 집계는 공고의 품목이 바뀐 것을 알아채지 못해, 품목을 바꾸는 이 화면에 전체 다시 집계를 둔다(2026-12-11, 업체 분석에서 옮김).
 * 새 품목을 추가하면 그 품목의 5년 치가 더해져 100%보다 낮아졌다가 다시 찬다(2026-12-11, 단가 추세 화면에서 옮김).
 */
function BackfillStatus({ state }: { state: BackfillState }) {
  const percent = (done: number, total: number) => (total ? Math.floor((done / total) * 100) : 100);
  const main = percent(state.mainDone, state.mainTotal);
  const contract = percent(state.contractDone, state.contractTotal);
  const finished = main === 100 && contract === 100;
  return (
    <div className="mt-3 rounded-card bg-canvas px-3 py-2 text-sub text-muted">
      <p>
        <b className="font-semibold text-ink">과거 자료(5년)</b> · 공고·낙찰 <b className="font-semibold text-ink">{main}%</b> · 계약 <b className="font-semibold text-ink">{contract}%</b>
        {state.reachedWeek && ` · ${state.reachedWeek} 주까지 받음`}
      </p>
      <p className="mt-0.5">
        {finished
          ? "모두 받았습니다. 품목을 새로 추가하면 매시 30분에 그 품목의 5년 치를 자동으로 받습니다."
          : "매시 30분에 자동으로 이어 받고 있습니다(한 번에 400회). 다 받으면 아래 '전체 다시 집계'를 한 번 눌러 주세요."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <AnalysisRebuild steps={REBUILD_STEPS} />
        <span className="text-faint">품목을 추가하거나 끄고 켠 뒤 업체 분석의 횟수를 바로잡습니다. 5분쯤 걸리고, 끝날 때까지 이 창을 열어 두어야 합니다.</span>
      </div>
    </div>
  );
}

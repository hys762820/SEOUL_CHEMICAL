import { AnalysisRebuild } from "./analysis-rebuild";
import { REBUILD_STEPS } from "../_lib/analysis";
import type { BackfillState } from "../_lib/backfill";

/**
 * 업체 분석 화면 아래의 '집계와 과거 자료' 칸(2026-12-12, 품목 관리 화면에서 옮김).
 * 과거 자료(5년) 받기의 진행 상황 한 줄과 '전체 다시 집계' 단추. 받는 일은 예약 실행(매시 30분)이 하고, 화면에는 상황만 보인다.
 * 매시 자동 집계가 개찰의 품목이 바뀐 것도 알아채므로(2026-12-12, 마이그레이션 bid_analysis_item_change) 평소에는 누를 필요가 없다.
 * '전체 다시 집계'는 숫자가 이상해 보일 때 처음부터 다시 세는 예비 단추다.
 * 새 품목을 추가하면 그 품목의 5년 치가 더해져 100%보다 낮아졌다가 다시 찬다.
 * backfill 이 null 이면(샘플 자료) 과거 자료 줄은 빼고 다시 집계만 보인다.
 */
export function BackfillStatus({ state }: { state: BackfillState | null }) {
  const percent = (done: number, total: number) => (total ? Math.floor((done / total) * 100) : 100);
  const main = state ? percent(state.mainDone, state.mainTotal) : 100;
  const contract = state ? percent(state.contractDone, state.contractTotal) : 100;
  const finished = main === 100 && contract === 100;
  return (
    <div className="rounded-card bg-canvas px-3 py-2 text-sub text-muted">
      {state && (
        <>
          <p>
            <b className="font-semibold text-ink">과거 자료(5년)</b> · 공고·낙찰 <b className="font-semibold text-ink">{main}%</b> · 계약 <b className="font-semibold text-ink">{contract}%</b>
            {state.reachedWeek && ` · ${state.reachedWeek} 주까지 받음`}
          </p>
          <p className="mt-0.5">
            {finished
              ? "모두 받았습니다. 품목을 새로 추가하면 매시 30분에 그 품목의 5년 치를 자동으로 받습니다."
              : "매시 30분에 자동으로 이어 받고 있습니다(한 번에 400회). 받은 자료는 매시 정각 자동 집계가 업체 분석에 더합니다."}
          </p>
        </>
      )}
      <div className={`${state ? "mt-2 " : ""}flex flex-wrap items-center gap-x-3 gap-y-1`}>
        <AnalysisRebuild steps={REBUILD_STEPS} />
        <span className="text-faint">평소에는 누를 필요가 없습니다(매시 정각에 자동으로 맞춥니다). 숫자가 이상해 보일 때만 처음부터 다시 셉니다. 5분쯤 걸리고, 끝날 때까지 이 창을 열어 두어야 합니다.</span>
      </div>
    </div>
  );
}

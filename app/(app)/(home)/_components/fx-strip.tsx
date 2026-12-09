// 관세환율(제목 줄 아래 흰 카드 한 줄): 미국 · 중국 · 인도 · 베트남의 수입 관세환율(관세청, 한 주에 한 번 바뀜)과 지난주 대비.
// 2026-12-06 담당자 요청: 왼쪽 이름 칸은 빼고, 나라 칸을 누르면 팝업으로 자세한 값과 최근 12주 추이를 본다(fx-board.tsx).
// 값은 서버에서 한 번에 받아(이번 주 · 지난주 + 최근 12주) 브라우저 조각에 넘긴다. 추이를 못 받아도 칸은 보인다.
// 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxResult, type FxWeek } from "../_adapters/customs-fx";
import { attempt } from "../_lib/attempt";
import { seoulToday } from "../_lib/format";
import { FxBoard } from "./fx-board";
import { FX_BOARD, FX_CELL } from "./fx-layout";

/** 팝업 추이 그림에 쓰는 주 수 */
const HISTORY_WEEKS = 12;

// 흰 카드 없이 제목 줄 가운데에 바로(2026-12-09 담당자 요청)
const FRAME = "home-reveal min-w-0";

export async function FxStrip() {
  const today = seoulToday();
  const [fx, history] = await Promise.all([
    attempt<FxResult>("관세환율", () => customsFx().getRates(today)),
    attempt<FxWeek[]>("관세환율 추이", () => customsFx().getHistory(today, HISTORY_WEEKS)),
  ]);
  return (
    <section className={FRAME} aria-label="관세환율">
      {!fx.ok ? (
        <p role="alert" className="px-5 py-4 text-[12.5px] font-semibold text-[#b02a2a]">
          관세환율을 불러오지 못했습니다.
        </p>
      ) : (
        <FxBoard
          rates={fx.value.rates}
          appliedFrom={fx.value.appliedFrom}
          isSample={fx.value.isSample}
          history={history.ok ? history.value : null}
        />
      )}
    </section>
  );
}

/** 불러오는 동안 같은 자리 */
export function FxStripLoading() {
  return (
    <section aria-busy="true" className={FRAME}>
      <div className={FX_BOARD}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`${FX_CELL} h-[34px] w-[150px] animate-pulse rounded-md bg-[#eef1f6]`} />
        ))}
      </div>
    </section>
  );
}

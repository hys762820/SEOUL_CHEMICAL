// 홈 최상단 관세환율 띠: 미국 · 중국 · 인도 · 베트남의 수입 관세환율(관세청, 한 주에 한 번 바뀜)과 지난주 대비.
// 흰 띠 하나를 가는 세로선으로 나라마다 나눈다(국기 · 나라 · 통화 / 환율 / 지난주 대비). 넓으면 네 칸 한 줄, 중간 두 칸씩, 좁으면 한 칸씩.
// 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxRate, type FxResult } from "../_adapters/customs-fx";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { Icon, SHELL } from "./card";
import { Flag } from "./flags";
import { styles } from "./motion-classes";
import { CountUp } from "./motion";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

const BAR = `${SHELL} !flex-row items-stretch max-[860px]:!flex-col`;
const CELLS = "grid min-w-0 flex-1 grid-cols-4 max-[1280px]:grid-cols-2 max-[560px]:grid-cols-1";

function Title({ sub }: { sub?: string }) {
  return (
    <a
      href={CUSTOMS_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="관세청 주간환율 보기(새 창)"
      className="flex flex-none flex-col justify-center gap-0.5 border-r border-line-soft px-5 py-2.5 transition-colors hover:bg-[#f7f9fc] max-[860px]:border-r-0 max-[860px]:border-b"
    >
      <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
        <Icon name="fx" size={15} className="text-brand-navy" />
        관세환율
        <span className="text-[11px] text-faint">↗</span>
      </span>
      <span className="text-[11.5px] whitespace-nowrap text-faint">{sub ?? "불러오는 중"}</span>
    </a>
  );
}

export async function FxStrip() {
  const fx = await attempt<FxResult>("관세환율", () => customsFx().getRates(seoulToday()));
  const sub = fx.ok ? `수입 · ${fx.value.appliedFrom ? `${shortDate(fx.value.appliedFrom)}부터` : "이번 주"}${fx.value.isSample ? " · 샘플" : ""}` : undefined;
  return (
    <div className={`${BAR} ${styles.reveal}`}>
      <Title sub={sub} />
      {!fx.ok ? (
        <span role="alert" className="flex items-center px-5 py-3 text-[12.5px] font-semibold text-[#b02a2a]">
          관세환율을 불러오지 못했습니다.
        </span>
      ) : (
        <div className={CELLS}>
          {fx.value.rates.map((r) => (
            <RateCell key={r.code} r={r} />
          ))}
        </div>
      )}
    </div>
  );
}

/** 불러오는 동안 같은 자리 */
export function FxStripLoading() {
  return (
    <div className={BAR} aria-busy="true">
      <Title />
      <div className={CELLS}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="m-2.5 h-[38px] animate-pulse rounded-lg bg-[#f1f4f9]" />
        ))}
      </div>
    </div>
  );
}

/** 1 통화당 원. 1원 아래(베트남 동 등)는 소수 넷째 자리까지. base = 자릿수를 정하는 값 */
function fmt(value: number, base: number = value): string {
  const digits = base < 1 ? 4 : 2;
  return value.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function RateCell({ r }: { r: FxRate }) {
  const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
  const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
  // 오르면 빨강 ▲, 내리면 파랑 ▼(국내 시세 표기 관례)
  const tone = diff === null || diff === 0 ? "text-faint" : diff > 0 ? "text-[#d0352b]" : "text-[#1f5fbf]";
  return (
    <div
      className="flex min-w-0 cursor-default items-center gap-3 border-line-soft px-5 py-2.5 transition-colors hover:bg-[#f7f9fc] [&:not(:first-child)]:border-l max-[1280px]:[&:nth-child(3)]:border-l-0 max-[1280px]:[&:nth-child(n+3)]:border-t max-[560px]:!border-l-0 max-[560px]:[&:nth-child(n+2)]:border-t"
      title={r.prevRate !== null ? `지난주 ${fmt(r.prevRate)}원` : undefined}
    >
      <span className="overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgba(16,24,64,0.08)]">
        <Flag code={r.code} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] leading-tight font-semibold text-ink">{r.country}</span>
        <span className="block text-[11px] font-medium tracking-[0.04em] text-faint">{r.code}</span>
      </span>
      <span className="ml-auto flex flex-col items-end">
        <span className="text-[17px] leading-tight font-bold tracking-[-0.02em] text-ink tabular-nums">
          {r.rate !== null ? <CountUp value={r.rate} decimals={r.rate < 1 ? 4 : 2} /> : "—"}
          <span className="ml-0.5 text-[11px] font-semibold text-faint">원</span>
        </span>
        <span className={`text-[11.5px] leading-tight font-semibold whitespace-nowrap tabular-nums ${tone}`}>
          {diff === null ? "지난주 —" : diff === 0 ? "변동 없음" : `${diff > 0 ? "▲" : "▼"} ${fmt(Math.abs(diff), r.rate ?? 0)} · ${Math.abs(pct ?? 0).toFixed(1)}%`}
        </span>
      </span>
    </div>
  );
}

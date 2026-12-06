// 관세환율(맨 위 띠 안): 미국 · 중국 · 인도 · 베트남의 수입 관세환율(관세청, 한 주에 한 번 바뀜)과 지난주 대비.
// 시세판처럼 흰 판 하나를 가는 세로선으로 나눈다. 칸마다 위: 국기 · 통화 · 나라 + 지난주 대비 알약, 아래: 큰 환율 + 지난주 값(2026-12-06 다시 디자인).
// 넓으면 네 칸 한 줄, 중간 두 칸씩, 좁으면 한 칸씩.
// 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxRate, type FxResult } from "../_adapters/customs-fx";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { Flag } from "./flags";
import { CountUp } from "./motion";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

/** 판 하나 + 칸 나눔(세로선). 두 칸·한 칸으로 줄면 가로선으로 나눈다. */
const BOARD = "grid grid-cols-4 overflow-hidden rounded-[14px] bg-white ring-1 ring-[#d6deea] shadow-[0_1px_2px_rgba(31,42,97,0.05)] max-[1280px]:grid-cols-2 max-[560px]:grid-cols-1";
const CELL =
  "border-[#e8edf4] [&:not(:first-child)]:border-l max-[1280px]:[&:nth-child(3)]:border-l-0 max-[1280px]:[&:nth-child(n+3)]:border-t max-[560px]:!border-l-0 max-[560px]:[&:nth-child(n+2)]:border-t";
const GLASS = "rounded-xl bg-white ring-1 ring-[#d6deea]";

function Label({ sub }: { sub?: string }) {
  return (
    <a
      href={CUSTOMS_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="관세청 주간환율 보기(새 창)"
      className="mb-1.5 inline-flex items-center gap-2 rounded-md text-[12px] font-bold text-muted transition-colors hover:text-brand-navy"
    >
      관세환율
      <span className="font-normal text-faint">{sub ?? "불러오는 중"}</span>
      <span aria-hidden="true">↗</span>
    </a>
  );
}

export async function FxStrip() {
  const fx = await attempt<FxResult>("관세환율", () => customsFx().getRates(seoulToday()));
  const sub = fx.ok ? `수입 · ${fx.value.appliedFrom ? `${shortDate(fx.value.appliedFrom)}부터` : "이번 주"}${fx.value.isSample ? " · 샘플" : ""}` : undefined;
  return (
    <div>
      <Label sub={sub} />
      {!fx.ok ? (
        <p role="alert" className={`${GLASS} px-4 py-3 text-[12.5px] font-semibold text-[#b02a2a]`}>
          관세환율을 불러오지 못했습니다.
        </p>
      ) : (
        <div className={BOARD}>
          {fx.value.rates.map((r, i) => (
            <RateCell key={r.code} r={r} delay={120 + i * 70} />
          ))}
        </div>
      )}
    </div>
  );
}

/** 불러오는 동안 같은 자리 */
export function FxStripLoading() {
  return (
    <div aria-busy="true">
      <Label />
      <div className={BOARD}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`${CELL} h-[80px] animate-pulse bg-[#eef2f7]`} />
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

/** 칸 하나(2026-12-06 다시 디자인): 위 줄 = 국기 · 통화 · 나라 + 오른쪽 지난주 대비 알약(▲ 빨강 / ▼ 파랑 바탕), 아래 줄 = 큰 환율 + 오른쪽 작은 '지난주 값'.
 *  변동 폭(원)은 마우스를 올리면(title) 보인다. 글자를 두 줄로만 두어 깔끔하게. */
function RateCell({ r, delay }: { r: FxRate; delay: number }) {
  const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
  const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
  // 오르면 빨강 ▲, 내리면 파랑 ▼(국내 시세 표기 관례)
  const pill = diff === null || diff === 0 ? "bg-[#f1f3f7] text-faint" : diff > 0 ? "bg-[#fdeeec] text-[#d0352b]" : "bg-[#ebf2fd] text-[#1f5fbf]";
  const title =
    diff === null || r.prevRate === null
      ? undefined
      : `지난주 ${fmt(r.prevRate)}원 → 이번 주 ${fmt(r.rate ?? 0)}원 (${diff === 0 ? "변동 없음" : `${diff > 0 ? "+" : "−"}${fmt(Math.abs(diff), r.rate ?? 0)}원`})`;
  return (
    <div
      className={`home-reveal min-w-0 cursor-default px-5 py-[clamp(12px,calc((100dvh_-_730px)/16_+_12px),18px)] transition-colors duration-200 hover:bg-[#f8fafd] ${CELL}`}
      style={{ animationDelay: `${delay}ms` }}
      title={title}
    >
      <span className="flex items-center gap-2">
        <span className="flex-none overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgba(31,42,97,0.12)] [&>svg]:h-[14px] [&>svg]:w-[20px]">
          <Flag code={r.code} />
        </span>
        <span className="text-[12.5px] font-bold tracking-[0.06em] text-brand-navy">{r.code}</span>
        <span className="min-w-0 truncate text-[11.5px] text-faint">{r.country}</span>
        <span className={`ml-auto flex-none rounded-full px-2 text-[11px] leading-[20px] font-bold whitespace-nowrap tabular-nums ${pill}`}>
          {diff === null ? "—" : diff === 0 ? "변동 없음" : `${diff > 0 ? "▲" : "▼"} ${Math.abs(pct ?? 0).toFixed(1)}%`}
        </span>
      </span>
      <span className="mt-2.5 flex items-end justify-between gap-2">
        <span className="text-[24px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
          {r.rate !== null ? <CountUp value={r.rate} decimals={r.rate < 1 ? 4 : 2} /> : "—"}
          <span className="ml-1 text-[11.5px] font-semibold tracking-normal text-faint">원</span>
        </span>
        {r.prevRate !== null && (
          <span className="pb-px text-[11px] whitespace-nowrap text-faint tabular-nums max-[1380px]:min-[1281px]:hidden">
            지난주 <span className="font-semibold text-muted">{fmt(r.prevRate)}</span>
          </span>
        )}
      </span>
    </div>
  );
}

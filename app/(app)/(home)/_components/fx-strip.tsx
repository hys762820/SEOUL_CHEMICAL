// 관세환율(맨 위 남색 영역 안): 미국 · 중국 · 인도 · 베트남의 수입 관세환율(관세청, 한 주에 한 번 바뀜)과 지난주 대비.
// 나라마다 반투명 유리 칸 하나(국기 · 나라 · 통화 / 환율 / 지난주 대비). 넓으면 네 칸 한 줄, 중간 두 칸씩, 좁으면 한 칸씩.
// 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxRate, type FxResult } from "../_adapters/customs-fx";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { Flag } from "./flags";
import { CountUp } from "./motion";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

const TILES = "grid gap-2.5 grid-cols-4 max-[1280px]:grid-cols-2 max-[560px]:grid-cols-1";
const GLASS = "rounded-2xl border border-white/10 bg-white/[0.06] backdrop-blur-md";

function Label({ sub }: { sub?: string }) {
  return (
    <a
      href={CUSTOMS_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="관세청 주간환율 보기(새 창)"
      className="mb-1.5 inline-flex items-center gap-2 rounded-md text-[12px] font-semibold text-white/70 transition-colors hover:text-white"
    >
      관세환율
      <span className="font-normal text-white/45">{sub ?? "불러오는 중"}</span>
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
        <p role="alert" className={`${GLASS} px-4 py-3 text-[12.5px] font-semibold text-[#ffb4ae]`}>
          관세환율을 불러오지 못했습니다.
        </p>
      ) : (
        <div className={TILES}>
          {fx.value.rates.map((r, i) => (
            <RateTile key={r.code} r={r} delay={120 + i * 70} />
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
      <div className={TILES}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`${GLASS} h-[56px] animate-pulse`} />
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

function RateTile({ r, delay }: { r: FxRate; delay: number }) {
  const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
  const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
  // 오르면 빨강 ▲, 내리면 파랑 ▼(국내 시세 표기 관례). 어두운 바탕이라 밝은 색
  const tone = diff === null || diff === 0 ? "bg-white/10 text-white/60" : diff > 0 ? "bg-[#ff6b5f]/15 text-[#ff9b92]" : "bg-[#5aa9ff]/15 text-[#9cc9ff]";
  return (
    <div
      className={`home-reveal flex min-w-0 cursor-default items-center gap-3 px-4 py-2.5 transition duration-200 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.11] ${GLASS}`}
      style={{ animationDelay: `${delay}ms` }}
      title={r.prevRate !== null ? `지난주 ${fmt(r.prevRate)}원` : undefined}
    >
      <span className="overflow-hidden rounded-[4px] shadow-[0_0_0_1px_rgba(255,255,255,0.18)]">
        <Flag code={r.code} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] leading-tight font-semibold text-white">{r.country}</span>
        <span className="block text-[11px] font-medium tracking-[0.06em] text-white/45">{r.code}</span>
      </span>
      <span className="ml-auto flex flex-col items-end gap-1">
        <span className="text-[19px] leading-none font-semibold tracking-[-0.02em] text-white tabular-nums">
          {r.rate !== null ? <CountUp value={r.rate} decimals={r.rate < 1 ? 4 : 2} /> : "—"}
          <span className="ml-0.5 text-[11px] font-medium text-white/45">원</span>
        </span>
        <span className={`rounded-full px-1.5 text-[11px] leading-[17px] font-semibold whitespace-nowrap tabular-nums ${tone}`}>
          {diff === null ? "지난주 —" : diff === 0 ? "변동 없음" : `${diff > 0 ? "▲" : "▼"} ${fmt(Math.abs(diff), r.rate ?? 0)} · ${Math.abs(pct ?? 0).toFixed(1)}%`}
        </span>
      </span>
    </div>
  );
}

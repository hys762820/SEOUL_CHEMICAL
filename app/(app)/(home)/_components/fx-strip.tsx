// 홈 최상단 관세환율 줄: 미국 · 중국 · 인도 · 베트남의 수입 관세환율(관세청, 한 주에 한 번 바뀜)과 지난주 대비.
// 나라마다 흰 칸 하나(국기 · 나라 이름 · 통화, 환율, 지난주 대비 배지)로 나눠 한눈에 구분되게 한다. 넓으면 한 줄에 네 칸, 좁으면 두 칸씩.
// 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxRate, type FxResult } from "../_adapters/customs-fx";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { Flag } from "./flags";

const BAR = "mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-white/80 bg-white/55 p-2 shadow-[0_2px_12px_rgba(31,42,97,0.07)] backdrop-blur";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

function Title({ sub }: { sub?: string }) {
  return (
    <a
      href={CUSTOMS_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="관세청 주간환율 보기(새 창)"
      className="flex flex-none flex-col justify-center rounded-xl px-3 py-1 hover:bg-white/70"
    >
      <span className="flex items-center gap-1.5 text-[14px] font-extrabold text-brand-navy">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M14.8 9.2A3 3 0 0 0 12 8c-1.7 0-3 .9-3 2s1.3 1.6 3 2 3 .9 3 2-1.3 2-3 2a3 3 0 0 1-2.8-1.2M12 6v2M12 16v2" />
        </svg>
        관세환율
      </span>
      {sub && <span className="text-[11.5px] text-muted">{sub}</span>}
    </a>
  );
}

export async function FxStrip() {
  const fx = await attempt<FxResult>("관세환율", () => customsFx().getRates(seoulToday()));
  const sub = fx.ok ? `수입 · ${fx.value.appliedFrom ? `${shortDate(fx.value.appliedFrom)}부터` : "이번 주"}${fx.value.isSample ? " · 샘플" : ""}` : undefined;
  return (
    <div className={BAR}>
      <Title sub={sub} />
      {!fx.ok ? (
        <span role="alert" className="px-2 text-[12.5px] font-semibold text-[#b02a2a]">
          관세환율을 불러오지 못했습니다.
        </span>
      ) : (
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-2 max-[1100px]:grid-cols-2">
          {fx.value.rates.map((r) => (
            <RateTile key={r.code} r={r} />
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
      <div className="grid min-w-0 flex-1 grid-cols-4 gap-2 max-[1100px]:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-[50px] animate-pulse rounded-xl bg-white/80" />
        ))}
      </div>
    </div>
  );
}

/** 1 통화당 원. 1원 아래(베트남 동 등)는 소수 넷째 자리까지. base = 자릿수를 정하는 값(차이는 그 통화 환율 자릿수를 따른다) */
function fmt(value: number, base: number = value): string {
  const digits = base < 1 ? 4 : 2;
  return value.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function RateTile({ r }: { r: FxRate }) {
  const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
  const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
  // 오르면 빨강 ▲, 내리면 파랑 ▼(국내 시세 표기 관례)
  const badge = diff === null || diff === 0 ? "bg-[#f1f3f7] text-muted" : diff > 0 ? "bg-[#fdecea] text-[#c0362c]" : "bg-[#e8f0fd] text-[#1f5fbf]";
  return (
    <div
      className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[#e6ebf3] bg-white px-3 py-2"
      title={r.prevRate !== null ? `지난주 ${fmt(r.prevRate)}원` : undefined}
    >
      <Flag code={r.code} />
      <span className="min-w-0">
        <span className="block text-[14px] leading-tight font-extrabold text-ink">{r.country}</span>
        <span className="block text-[11px] font-semibold text-faint">{r.code}</span>
      </span>
      <span className="ml-auto flex flex-col items-end">
        <span className="text-[17px] leading-tight font-extrabold text-ink tabular-nums">
          {r.rate !== null ? fmt(r.rate) : "—"}
          <span className="ml-0.5 text-[11px] font-bold text-faint">원</span>
        </span>
        <span className={`mt-0.5 rounded-md px-1.5 text-[11px] leading-[18px] font-bold whitespace-nowrap tabular-nums ${badge}`}>
          {diff === null ? "지난주 —" : diff === 0 ? "변동 없음" : `${diff > 0 ? "▲" : "▼"} ${fmt(Math.abs(diff), r.rate ?? 0)} (${Math.abs(pct ?? 0).toFixed(1)}%)`}
        </span>
      </span>
    </div>
  );
}

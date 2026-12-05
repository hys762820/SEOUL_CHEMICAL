// 홈 최상단 관세환율 줄: 미국 · 중국 · 인도 · 베트남의 수입 관세환율을 한 줄로 나란히(관세청, 한 주에 한 번 바뀜)와 지난주 대비.
// 날씨 영역 맨 위에 반투명 흰 띠로 놓인다. 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxRate, type FxResult } from "../_adapters/customs-fx";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";

const BAR = "mb-3 flex min-h-11 flex-wrap items-center gap-x-1 gap-y-1 rounded-xl border border-white/80 bg-white/75 px-3 py-1.5 shadow-[0_2px_10px_rgba(31,42,97,0.06)] backdrop-blur";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

export async function FxStrip() {
  const fx = await attempt<FxResult>("관세환율", () => customsFx().getRates(seoulToday()));
  return (
    <div className={BAR}>
      <a
        href={CUSTOMS_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="관세청 주간환율 보기(새 창)"
        className="mr-2 flex flex-none items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-white/80"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-navy">
          <circle cx="12" cy="12" r="9" />
          <path d="M14.8 9.2A3 3 0 0 0 12 8c-1.7 0-3 .9-3 2s1.3 1.6 3 2 3 .9 3 2-1.3 2-3 2a3 3 0 0 1-2.8-1.2M12 6v2M12 16v2" />
        </svg>
        <span className="text-[13px] font-extrabold text-brand-navy">관세환율</span>
        <span className="text-[11.5px] text-muted">
          수입{fx.ok && fx.value.appliedFrom ? ` · ${shortDate(fx.value.appliedFrom)}부터` : ""}
          {fx.ok && fx.value.isSample ? " · 샘플" : ""}
        </span>
      </a>
      {!fx.ok ? (
        <span role="alert" className="text-[12.5px] font-semibold text-[#b02a2a]">
          관세환율을 불러오지 못했습니다.
        </span>
      ) : (
        fx.value.rates.map((r, i) => <RateItem key={r.code} r={r} first={i === 0} />)
      )}
    </div>
  );
}

/** 불러오는 동안 같은 자리 띠 */
export function FxStripLoading() {
  return (
    <div className={BAR} aria-busy="true">
      <span className="mr-2 px-1.5 text-[13px] font-extrabold text-brand-navy">관세환율</span>
      <span className="h-3.5 flex-1 animate-pulse rounded bg-[#e9eef6]" />
    </div>
  );
}

/** 1 통화당 원. 1원 아래(베트남 동 등)는 소수 넷째 자리까지. base = 자릿수를 정하는 값(차이는 그 통화 환율 자릿수를 따른다) */
function fmt(value: number, base: number = value): string {
  const digits = base < 1 ? 4 : 2;
  return value.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function RateItem({ r, first }: { r: FxRate; first: boolean }) {
  const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
  const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
  // 오르면 빨강 ▲, 내리면 파랑 ▼(국내 시세 표기 관례)
  const tone = diff === null || diff === 0 ? "text-faint" : diff > 0 ? "text-[#d0342c]" : "text-[#1f6fd1]";
  return (
    <div
      className={`flex min-w-0 flex-1 basis-[200px] items-center gap-2 px-3 py-1 ${first ? "" : "border-[#dfe5ef] min-[1100px]:border-l"}`}
      title={r.prevRate !== null ? `지난주 ${fmt(r.prevRate)}원` : undefined}
    >
      <span className="rounded bg-white px-1.5 text-[10.5px] leading-[18px] font-extrabold text-brand-navy shadow-[0_0_0_1px_#e3e7ef]">{r.code}</span>
      <span className="text-[12px] font-semibold text-muted">{r.country}</span>
      <span className="ml-auto text-[15px] font-extrabold text-ink tabular-nums">
        {r.rate !== null ? fmt(r.rate) : "—"}
        <span className="ml-0.5 text-[11px] font-bold text-faint">원</span>
      </span>
      <span className={`w-[92px] flex-none text-right text-[11.5px] font-semibold tabular-nums ${tone}`}>
        {diff === null ? "—" : diff === 0 ? "변동 없음" : `${diff > 0 ? "▲" : "▼"} ${fmt(Math.abs(diff), r.rate ?? 0)} (${Math.abs(pct ?? 0).toFixed(1)}%)`}
      </span>
    </div>
  );
}

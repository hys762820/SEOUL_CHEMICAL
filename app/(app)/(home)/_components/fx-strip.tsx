// 관세환율(제목 줄 아래 흰 카드 한 줄): 미국 · 중국 · 인도 · 베트남의 수입 관세환율(관세청, 한 주에 한 번 바뀜)과 지난주 대비.
// 2026-12-06 담당자 요청으로 더 세련되게 다시 디자인: 시세판처럼
//   왼쪽 이름 칸(옅은 바탕: 아이콘 칸 · '관세환율' · 수입 · 적용일, 누르면 관세청 화면 새 창)
//   + 가는 세로선으로 나눈 네 칸. 칸마다 왼쪽 = 둥근 국기 · 통화(USD) · 통화 이름(미국 달러), 오른쪽 = 큰 환율 · 아래 지난주 대비(▲ 빨강 / ▼ 파랑, 원 · %).
//   지난주 값은 마우스를 올리면(title) 보인다.
// 넓으면 이름 칸 + 네 칸 한 줄, 중간은 이름 줄 아래 두 칸씩, 좁으면 한 칸씩.
// 인증키(HOME_UNIPASS_FXRT_KEY)가 없으면 샘플 값을 '샘플' 표시와 함께 보여 준다.

import { customsFx, type FxRate, type FxResult } from "../_adapters/customs-fx";
import type { FxCode } from "../_adapters/customs-fx/types";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { Icon, SHELL } from "./card";
import { Flag } from "./flags";
import { CountUp } from "./motion";

/** 관세청 주간환율 화면(새 창) */
const CUSTOMS_URL = "https://unipass.customs.go.kr/csp/index.do?tgMenuId=MYC_MNU_00000339";

/** 통화 이름 */
const CURRENCY: Record<FxCode, string> = { USD: "미국 달러", CNY: "중국 위안", INR: "인도 루피", VND: "베트남 동" };

/** 흰 카드 한 장: 왼쪽 이름 칸 + 네 칸(세로선). 중간 너비에서는 이름 칸이 위 줄로 가고 네 칸이 두 칸씩(가로선). */
const FRAME = `${SHELL} home-reveal overflow-hidden !flex-row max-[1280px]:!flex-col`;
const BOARD = "grid min-w-0 flex-1 grid-cols-4 max-[1280px]:grid-cols-2 max-[560px]:grid-cols-1";
const CELL =
  "border-line-soft [&:not(:first-child)]:border-l max-[1280px]:[&:nth-child(odd)]:border-l-0 max-[1280px]:[&:nth-child(n+3)]:border-t max-[560px]:!border-l-0 max-[560px]:[&:nth-child(n+2)]:border-t";

/** 왼쪽 이름 칸 */
function Label({ sub }: { sub?: string }) {
  return (
    <a
      href={CUSTOMS_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="관세청 주간환율 보기(새 창)"
      className="group flex w-[196px] flex-none items-center gap-3 border-r border-line-soft bg-[linear-gradient(135deg,#f7f9fc,#eef3f9)] px-5 py-3 transition-colors hover:bg-[#eef3f9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky max-[1280px]:w-auto max-[1280px]:border-r-0 max-[1280px]:border-b max-[1280px]:py-2.5"
    >
      <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-white text-brand-navy shadow-[0_1px_2px_rgba(31,42,97,0.08)] ring-1 ring-[#e1e7f0]">
        <Icon name="fx" size={17} />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-[15px] font-bold tracking-[-0.025em] text-ink group-hover:text-brand-navy">
          관세환율
          <span className="text-[13px] text-faint transition-transform group-hover:translate-x-0.5" aria-hidden="true">
            ↗
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-faint">{sub ?? "불러오는 중"}</span>
      </span>
    </a>
  );
}

export async function FxStrip() {
  const fx = await attempt<FxResult>("관세환율", () => customsFx().getRates(seoulToday()));
  const sub = fx.ok ? `수입 · ${fx.value.appliedFrom ? `${shortDate(fx.value.appliedFrom)} 적용` : "이번 주"}${fx.value.isSample ? " · 샘플" : ""}` : undefined;
  return (
    <section className={FRAME} aria-label="관세환율">
      <Label sub={sub} />
      {!fx.ok ? (
        <p role="alert" className="flex flex-1 items-center px-5 py-4 text-[12.5px] font-semibold text-[#b02a2a]">
          관세환율을 불러오지 못했습니다.
        </p>
      ) : (
        <div className={BOARD}>
          {fx.value.rates.map((r, i) => (
            <RateCell key={r.code} r={r} delay={120 + i * 70} />
          ))}
        </div>
      )}
    </section>
  );
}

/** 불러오는 동안 같은 자리 */
export function FxStripLoading() {
  return (
    <section aria-busy="true" className={FRAME}>
      <Label />
      <div className={BOARD}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`${CELL} h-[68px] animate-pulse bg-[#f6f8fb]`} />
        ))}
      </div>
    </section>
  );
}

/** 1 통화당 원. 1원 아래(베트남 동 등)는 소수 넷째 자리까지. base = 자릿수를 정하는 값 */
function fmt(value: number, base: number = value): string {
  const digits = base < 1 ? 4 : 2;
  return value.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 칸 하나: 왼쪽 둥근 국기 · 통화 · 통화 이름, 오른쪽 큰 환율 · 지난주 대비 */
function RateCell({ r, delay }: { r: FxRate; delay: number }) {
  const diff = r.rate !== null && r.prevRate !== null ? r.rate - r.prevRate : null;
  const pct = diff !== null && r.prevRate ? (diff / r.prevRate) * 100 : null;
  // 오르면 빨강 ▲, 내리면 파랑 ▼(국내 시세 표기 관례)
  const tone = diff === null || diff === 0 ? "text-faint" : diff > 0 ? "text-[#d0352b]" : "text-[#1f5fbf]";
  const title = r.prevRate === null ? undefined : `지난주 ${fmt(r.prevRate)}원 → 이번 주 ${r.rate !== null ? `${fmt(r.rate)}원` : "—"}`;
  return (
    <div
      className={`home-reveal flex min-w-0 cursor-default items-center gap-3 px-5 py-[clamp(12px,calc((100dvh_-_730px)/16_+_12px),17px)] transition-colors duration-200 hover:bg-[#f8fafd] ${CELL}`}
      style={{ animationDelay: `${delay}ms` }}
      title={title}
    >
      {/* 둥근 국기(가운데를 잘라 원 안에) */}
      <span className="flex size-8 flex-none items-center justify-center overflow-hidden rounded-full shadow-[0_0_0_1px_rgba(31,42,97,0.1),0_1px_3px_rgba(31,42,97,0.12)] [&>svg]:h-full [&>svg]:w-auto [&>svg]:max-w-none">
        <Flag code={r.code} />
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] leading-tight font-bold tracking-[0.02em] text-ink">{r.code}</span>
        <span className="mt-0.5 block truncate text-[11.5px] text-faint">{CURRENCY[r.code] ?? r.country}</span>
      </span>
      <span className="ml-auto flex-none text-right">
        <span className="block text-[21px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
          {r.rate !== null ? <CountUp value={r.rate} decimals={r.rate < 1 ? 4 : 2} /> : "—"}
          <span className="ml-0.5 text-[11.5px] font-semibold tracking-normal text-faint">원</span>
        </span>
        <span className={`mt-1.5 block text-[11.5px] font-semibold whitespace-nowrap tabular-nums ${tone}`}>
          {diff === null ? (
            "지난주 값 없음"
          ) : diff === 0 ? (
            "변동 없음"
          ) : (
            <>
              {diff > 0 ? "▲" : "▼"} {fmt(Math.abs(diff), r.rate ?? 0)}
              <span className="ml-1 font-medium opacity-80">({Math.abs(pct ?? 0).toFixed(1)}%)</span>
            </>
          )}
        </span>
      </span>
    </div>
  );
}

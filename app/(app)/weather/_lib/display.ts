import { formatCollectedAt, formatDateTime, formatDateWeekday } from "@/lib/shared/date-format";

// 기상 화면에 보이는 날짜·시각 글자(UI 통일 3단계). 공용 `@/lib/shared/date-format`만 거친다.
// 팩스·메일·문자 본문과 미리보기는 lib/weather 의 글자(tmLabel·issuedLabel·dateTxt 등)를 그대로 쓴다.

/** 기상청 'YYYYMMDDHHMM'(서울 시각) → 'YYYY-MM-DD'·'HH:MM' 글자. 모양이 다르면 null */
function kmaToText(t: string | null | undefined): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(t ?? "");
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : null;
}

/** 기상청 발표 시각 'YYYYMMDDHHMM' → '2026-12-11 14:00'. 없으면 '-' */
export function kmaTimeText(t: string | null | undefined): string {
  return formatDateTime(kmaToText(t));
}

/** 기상청 발표 시각 'YYYYMMDDHHMM' → '마지막 수집 2026-12-11 14:00'. 없으면 '-' */
export function kmaCollectedText(t: string | null | undefined): string {
  return formatCollectedAt(kmaToText(t));
}

/** 예보 날짜 'YYYYMMDD' + 반나절 → '2026-12-11 (금) 오전' (지도 날짜 넘기기) */
export function slotText(ymd: string, pm: boolean): string {
  const iso = /^\d{8}$/.test(ymd) ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : null;
  return `${formatDateWeekday(iso)} ${pm ? "오후" : "오전"}`;
}

/**
 * 눈 강수확률 색 (UI세부-기상4, 2026-12-13): 0% 옅은 회색 → 100% 짙은 파랑으로 이어진다. 지도 칸과 지도 범례 띠가 같이 쓴다.
 * 대설 특보도 따로 칠하지 않고 확률대로 칠한다(특보는 지도 이름 옆 동그라미로 구분). 그림 색일 뿐이고 알림 판단(60% · 70% · 특보)과는 관계없다.
 */
const RAMP0 = [241, 244, 248],
  RAMP1 = [24, 58, 140];
export function rampColor(p: number): string {
  const t = Math.max(0, Math.min(100, p)) / 100;
  return `rgb(${RAMP0.map((a, i) => Math.round(a + (RAMP1[i] - a) * t)).join(",")})`;
}
/** 이 확률부터 칸 색이 짙어 이름표를 흰 글자로 쓴다 */
export const RAMP_DARK = 65;

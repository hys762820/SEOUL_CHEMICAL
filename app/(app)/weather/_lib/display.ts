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

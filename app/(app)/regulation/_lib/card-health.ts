// 요약 카드의 "무엇을 센 숫자인지"와 "숫자를 믿어도 되는지"(2026-12-12, 1.5단계). 순수 함수.
// 0건이라고 다 같지 않다: 정말 없음 / 참고 문서만 있음 / 수집이 실패해 모름. 카드 이름·주소는 홈·메일과 같이 쓰므로 바꾸지 않는다.

import type { ScreenCardKey } from "./summary-card-counts";

/** 카드마다 무엇을 세는지(모두 최근 7일, 감지한 날 기준) */
export const CARD_BASIS: Record<ScreenCardKey, string> = {
  domestic: "최근 7일 감지 · 지정·HS 포함",
  hazmat: "최근 7일 지정·해제·기준 변경",
  hs: "최근 7일 우리 코드·분류표 변경",
  overseas: "최근 7일 알림 대상",
};

export const CARD_BASIS_NOTE: Record<ScreenCardKey, string> = {
  domestic: "최근 7일(오늘 포함, 서울 날짜)에 감지한 국내 법령·규제 변경 수입니다. 공포일·시행일이 아니라 우리가 찾은 날 기준입니다. 오른쪽 두 카드(지정, HS 코드)의 건수도 여기에 들어 있습니다.",
  hazmat: "최근 7일에 감지한 위험물·유해화학물질 지정, 해제, 기준 변경 수입니다. '시행 예정'은 감지한 날과 상관없이 아직 시행 전이거나 오늘 시행되는 건수입니다.",
  hs: "최근 7일에 감지한 우리 품목 HS 코드 변경과 품목분류표 고시 개정 수입니다.",
  overseas: "최근 7일에 처음 찾은 해외 문서 가운데 알림(메일) 대상만 센 수입니다. 참고 문서는 해외 규제 목록에는 보이지만 이 숫자와 메일에는 넣지 않습니다.",
};

/** 해외 카드 설명: "알림 대상 3건 · 참고 1건" */
export const overseasBasis = (count: number, reference: number): string => `최근 7일 알림 대상 ${count}건 · 참고 ${reference}건`;

export type CardHealth = {
  /** 숫자를 보일지. false 면 "–"(수집한 적이 없어 0건이라고 말할 수 없음) */
  known: boolean;
  /** 수집 문제 한 줄. 없으면 null */
  warning: string | null;
  /** 실패한 출처 이름들(마우스를 올리면) */
  detail: string;
};

/** failed = 가장 최근 실행이 실패한 출처 이름(failure-streak.ts failureStreaks), lastSuccessDay = 마지막 성공 확인 날(서울) */
export function cardHealth(o: { count: number; failed: readonly string[]; lastSuccessDay: string | null; today: string }): CardHealth {
  const names = [...new Set(o.failed)];
  const detail = names.join(", ");
  if (!o.lastSuccessDay) return { known: o.count > 0, warning: "수집 기록이 없어 건수를 알 수 없음", detail };
  if (names.length) return { known: true, warning: `수집 실패 ${names.length}곳 · 빠진 건이 있을 수 있음`, detail };
  if (o.lastSuccessDay < o.today) return { known: true, warning: `오늘 수집 전 · ${o.lastSuccessDay}까지`, detail };
  return { known: true, warning: null, detail };
}

// 베트남 국가 법률 DB(vbpl.vn) 효력 상태 화면 글자(12단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

export const VBPL_SITE_KO = "베트남 국가 법률 DB(vbpl.vn)";
export const VBPL_KIND = { status: "효력 상태 바뀜", vbhn: "통합본 생김" } as const;
/** 출처 줄(화면 아래 "출처") */
export const VBPL_SOURCE_LINE =
  "베트남 국가 법률 데이터베이스 vbpl.vn(법무부), 시행령 52/2015/NĐ-CP 제18조에 따라 무료 이용. 효력 상태·날짜·링크만 표시.";

/** 알림을 만드는 효력 상태(원문 이름) */
export const VBPL_ALERT_STATUSES: readonly string[] = [
  "Hết hiệu lực toàn bộ",
  "Hết hiệu lực một phần",
  "Ngưng hiệu lực",
  "Ngưng hiệu lực một phần",
  "Không còn phù hợp",
];
const STATUS_KO: Readonly<Record<string, string>> = {
  "Còn hiệu lực": "효력 있음",
  "Chưa có hiệu lực": "아직 시행 전",
  "Hết hiệu lực toàn bộ": "효력 전부 끝남",
  "Hết hiệu lực một phần": "효력 일부 끝남",
  "Ngưng hiệu lực": "효력 정지",
  "Ngưng hiệu lực một phần": "효력 일부 정지",
  "Không còn phù hợp": "더는 적용되지 않음",
};
export const VBPL_STATUS_NONE = "효력 상태 미표시(vbpl)";
/** 화면 글자: "효력 있음 (Còn hiệu lực)", 비어 있으면 "효력 상태 미표시(vbpl)" */
export function vbplStatusText(name: string | null): string {
  if (!name) return VBPL_STATUS_NONE;
  return STATUS_KO[name] ? `${STATUS_KO[name]} (${name})` : name;
}
export const vbplStatusAlerts = (name: string | null) => Boolean(name && VBPL_ALERT_STATUSES.includes(name));

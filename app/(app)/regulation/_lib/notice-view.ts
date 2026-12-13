// 입법예고·행정예고 화면 조각이 같이 쓰는 모양과 상태 계산(2026-12-04, 27단계). 서버·브라우저 어디서나 쓸 수 있다(DB 없음).
// 상태: 사이트 status "취소" → 예고 취소. 그 밖에는 의견 마감일(ends_on)이 오늘이거나 뒤면 예고 중(D-N, 마감일 당일 D-0), 지나면 종료.
// "수정"은 상태와 따로 작은 글씨로만 알린다(값은 이미 고쳐 저장돼 있다).

import type { Applies } from "./applicability";

export type NoticeView = {
  id: number;
  kind: "입법" | "행정";
  title: string;
  url: string; // 국민참여입법센터 예고 화면
  lawName: string; // 걸린 감시 법령 이름
  role: string; // 법률 / 시행령 / 시행규칙 / 고시
  applies: Applies; // 그 법령의 해당 여부
  ministry: string;
  department: string | null;
  noticedOn: string | null;
  startsOn: string | null;
  endsOn: string | null;
  status: "" | "수정" | "취소";
  /** 기관 누리집 행정예고(kind '기관', 2026-12-04 31단계)의 출처 기관(식약처·농진청·관세청). 국민참여입법센터 예고는 null */
  agency: string | null;
  /** 83단계: 전자관보로만 받은 예고(notice_seq "관보:…"). 의견 마감일을 몰라 "원문 확인", 원문 링크 = 관보 화면 */
  fromGazette?: boolean;
  firstSeenAt: string;
  followUp?: { date: string; no: string; effective: string | null; url: string };
  hasContent: boolean; // 예고 내용 원문이 저장돼 있는지([자세히 보기]에서 그때 읽는다)
  /** 70단계: 저장된 예고 내용에 우리 품목이 나오는지("품목 언급: 가성소다" / "품목 언급 없음"). 내용이 없으면 null(표시 없음) */
  mentionNos?: number[];
  mentionIds?: string[];
  mentionNote?: string | null;
};

/** check = 출처에 관계없이 의견 마감일을 모름(83단계, "마감 원문 확인") */
export type NoticeState = { kind: "open"; dDay: number } | { kind: "closed" } | { kind: "canceled" } | { kind: "check" };

/** 관보로만 받은 예고의 마감·기간 자리 글자 */
export const GAZETTE_DUE_TEXT = "원문 확인";

/** 철회 대상이 예고 자체인 경우만 취소로 본다. 지정 취소·폐지안은 별개다. */
export function noticeEvent(title: string) {
  const t = title.normalize("NFKC").replace(/\s/g, "");
  if (/^[[(](철회|취소)[\])]|(?:입법|행정)예고(?:의)?(?:철회|취소)(?:공고|안내)?$|[[(](철회|취소)[\])]$/.test(t)) return "취소";
  if (/재(?:입법|행정)?예고|(?:입법|행정)재예고/.test(t)) return "재예고";
  if (/(?:예고|의견제출)(?:기간)?연장/.test(t)) return "기간 연장";
  if (/^[[(]정정[\])]|예고(?:공고)?(?:의)?정정|[[(]정정[\])]$/.test(t)) return "정정";
  return "";
}

export function trackedStatus(title: string, status: NoticeView["status"], prior?: string): NoticeView["status"] {
  if (status === "취소" || prior === "취소" || noticeEvent(title) === "취소") return "취소";
  return status || (noticeEvent(title) ? "수정" : "");
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function noticeState(n: Pick<NoticeView, "status" | "endsOn"> & { fromGazette?: boolean }, today: string): NoticeState {
  if (n.status === "취소") return { kind: "canceled" };
  if (n.endsOn && n.endsOn >= today) return { kind: "open", dDay: daysBetween(today, n.endsOn) };
  if (!n.endsOn) return { kind: "check" };
  return { kind: "closed" };
}

export function noticeStateText(s: NoticeState): string {
  return s.kind === "open" ? `예고 중 · D-${s.dDay}` : s.kind === "canceled" ? "예고 취소" : s.kind === "check" ? "마감 원문 확인" : "종료";
}

export function noticeRole(lawName: string, kind: "입법" | "행정"): string {
  if (kind === "행정") return "고시";
  if (lawName === "덤핑방지관세 부과 규칙") return "규칙"; // 덤핑방지관세 예고(28단계, antidumping-view.ts AD_GROUP_NAME)
  return lawName.endsWith(" 시행령") ? "시행령" : lawName.endsWith(" 시행규칙") ? "시행규칙" : "법률";
}

/** 진행 중인 것 먼저(마감 가까운 순), 그다음 공고일 최신 순. */
export function compareNotices(a: NoticeView, b: NoticeView, today: string): number {
  const sa = noticeState(a, today);
  const sb = noticeState(b, today);
  // 진행 중 → 마감 원문 확인(관보로만 받음) → 종료·취소
  const oa = sa.kind === "open" ? 0 : sa.kind === "check" ? 1 : 2;
  const ob = sb.kind === "open" ? 0 : sb.kind === "check" ? 1 : 2;
  if (oa !== ob) return oa - ob;
  if (sa.kind === "open" && sb.kind === "open") return sa.dDay - sb.dDay;
  return (b.noticedOn ?? "").localeCompare(a.noticedOn ?? "");
}

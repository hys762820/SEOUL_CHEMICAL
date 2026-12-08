// 미국 무역위원회 조사(us-itc, 2026-12-06 46단계): 품목 맞추기 규칙과 화면·문서에 쓰는 한국어 글자(DB 없음, 화면과 매일 확인이 같이 쓴다).
//
// 품목 맞추기(Full Title, 영어 이름 단어 단위·끝 s 허용, 대소문자 무시):
// - 기본 28종 영어 이름(overseas-names.ts en + enAlt)에 더해 미국 제목에 실제로 쓰인 이름(ITC_TITLE_NAMES)을 쓴다.
//   overseas-names 이름("sodium D-gluconate", "monobasic potassium phosphate")은 미국 조사 제목에 없어서(45단계 시험).
// - 2. 요소: 제목에 "Urea Ammonium Nitrate"가 있고 "Solid Urea"가 없으면 뺀다(요소 암모늄 질산 용액은 다른 물품).
// - 3. 제설용소금 "salt"·27. 포도당 "glucose"는 미국 제목 검색에 쓰지 않는다(ITC_NAME_OFF: "Pharmaceutically Acceptable Salt",
//   "Glucose Monitoring Systems" 같은 다른 물품에 걸림).
// - 수입 피해 조사(Import Injury)만 어댑터가 넘긴다(337 특허 사건 4건이 빠짐: Glycerol Esters of Rosin, Low Antimony Phosphoric Acid 등).

import type { ItcCase } from "../_adapters/overseas/common";

/**
 * 미국 조사 제목에 쓰인 이름(45단계, 2026-12-06 IDS 파일에서 확인한 제목):
 * - 14 "sodium gluconate": "Sodium Gluconate, Gluconic Acid, and Derivative Products from China"(701-TA-590/731-TA-1397)
 * - 25 "potassium phosphate salts": "Potassium Phosphate Salts from China"(701-TA-473/731-TA-1173)
 * - 23·24 "phosphate fertilizers": "Phosphate Fertilizers from Morocco and Russia"(701-TA-650-651). 조사 범위에 MAP·DAP 가 드는지는 원문 확인 필요
 * - 26 "carboxymethylcellulose": "Purified Carboxymethylcellulose from Finland, Mexico, Netherlands, and Sweden"(731-TA-1084-1087)
 */
export const ITC_TITLE_NAMES: Readonly<Partial<Record<number, readonly string[]>>> = {
  14: ["sodium gluconate"],
  23: ["phosphate fertilizers"],
  24: ["phosphate fertilizers"],
  25: ["potassium phosphate salts"],
  26: ["carboxymethylcellulose"],
};

/** 미국 조사 제목 검색에 이름을 쓰지 않는 품목 */
export const ITC_NAME_OFF: readonly number[] = [3, 27];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 제목에 이름이 단어 단위로 있는지(끝 s 허용) */
export function itcTitleHas(title: string, term: string): boolean {
  const t = term.trim();
  if (!t) return false;
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(t).replace(/\s+/g, "\\s+")}s?(?![A-Za-z0-9])`, "i");
  if (!re.test(title)) return false;
  // 요소: 요소 암모늄 질산 용액은 뺀다
  if (/^urea$/i.test(t) && /urea\s+ammonium\s+nitrate/i.test(title) && !/solid\s+urea/i.test(title)) return false;
  return true;
}

const COUNTRY_KO: Record<string, string> = {
  China: "중국", India: "인도", Vietnam: "베트남", "Viet Nam": "베트남", Korea: "한국", "South Korea": "한국", Japan: "일본", Taiwan: "대만",
  Russia: "러시아", Morocco: "모로코", Belgium: "벨기에", Israel: "이스라엘", Ukraine: "우크라이나", Mexico: "멕시코", Finland: "핀란드",
  Sweden: "스웨덴", Netherlands: "네덜란드", Germany: "독일", "United Kingdom": "영국", France: "프랑스", Spain: "스페인", Byelarus: "벨라루스",
  Belarus: "벨라루스", Estonia: "에스토니아", Lithuania: "리투아니아", Romania: "루마니아", Armenia: "아르메니아", Tajikistan: "타지키스탄",
  Turkmenistan: "투르크메니스탄", Uzbekistan: "우즈베키스탄", Indonesia: "인도네시아", Thailand: "태국", Malaysia: "말레이시아", Turkey: "튀르키예",
  "Trinidad and Tobago": "트리니다드토바고", Canada: "캐나다", Brazil: "브라질", Italy: "이탈리아", Austria: "오스트리아",
};
export const itcCountryKo = (c: string) => COUNTRY_KO[c] ?? c;

const STATUS_KO: Record<string, string> = {
  Active: "진행 중",
  Adequacy: "진행 중(적정성 검토)",
  Pending: "진행 중(대기)",
  "Pre-institution": "개시 전",
  "Pending before the Commission": "진행 중(위원회 심의)",
  "Pending before the ALJ": "진행 중(행정판사 심리)",
  "Before the ALJ - Internal Remand": "진행 중(환송 심리)",
  Completed: "완료",
  Terminated: "종료",
  Inactive: "종결",
  Cancelled: "취소",
  "Not Instituted": "개시 안 함",
  "Petition/Request Withdrawn": "청원 철회",
  "Complaint/Request Withdrawn": "청원 철회",
};
export const itcStatusKo = (s: string) => STATUS_KO[s] ?? s;

/** 진행 중으로 보는 상태(화면 "진행 중 먼저") */
const OPEN = new Set(["Active", "Adequacy", "Pending", "Pre-institution", "Pending before the Commission", "Pending before the ALJ", "Before the ALJ - Internal Remand"]);
export const itcInProgress = (status: string) => OPEN.has(status);

/** 조사 번호·제목으로 조치 종류: 731 반덤핑, 701 상계관세, 201 세이프가드 */
export function itcMeasureKo(c: Pick<ItcCase, "invNo" | "title">): string {
  const s = `${c.invNo} ${c.title}`;
  const out: string[] = [];
  if (/\b731-/.test(s)) out.push("반덤핑");
  if (/\b701-/.test(s)) out.push("상계관세");
  if (/\bTA-201-|\b201-/.test(s)) out.push("세이프가드");
  return out.join("·") || "무역 구제";
}

const ORD: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8 };

/** 단계 한국어: "6차 재검토", "최종 조사", "예비 조사", "재검토"(번호 없는 첫 재검토는 "1차 재검토") */
export function itcPhaseKo(c: Pick<ItcCase, "phase" | "title">): string {
  if (c.phase === "Review") {
    const n = Number(c.title.match(/\(Review\s+(\d+)\)/i)?.[1] ?? "") || ORD[c.title.match(/\((First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth)\s+Review\)/i)?.[1]?.toLowerCase() ?? ""] || (/\(Review\)/i.test(c.title) ? 1 : 0);
    return n ? `${n}차 재검토` : "재검토";
  }
  const map: Record<string, string> = { Preliminary: "예비 조사", Final: "최종 조사", Remand: "환송 재조사", Litigation: "소송", Rescission: "취소 검토", Modification: "변경 검토" };
  return map[c.phase] ?? c.phase;
}

/** "과망간산칼륨 중국산 반덤핑 6차 재검토" (품목 이름은 부르는 쪽이 넘긴다) */
export function itcCaseKo(c: Pick<ItcCase, "invNo" | "title" | "phase" | "countries">, itemNames: string[]): string {
  const countries = c.countries.length ? `${c.countries.map(itcCountryKo).join("·")}산 ` : "";
  return `${itemNames.join("·") || "품목"} ${countries}${itcMeasureKo(c)} ${itcPhaseKo(c)}`.replace(/\s+/g, " ").trim();
}

/** 품목 상세 한 줄: "과망간산칼륨 중국산 반덤핑 6차 재검토 진행 중(2026-11-02~)" / "… 완료(2023-02-08 결정)" */
export function itcLine(c: Pick<ItcCase, "invNo" | "title" | "phase" | "countries" | "status" | "startOn" | "voteOn" | "determinationOn">, itemNames: string[], today: string): string {
  const base = itcCaseKo(c, itemNames);
  if (itcInProgress(c.status)) {
    const sched = c.determinationOn && c.determinationOn >= today ? `, 결정 예정 ${c.determinationOn}` : c.voteOn && c.voteOn >= today ? `, 표결 예정 ${c.voteOn}` : "";
    return `${base} 진행 중(${c.startOn ?? ""}~${sched})`;
  }
  const end = c.determinationOn ?? c.voteOn;
  return `${base} ${itcStatusKo(c.status)}${end ? `(${end} 결정)` : ""}`;
}

/** 사건 안에서 최신 조사를 고르는 열쇠: 진행 중 먼저, 그다음 시작·결정일, 조사 ID */
export function itcLatestKey(c: Pick<ItcCase, "status" | "startOn" | "determinationOn" | "voteOn" | "investigationId">): string {
  const d = [c.startOn, c.determinationOn, c.voteOn].filter(Boolean).sort().pop() ?? "";
  return `${itcInProgress(c.status) ? 1 : 0}|${d}|${String(c.investigationId).padStart(9, "0")}`;
}

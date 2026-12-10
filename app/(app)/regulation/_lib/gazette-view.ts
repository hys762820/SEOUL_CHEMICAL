// 전자관보 공고(2026-12-05, 37단계) 화면·메일이 같이 쓰는 이름과 글자. 서버·브라우저 어디서나 쓸 수 있다(DB 없음).
// 제목은 원문 그대로 보여 주고, 아래 짧은 이름(gazetteShortLabel)은 품목 상세 한 줄에만 쓴다.

import { LAW_WATCH } from "./law-watch";
import { GAZETTE_BROAD_FIELD } from "./chem-broad";

export const GAZETTE_TABLE = "regulation_gazette_notices";
/** 매일 확인 실행 기록 출처(collection_runs) */
export const GAZETTE_RUN_SOURCE = "regulation-gazette";
/** 변경 내역 법령 줄의 field: 가 = 우리 품목 무역위원회·덤핑 공고(메일도), 나 = 감시 법령 정정 공고(변경 내역만) */
export const GAZETTE_AD_FIELD = "관보 무역위원회·덤핑 공고";
export const GAZETTE_CORRECTION_FIELD = "관보 정정 공고";
/** 84단계: 제목에 매점매석·긴급수급조정·석유화학제품 원료등이 든 공고(품목 이름이 없어도, 메일 1번 칸) */
export const GAZETTE_SUPPLY_FIELD = "관보 매점매석·긴급수급조정 공고";
export const GAZETTE_SUPPLY_TITLE = /매점매석|긴급수급조정|석유화학제품\s*원료\s*등/;

/** 58단계: 우리 품목이 아닌 화학 원료 무역위원회·덤핑 공고(화학 전반, chem-broad.ts) */
export { GAZETTE_BROAD_FIELD };
export const isGazetteField = (field: string) =>
  field === GAZETTE_AD_FIELD || field === GAZETTE_CORRECTION_FIELD || field === GAZETTE_BROAD_FIELD || field === GAZETTE_SUPPLY_FIELD;

const nospace = (s: string) => s.replace(/\s+/g, "");
/** 감시 법령 이름(긴 것부터: "… 시행규칙"이 "…"보다 먼저 걸리게) */
const WATCH_NAMES = [...new Set(LAW_WATCH.map((w) => w.name))].sort((a, b) => b.length - a.length);

/** 제목에 든 감시 법령 이름(띄어쓰기 무시). 이름 바로 뒤가 "제N조"(다른 규정의 근거 조문, 예 「관세법 제69조에 따른 …」)면 아님 */
export function gazetteLawName(title: string): string | null {
  const t = nospace(title);
  for (const name of WATCH_NAMES) {
    const k = nospace(name);
    let i = t.indexOf(k);
    while (i >= 0) {
      if (!/^제\d/.test(t.slice(i + k.length))) return name;
      i = t.indexOf(k, i + 1);
    }
  }
  return null;
}

/** 화면에 보여 줄 관보 공고 한 줄 */
export type GazetteNoticeView = { id: number; title: string; publishedOn: string; institution: string; url: string; itemNos: number[] };

/** 품목 상세 한 줄의 짧은 이름: 제목 원문에 든 말 그대로 고른다(우리가 요약하지 않음) */
export function gazetteShortLabel(title: string): string {
  if (/조사개시/.test(title)) return "조사개시결정";
  if (/공청회/.test(title)) return "공청회 개최";
  if (/예비판정/.test(title)) return "예비판정";
  if (/최종판정/.test(title)) return "최종판정";
  if (/재심/.test(title)) return "재심사";
  if (/행정예고|입법예고/.test(title)) return "예고";
  if (/부과/.test(title)) return "덤핑방지관세 부과";
  return "무역위원회 공고";
}

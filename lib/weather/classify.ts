// 수신처 자동 분류: 아파트(apt) / 관공서·공공기관(gov) / 기타(etc).
// 판단 순서는 팀이 정한 규칙(수신처 프롬프트 4단계)을 위에서부터 적용하고, 처음 맞는 규칙을 쓴다.
// 특징 목록은 공식 목록(docs/ref)에서 센 결과다(docs/ref/naming-patterns.md, ref-names.ts 자동 생성).
// ref-names.ts 가 커서(약 1.4MB) 서버 코드와 가져오기 스크립트에서만 import 한다(화면 코드에서 쓰지 않음).
import { APT_END, APT_NAMES, APT_WORD, GOV_CONTAINS, GOV_END, GOV_NAMES, GOV_WORD } from "./data/ref-names";
import { core, pattern } from "./name-norm";

export type RecipientType = "apt" | "gov" | "etc";
export const TYPE_NAME: Record<RecipientType, string> = { apt: "아파트", gov: "관공서·공공기관", etc: "기타" };

export type Classification = {
  type: RecipientType;
  /** 맞은 규칙 번호 1~7 */
  rule: number;
  /** 맞은 낱말·이름 */
  hit: string;
  /** 화면·엑셀에 보이는 판단 근거. 예) "규칙 1 · '공단'" */
  reason: string;
  /** 규칙 7(아무 규칙에도 안 맞음): '분류 확인' 배지 */
  needsCheck: boolean;
};

/** 규칙 3에 팀이 예로 정한 관공서 낱말 (공식 목록에는 '화성시'처럼 '청' 없이 올라 있어 따로 둔다) */
export const TEAM_GOV_WORDS = ["시청", "군청", "구청", "도청", "면사무소", "읍사무소", "행정복지센터", "주민센터", "소방서", "119안전센터", "안전센터", "경찰서", "교육청", "여단", "사단", "부대"];
/** 규칙 6: 회사·상점 특징 (팀이 정한 목록) */
export const ETC_WORDS = ["주식회사", "(주)", "㈜", "상사", "딜러", "철물", "건재", "물류", "산업", "교회", "상가"];

const APT_SET = new Set(APT_NAMES);
const GOV_SET = new Set(GOV_NAMES);
// 긴 것부터 비교해야 근거에 더 구체적인 말이 나온다
const byLen = (a: string[]) => [...a].sort((x, y) => y.length - x.length);
const GOV_CONTAINS_L = byLen(GOV_CONTAINS);
// 공식 목록 특징 중 팀이 회사 특징(규칙 6)으로 정한 말이 든 것은 쓰지 않는다 (예: 공공기관 이름의 '주식회사')
const ETC_BARE = ETC_WORDS.map((w) => w.replace(/[()]/g, "")).filter((w) => w.length >= 2);
const notEtc = (f: string) => !ETC_BARE.some((w) => f.includes(w) || (f.length >= 3 && w.includes(f)));
const GOV_END_L = byLen(GOV_END.filter(notEtc));
const GOV_WORD_L = byLen(GOV_WORD.filter(notEtc));
const TEAM_GOV_L = byLen(TEAM_GOV_WORDS);
const APT_END_L = byLen(APT_END);
const APT_WORD_L = byLen(APT_WORD);

const out = (type: RecipientType, rule: number, hit: string, what: string): Classification => ({
  type,
  rule,
  hit,
  reason: rule === 7 ? "규칙 7 · 맞는 규칙 없음" : `규칙 ${rule} · ${what} '${hit}'`,
  needsCheck: rule === 7,
});

/**
 * 이름(과 주소)으로 수신처 유형을 정한다.
 * 주소는 지금 판단에 쓰지 않는다(규칙 4는 주소가 비어 있어도 적용). 나중 규칙을 위해 받아 둔다.
 */
export function classifyRecipient(name: string, address?: string | null): Classification {
  void address;
  const raw = (name ?? "").replace(/\s+/g, "");
  const c = core(name ?? "");
  const p = pattern(c);

  // 1. '공단'이 있으면 관공서·공공기관 ('관리소' 등이 함께 있어도 공단 우선 — 팀 결정)
  if (raw.includes("공단")) return out("gov", 1, "공단", "낱말");

  // 4 (먼저 봄). '입주자대표회(의)'는 공동주택에만 있으므로 아파트 — 관공서 규칙(2·3)보다 먼저 본다 (팀 결정 2026-12-01)
  if (raw.includes("입주자대표회")) return out("apt", 4, "입주자대표회", "낱말");

  // 2. 관공서·공공기관 공식 목록의 기관명과 일치하거나 기관명을 포함
  if (c && GOV_SET.has(c)) return out("gov", 2, c, "기관명 일치");
  const inc = c ? GOV_CONTAINS_L.find((g) => c.includes(g)) : undefined;
  if (inc) return out("gov", 2, inc, "기관명 포함");

  // 3. 관공서·공공기관 특징 (공식 목록에서 관공서 쪽이 뚜렷하게 많은 끝말·낱말 + 팀 예시)
  const ge = c ? GOV_END_L.find((e) => p.endsWith(e)) : undefined;
  if (ge) return out("gov", 3, "~" + ge, "끝말");
  // 공식 목록 낱말은 관리 주체 말을 뺀 이름으로 본다('관리사무소'의 '사무소'에 걸리지 않게). 팀 예시는 원래 이름으로 본다.
  const gw = (c && GOV_WORD_L.find((w) => c.includes(w))) || TEAM_GOV_L.find((w) => raw.includes(w));
  if (gw) return out("gov", 3, gw, "낱말");

  // 4. '단지' 또는 '아파트'
  const aw = ["단지", "아파트"].find((w) => raw.includes(w));
  if (aw) return out("apt", 4, aw, "낱말");

  // 5. K-apt 단지명 일치 또는 아파트 특징
  if (c && APT_SET.has(c)) return out("apt", 5, c, "K-apt 단지명 일치");
  const ae = c ? APT_END_L.find((e) => p.endsWith(e)) : undefined;
  if (ae) return out("apt", 5, "~" + ae, "끝말");
  const awd = c ? APT_WORD_L.find((w) => c.includes(w)) : undefined;
  if (awd) return out("apt", 5, awd, "낱말");

  // 6. 회사·상점 특징
  const ew = ETC_WORDS.find((w) => raw.includes(w));
  if (ew) return out("etc", 6, ew, "낱말");

  // 7. 아무 규칙에도 맞지 않음
  return out("etc", 7, "", "");
}

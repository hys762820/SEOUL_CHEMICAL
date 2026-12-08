// "화학 전반"(2026-12-08, 57·58단계 담당자 결정): 우리 품목 이름·CAS·HS 가 없어도 화학제품 전반(무역구제·수출입 통제·위험물·화학물질 규제)에
// 해당하는 줄은 버리지 않고 "관련 품목 없음"(item_nos 빈 값)으로 남긴다. 표 구조는 그대로(migration 없음).
// 품목을 화면에서 더하면 이 줄들을 새 품목 이름·HS 로 다시 맞춘다(overseas-screen.ts rematchBroadDocs, 요청 없음).
//
// 판단(제목만, 출처 공통):
// 1. 무역구제·통제·위험물 단어(BROAD_RULE_WORDS)가 있어야 한다.
// 2. 의약품은 뺀다.
// 3. HS 가 있으면 류로: 28~38류(31 비료 포함) = 화학, 39류 = 원료(수지·폴리머)만 화학, 그 밖 = 비화학.
//    HS 는 6~10자리 숫자이거나 "HS·Chapter·heading·tariff item" 뒤 숫자만 읽는다(제품 등급 "1500"·연도·조사 번호는 아님).
// 4. HS 가 없으면 제목 단어로: 광물·연료(25·27류: 석고·운모·코크스 등) 뺌, 비화학 제품(금속 제품·종이·유리·섬유·기계 등) 뺌,
//    플라스틱은 원료(레진·폴리머)만 남기고 필름·시트·테이프·상자 같은 제품은 뺌, 화학명(산·염·-ate·-ide·약어 등)이면 남김,
//    어느 것도 아니면 "품목 판단 불가"로 뺀다(품목을 더하면 재매칭으로 걸릴 수 있음).
// 출처별 기존 규제 단어(eu-cellar TITLE_RULE_PATTERNS, 인도 관보 egazetteRuleWords, 중국 본문 단어, KOTRA 단어)는 그대로 두고,
// 이 파일은 "우리 품목이 없을 때 남길지"만 정한다.

import { viTitleHas } from "../_adapters/overseas/common";

/** 화면·메일 딱지 */
export const BROAD_LABEL = "화학 전반";

export type BroadJudge = { keep: boolean; why: string; words: string[] };

/** 무역구제·통제·위험물 단어(영어 제목) */
export const BROAD_RULE_WORDS: readonly [string, RegExp][] = [
  ["반덤핑", /anti[-\s]?dumping|\bADD\b|\bdumping\b/i],
  ["상계관세", /countervail|\bCVD\b|anti[-\s]?subsid/i],
  ["세이프가드", /safeguard|quantitative restriction/i],
  ["일몰 재심", /sunset|\bSSR\b|expiry review/i],
  ["잠정 부과", /provisional assessment/i],
  ["품질관리명령", /quality control order|\bQCOs?\b/i],
  ["이중용도", /dual[-\s]?use|\bSCOMET\b/i],
  ["전구물질", /precursor/i],
  ["위험물", /hazardous|dangerous goods|explosive/i],
  ["화학물질", /\bchemicals?\b/i],
  ["농약", /insecticide|pesticide/i],
  ["비료", /fertili[sz]er/i],
];

const PHARMA = /pharmaceut|\bdrugs?\b|tablets?\b|capsules?\b|vitamin|antibiotic|ibuprofen|paracetamol|acetaminophen|amoxicillin|aspirin|heparin|ciprofloxacin|sulfamethox|penicillin|cephal|medicament|medicine/i;
const MINERAL = /gypsum|\bmica\b|\bcoke\b|\bcoal\b|natural gas|bitumen|\bcement\b|clinker|graphite electrode/i;
const NON_CHEM =
  /axles?|trailers?|fuel tank|forklifts?|elevator|\blift\b|\btools?\b|\bcovers?\b|\blens\b|gloves?|flat rolled|cookware|utensils|\bcans\b|\bsacks?\b|\bmobile\b|\bTTG\b|tempered glass|candles?|alumin(i)?um(?!\s+(oxide|sulph|sulf|chlor|hydrox|fluor|nitr|phosph))|steel|\biron\b|stainless|copper|\bzinc\b|\btin\b|nickel|paper|paperboard|\bboard\b|glass|textile|yarn|fib(re|er)|fabric|\btyres?\b|\btire|solar|photovoltaic|\bcells?\b|\bmodules?\b|\bwire|\brods?\b|\bpipes?\b|\btubes?\b|\bfoil|machin|equipment|vehicle|\btoys?\b|furniture|ceramic|\btiles?\b|plywood|\bwood|lumber|footwear|\bbattery|electric|electronic|\blamps?\b|cable|\bbolts?\b|fasteners?|valves?|bearings?|wheels?|\bsugar\b|\brice\b|wheat|pulses|apple|almond|cashew|honey|shrimp|\bfish|garment|cloth|leather|cotton|\bsilk\b|jute|\bwool/i;
/** 39류: 원료(수지·폴리머)는 남기고, 제품(필름·시트·테이프·상자 등)은 뺀다 */
const PLASTIC = /\bPVC\b|CPVC|\bPET\b|polyeth|polyprop|polyester|polystyrene|polycarbonate|polytetrafluoro|\bPTFE\b|resins?\b|polymers?\b|plastic|epoxy|silicone/i;
const PLASTIC_PRODUCT = /\bfilms?\b|\bsheets?\b|\bstrips?\b|\btapes?\b|\bboxes\b|\bbags?\b|\bsacks?\b|\bcontainers?\b|\bnets?\b|\bfoam\b|\barticles?\b/i;
const CHEM_WORD =
  /\b(TDI|MDI|PTA|MEG|DOP|DOTP|LAB|MEK|MIBK|IPA|ECH|TDQ|MIPA|DASDA|4ADPA|OTBN|HFC|UV ?\d{3,4})\b|silica|antioxidant|caprolactam|refrigerant|stabili[sz]er|accelerator|intermediate|\bacids?\b|\b\w{3,}(ate|ide|ite|ine|ene|ol|one|ane|yl|ium|ates|ides|ines|enes)\b|chemical|\bsoda\b|caustic|acryl|glycol|phenol|alcohol|pigment|\bdyes?\b|carbon black|titanium dioxide|fertili[sz]er|urea|phosph|sulph|sulf|chlor|ammoni|nitr|oxide|explosive|insecticide|pesticide|herbicide|fungicide|surfactant|solvent|plasticizer|catalyst/i;
/** 화학명 끝말처럼 보이지만 화학명이 아닌 말 */
const NOT_CHEM_SUFFIX =
  /\b(machines?|engine|turbine|lines?|online|guidelines?|routine|timeline|medicine|vaccine|cuisine|marine|mines?|wine|airline|pipeline|done|none|alone|phone|zone|stone|bone|tone|one|tiles?|textiles?|vehicle|article|side|wide|guide|provide|outside|inside|decide|date|states?|rates?|updates?|estate|private|climate|corporate|immediate|appropriate|separate|certificate|duplicate|template|ultimate|create|late|plates?|gate|debate|mandate|candidate|delegate|aggregate|estimate|associate|initiate|terminate|investigate|role|whole|sole|control|protocol|patrol|school|wool|pool|tools?|steel|level|panel|fuel|diesel|vessel|label|model|hotel|travel|parcel|examine|determine|online|discipline|define|combine|baseline|deadline|headline)\b/gi;
/** 부서 이름은 화학 단어로 세지 않는다(인도 Department of Chemicals and Petrochemicals) */
const DEPT_NAME = /(Department|Ministry) of Chemicals( and Petrochemicals| & Fertili[sz]ers)?/gi;

/** 제목의 HS 류(2자리). 6~10자리 숫자 또는 HS·Chapter·heading·tariff item 뒤 숫자만 */
export function hsChaptersInTitle(title: string): number[] {
  const out: number[] = [];
  for (const m of title.matchAll(/(?:\bHS|chapter|heading|tariff item|\bCTH|\bCTI)\s*(?:no\.?\s*)?(\d{2,4})/gi)) out.push(Number(m[1].slice(0, 2)));
  for (const m of title.matchAll(/(?<![\d-])(\d{4})[.\s]?(\d{2})(?:[.\s]?(\d{2}))?(?![\d-])/g)) {
    const ch = Number(m[1].slice(0, 2));
    if (ch >= 1 && ch <= 97) out.push(ch);
  }
  return out;
}

/** 제품 이름만으로 화학인지(무역구제 단어 확인 없이). 미국 무역위원회처럼 품목군이 이미 화학인 출처는 needRuleWord=false */
export function broadJudge(title0: string, opts: { needRuleWord?: boolean } = {}): BroadJudge {
  const title = title0.replace(DEPT_NAME, " ");
  const words = BROAD_RULE_WORDS.filter(([, re]) => re.test(title)).map(([k]) => k);
  if ((opts.needRuleWord ?? true) && !words.length) return { keep: false, why: "규제 단어 없음", words };
  if (PHARMA.test(title)) return { keep: false, why: "의약", words };
  const chs = hsChaptersInTitle(title);
  if (chs.length) {
    if (chs.some((c) => c >= 28 && c <= 38)) return { keep: true, why: `HS ${chs[0]}류`, words };
    if (chs.includes(39)) return PLASTIC_PRODUCT.test(title) ? { keep: false, why: "플라스틱 제품", words } : { keep: true, why: "HS 39류 원료", words };
    return { keep: false, why: `비화학 HS ${chs[0]}류`, words };
  }
  if (MINERAL.test(title)) return { keep: false, why: "광물·연료", words };
  if (NON_CHEM.test(title)) return { keep: false, why: "비화학 제품", words };
  if (PLASTIC.test(title) && !/oleoresin/i.test(title)) {
    return PLASTIC_PRODUCT.test(title) ? { keep: false, why: "플라스틱 제품", words } : { keep: true, why: "39류 원료", words };
  }
  if (CHEM_WORD.test(title.replace(NOT_CHEM_SUFFIX, " "))) return { keep: true, why: "화학 품목", words };
  if (words.some((w) => ["화학물질", "위험물", "전구물질", "농약", "비료", "이중용도"].includes(w))) return { keep: true, why: "화학 규제", words };
  return { keep: false, why: "품목 판단 불가", words };
}

// ---- 한국어 제목(전자관보 무역위원회·덤핑 공고). 무역구제 단어는 부르는 쪽(gazette.ts)이 이미 확인한다 ----
const KO_NON_CHEM = /강관|강판|봉강|형강|철강|동관|압연|섬유|연신사|필름|시트|플레이트|합판|타일|유리|알루미늄|판지|종이|타이어|기계|부품|공구/;
const KO_RAW39 = /수지|폴리\(?에틸렌|폴리프로필렌|폴리스티렌|폴리카보네이트/;
const KO_CHEM = /산\s|산의|산에|산\)|산$|나트륨|칼륨|암모늄|칼슘|마그네슘|에틸|메틸|부틸|프로필|아크릴|페놀|글리콜|염화|황산|질산|인산|탄산|규산|초산|화학|비료|농약|아민|알코올|케톤/;
const KO_PHARMA = /의약|약품|정제|캡슐|비타민/;

export function broadJudgeKo(title: string): BroadJudge {
  if (KO_PHARMA.test(title)) return { keep: false, why: "의약", words: [] };
  if (KO_NON_CHEM.test(title)) return { keep: false, why: "비화학 제품", words: [] };
  if (KO_RAW39.test(title)) return { keep: true, why: "39류 원료", words: [] };
  if (KO_CHEM.test(title)) return { keep: true, why: "화학 품목", words: [] };
  return { keep: false, why: "품목 판단 불가", words: [] };
}

/**
 * 베트남어 제목(2026-12-08, 63단계 베트남 정부 전자관보 vn-congbao): 화학 전반 단어 작은 묶음(담당자 승인 목록).
 * 성조·표시를 무시하고 단어 단위로 본다(viTitleHas: "urê" 는 "Sinosure" 에 걸리지 않음). 의약(dược phẩm 등)은 뺀다(58단계 규칙 2).
 * 우리 품목 이름·HS 가 걸린 문서는 품목 줄이라 이 판단을 쓰지 않는다(vn-congbao.ts).
 */
export const BROAD_VI_WORDS: readonly [string, string][] = [
  ["hóa chất", "화학물질"],
  ["tiền chất", "전구물질"],
  ["phân bón", "비료"],
  ["chất độc", "독성물질"],
  ["axit", "산"],
  ["natri", "나트륨"],
  ["kali", "칼륨"],
  ["amoni", "암모늄"],
  ["phốt phát", "인산염"],
  ["urê", "요소"],
];
const VI_PHARMA = ["dược phẩm", "thuốc chữa bệnh", "thuốc thú y", "vắc xin"];

export function broadJudgeVi(title: string): BroadJudge {
  if (VI_PHARMA.some((w) => viTitleHas(title, w))) return { keep: false, why: "의약", words: [] };
  const words = BROAD_VI_WORDS.filter(([w]) => viTitleHas(title, w)).map(([w]) => w);
  return words.length ? { keep: true, why: "베트남어 화학 단어", words } : { keep: false, why: "품목 판단 불가", words: [] };
}

/** 품목군·목록 자체가 화학인 출처(미국 무역위원회 품목군 CH, 인도 화학석유화학부 QCO 목록): 이 까닭이면 뺀다 */
const DROP_IN_CHEM_LIST = new Set(["의약", "비화학 제품", "플라스틱 제품", "광물·연료"]);

/** 미국 무역위원회 품목군 CH 조사: 조사 번호 앞 품목 이름으로 의약·비화학·플라스틱 제품·광물만 뺀다 */
export function broadKeepItcChemical(fullTitle: string): BroadJudge {
  const name = fullTitle.split(";")[0].split(/,? Inv/)[0];
  const j = broadJudge(name, { needRuleWord: false });
  return { ...j, keep: !DROP_IN_CHEM_LIST.has(j.why) };
}

/** 인도 화학석유화학부 QCO 목록: 목록이 화학이라 판단 불가도 남기되, QCO·BIS 고시인 줄만(판사 임기 같은 줄은 뺌) */
export function broadKeepIndiaChemList(title: string): BroadJudge {
  const j = broadJudge(`QCO ${title}`, { needRuleWord: false });
  // 화학품 여러 개를 묶은 고시("Lauric Acid, Acid Oil, … Rice Bran Fatty Acids", "Acrylonitrile, Maleic Anhydride, …"):
  // 화학명이 둘 이상이면 비화학 단어(rice·coke 등)가 섞여도 남긴다
  if (!j.keep && chemNameCount(title) >= 2) return { ...j, keep: true, why: "화학 품목 여럿" };
  if (DROP_IN_CHEM_LIST.has(j.why)) return { ...j, keep: false };
  if (j.why === "품목 판단 불가") return { ...j, keep: /quality control|\bQCOs?\b|\bBIS\b|\border\b|mandatory/i.test(title) };
  return { ...j, keep: true };
}

/** 제목 안 화학명 개수(산·무수물·공중합체·-ate·-ide·-ine·-ene 등, 단어 경계). 여러 화학품을 묶은 고시 판단용 */
export function chemNameCount(title: string): number {
  const re = /\bacids?\b|anhydride|copolymers?|\b\w{4,}(ate|ide|ine|ene|ol|ile)s?\b/gi;
  return (title.replace(NOT_CHEM_SUFFIX, " ").match(re) ?? []).length;
}

// ---- 변경 내역(regulation_changes)의 화학 전반 줄: field 로 구분(표 구조 그대로). 카드 숫자에 넣지 않고 메일은 묶음마다 5줄까지 ----
/** 전자관보 무역위원회·덤핑 공고 중 우리 품목이 아닌 화학 원료 공고 */
export const GAZETTE_BROAD_FIELD = "관보 무역위원회·덤핑 공고(화학 전반)";
/** 유해화학물질 지정 고시 판이 바뀔 때 "새로 지정 N종 · 해제 N종" 한 줄(우리 품목 줄은 따로) */
export const DESIGNATION_BROAD_FIELD = "지정 고시 새 판(화학 전반)";
export const BROAD_CHANGE_FIELDS: readonly string[] = [GAZETTE_BROAD_FIELD, DESIGNATION_BROAD_FIELD];
/** 변경 내역 줄이 화학 전반인지(이력 앞머리 "[과거 이력] " 포함) */
export function isBroadChangeField(field: string): boolean {
  return BROAD_CHANGE_FIELDS.includes(field.replace(/^\[과거 이력\] /, ""));
}

/**
 * 화면·카드·메일에서 화학 전반 줄을 빼는 PostgREST 값(58단계 방향 바꿈: 화학 전반은 DB 에만, 품목을 더해 재매칭되면 그때부터 보임).
 * 해외 문서·미국 조사·관보 표의 화학 전반 줄은 matched_terms 에 BROAD_LABEL 이 들어 있다(기존 규제 단어 줄과 구분). 쓰는 법: .not("matched_terms", "cs", BROAD_TERMS_CS)
 */
export const BROAD_TERMS_CS = `{"${BROAD_LABEL}"}`;
/** 메모리에서 같은 판단 */
export function isBroadTerms(terms: readonly string[] | null | undefined): boolean {
  return (terms ?? []).includes(BROAD_LABEL);
}

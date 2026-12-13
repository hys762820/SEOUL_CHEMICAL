// 해외 규제 검색에 쓰는 품목 외국어 이름 (품목 번호 → 언어별 이름과 근거).
// items.ts 는 고치지 않고 이 파일에 따로 둔다. 이름은 지어내지 않는다.
// 근거: Wikidata(라이선스 CC0)에서 CAS 번호(속성 P231)로 찾은 항목 하나의 이름표(label).
//   2026-12-02 한 번만 조회(api.php: haswbstatement:P231=<CAS> 검색 28번 + wbgetentities 1번(Q번호 30개를 | 로 묶음) = 29번, 44.1초).
//   Wikimedia 규칙: User-Agent "regulation-monitor/1.0 (<팀 저장소 주소>)", 모든 요청에 maxlag=5, 한 번에 하나씩 1초 간격,
//   maxlag·429 오류면 Retry-After 만큼 기다렸다 다시. 실행 때 자동으로 찾지 않는다.
//   - 같은 CAS에 Wikidata 항목이 여러 개면 모든 언어를 비운다(26. CMC, 27. 포도당).
//     2026-12-09(86단계): 두 품목의 영어만 담당자가 정한 이름으로 채웠다(CMC "sodium carboxymethyl cellulose"·"carboxymethyl cellulose", 포도당 "glucose"·"dextrose").
//   - 그 언어 이름표가 없으면 빈 글자. 빈 글자인 언어의 사이트에서는 그 품목을 건너뛴다.
//   - 중국어는 간체(zh-hans) → zh-cn → zh 순으로 있는 것.
//   - 영어는 한국환경공단 화학물질 정보 API 영문명(sbstnNmEng)과 맞춰 본 결과를 enCheck 에 적는다(이름은 Wikidata 그대로).
//     다른 6종(4·11·23·24·25·28)은 환경공단 영문명도 enAlt 에 넣어 함께 검색한다(2026-12-02 결정).
//   - 2. 요소 중국어는 Wikidata 별칭 '尿素'(이름표 '脲'은 쓰지 않음, 2026-12-02 결정).
// 베트남어는 Wikidata 이름표에 더해 VI_ALT(옛 표기·국제 표기)도 함께 검색한다(2026-12-04, 아래 VI_ALT 설명).
// 추가 품목(regulation_custom_items)은 이 파일이 아니라 품목을 더할 때 Wikidata 에서 자동으로 찾아 DB 에 저장한 이름을 쓴다
// (2026-12-04, 23단계: overseas-name-lookup.ts, itemOverseasTerms). 못 찾으면 이름 검색에서 빠지고 미국·영국만 CAS(미국은 HS)로 찾는다.

import { foldVi } from "../_adapters/overseas/common";
import type { CustomOverseasNames } from "./item-list";

export type OverseasLang = "en" | "zh" | "ja" | "vi" | "de" | "sv";

export type OverseasNames = {
  en: string;
  zh: string;
  ja: string;
  vi: string;
  de: string;
  sv: string;
  source: string; // 근거 (Wikidata Q번호, 조회일)
  enCheck: string; // 한국환경공단 영문명과 맞춰 본 결과
  enAlt?: readonly string[]; // 영어 이름이 다를 때 함께 검색하는 한국환경공단 영문명(; 로 나뉜 것은 하나씩)
  enAltSource?: string; // enAlt 근거
};

export const OVERSEAS_NAMES_CHECKED_ON = "2026-12-02";

/**
 * 사이트별로 품목 이름을 검색에 쓰지 않는 품목(그 사이트에서는 CAS·HS만으로 찾는다).
 * 미국 2. 요소·3. 제설용소금: 이름("urea", "sodium chloride")이 요소수 배기가스·주사제 같은 다른 맥락 문서에 걸려 뺀다(2026-12-02 담당자 결정).
 */
export const NAME_SEARCH_OFF: Readonly<Partial<Record<string, readonly number[]>>> = {
  "us-fr": [2, 3],
};

/**
 * 본문까지 찾는 사이트에서 "제목의 이름 또는 본문의 CAS"로만 맞추는 품목(2026-12-09 86단계 담당자 결정).
 * 26. CMC·27. 포도당의 영어 이름("carboxymethyl cellulose", "glucose"·"dextrose")은 본문에서 원료·제외 문구·생리 설명으로 흔히 나와
 * (2026 올해 이력 22건 중 직접 관련 0) 이 두 사이트에서는 요청을 둘로 나눈다: CAS(items.ts, 9004-32-4·50-99-7) 하나로 1번 → 본문에 있으면 남김,
 * 이름으로 1번 → 제목에 그 이름이 있을 때만 남김. HS 코드 검색(미국 "1702.30")은 이 품목들에는 쓰지 않는다. 다른 품목·다른 사이트는 그대로.
 */
export const TITLE_NAME_OR_CAS: Readonly<Partial<Record<string, readonly number[]>>> = {
  "us-fr": [26, 27],
  "uk-leg": [26, 27],
  // 2026-12-10(88단계) 담당자 결정: 일본 e-Gov 도 같게(CAS 검색이 없어 이름으로 1번 → 제목에 일본어 이름이 있을 때만). 본문 언급(조직 규칙·검사 항목 등)은 뺀다
  "jp-egov": [26, 27],
};

export const OVERSEAS_NAMES: Readonly<Record<number, OverseasNames>> = {
  1: { // 염화칼슘
    en: "calcium chloride", zh: "氯化钙", ja: "塩化カルシウム", vi: "calci chloride", de: "Calciumchlorid", sv: "kalciumklorid",
    source: "Wikidata Q208451 (CAS 10043-52-4, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Calcium Chloride\"",
  },
  2: { // 요소
    en: "urea", zh: "尿素", ja: "尿素", vi: "urê", de: "Harnstoff", sv: "urea",
    source: "Wikidata Q48318 (CAS 57-13-6, 2026-12-02), 중국어는 zh 별칭(aliases) '尿素'(2026-12-02 별칭 1번 조회). 이름표 '脲'은 한 글자라 다른 물질 제목에도 걸려 쓰지 않음",
    enCheck: "같음: 한국환경공단 \"Urea\"",
    // 70단계(2026-12-08 담당자 결정): HS 표준품명 영어 "Urea Solution"(69단계 별칭 후보). "urea" 를 단어로 품고 있어 검색 요청은 늘리지 않는다(itemQueries)
    enAlt: ["urea solution"], enAltSource: "HS 표준품명 영어(Urea Solution), 2026-12-08 70단계",
  },
  3: { // 제설용소금
    en: "sodium chloride", zh: "氯化钠", ja: "塩化ナトリウム", vi: "natri chloride", de: "Natriumchlorid", sv: "natriumklorid",
    source: "Wikidata Q2314 (CAS 7647-14-5, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium chloride\"",
  },
  4: { // 인산
    en: "phosphoric acid", zh: "磷酸", ja: "リン酸", vi: "Axit phôtphoric", de: "Phosphorsäure", sv: "fosforsyra",
    source: "Wikidata Q184782 (CAS 7664-38-2, 2026-12-02)",
    enCheck: "다름: 한국환경공단 \"Orthophosphoric acid\"",
    enAlt: ["Orthophosphoric acid"], enAltSource: "한국환경공단 화학물질 정보 API 영문명(sbstnNmEng), 2026-12-02",
  },
  5: { // 가성소다
    en: "sodium hydroxide", zh: "氢氧化钠", ja: "水酸化ナトリウム", vi: "Natri hiđroxit", de: "Natriumhydroxid", sv: "natriumhydroxid",
    source: "Wikidata Q102769 (CAS 1310-73-2, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium hydroxide\"",
  },
  6: { // 염화암모늄
    en: "ammonium chloride", zh: "氯化铵", ja: "塩化アンモニウム", vi: "Amoni clorua", de: "Ammoniumchlorid", sv: "ammoniumklorid",
    source: "Wikidata Q188543 (CAS 12125-02-9, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Ammonium chloride\"",
  },
  7: { // 황산암모늄
    en: "ammonium sulfate", zh: "硫酸铵", ja: "硫酸アンモニウム", vi: "Amoni sunfat", de: "Ammoniumsulfat", sv: "Ammoniumsulfat",
    source: "Wikidata Q191831 (CAS 7783-20-2, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Ammonium sulfate\"",
  },
  8: { // 소다회
    en: "sodium carbonate", zh: "碳酸钠", ja: "炭酸ナトリウム", vi: "natri carbonat", de: "Natriumcarbonat", sv: "natriumkarbonat",
    source: "Wikidata Q190227 (CAS 497-19-8, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium Carbonate\"",
  },
  9: { // 초산칼륨
    en: "potassium acetate", zh: "乙酸钾", ja: "酢酸カリウム", vi: "Kali axetat", de: "Kaliumacetat", sv: "Kaliumacetat",
    source: "Wikidata Q409199 (CAS 127-08-2, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Potassium acetate\"",
  },
  10: { // 염화마그네슘
    en: "magnesium chloride", zh: "氯化镁", ja: "塩化マグネシウム", vi: "magie clorua", de: "Magnesiumchlorid", sv: "magnesiumklorid",
    source: "Wikidata Q265414 (CAS 7786-30-3, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Magnesium chloride\"",
  },
  11: { // 중아황산소다
    en: "Sodium hydrogen sulfite", zh: "亚硫酸氢钠", ja: "亜硫酸水素ナトリウム", vi: "Natri bisunfit", de: "Natriumhydrogensulfit", sv: "Natriumvätesulfit",
    source: "Wikidata Q407891 (CAS 7631-90-5, 2026-12-02)",
    enCheck: "다름: 한국환경공단 \"Sodium hydrogensulfite\"",
    enAlt: ["Sodium hydrogensulfite"], enAltSource: "한국환경공단 화학물질 정보 API 영문명(sbstnNmEng), 2026-12-02",
  },
  12: { // 과탄산소다
    en: "sodium percarbonate", zh: "过碳酸钠", ja: "過炭酸ナトリウム", vi: "Natri percarbonat", de: "Natriumpercarbonat", sv: "Natriumperkarbonat",
    source: "Wikidata Q420070 (CAS 15630-89-4, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium percarbonate\"",
  },
  13: { // STPP
    // 일본어는 2026-12-10(88단계) 담당자 결정(Wikidata 일본어 이름표 없음). 다른 표기는 JA_ALT
    en: "sodium tripolyphosphate", zh: "三聚磷酸钠", ja: "トリポリリン酸ナトリウム", vi: "Natri tripolyphôtphat", de: "Pentanatriumtriphosphat", sv: "Natriumtrifosfat",
    source: "Wikidata Q29145 (CAS 7758-29-4, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium tripolyphosphate\"",
  },
  14: { // 글루콘산소다
    // 베트남 검색명 근거: QCVN 4-14:2010/BYT, 부록 11 (527-07-1)
    en: "sodium D-gluconate", zh: "葡萄糖酸钠", ja: "グルコン酸ナトリウム", vi: "Natri gluconat", de: "Natriumgluconat", sv: "",
    source: "Wikidata Q264552 (CAS 527-07-1, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium D-gluconate\"",
  },
  15: { // 과망간산칼륨
    en: "potassium permanganate", zh: "高锰酸钾", ja: "過マンガン酸カリウム", vi: "kali pemanganat", de: "Kaliumpermanganat", sv: "kaliumpermanganat",
    source: "Wikidata Q190865 (CAS 7722-64-7, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Potassium permanganate\"",
  },
  16: { // 과망간산소다
    en: "sodium permanganate", zh: "高锰酸钠", ja: "過マンガン酸ナトリウム", vi: "Natri pemanganat", de: "Natriumpermanganat", sv: "Natriumpermanganat",
    source: "Wikidata Q411145 (CAS 10101-50-5, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium permanganate\"",
  },
  17: { // 티오황산나트륨
    en: "sodium thiosulfate", zh: "硫代硫酸钠", ja: "チオ硫酸ナトリウム", vi: "Natri thiosunfat", de: "Natriumthiosulfat", sv: "Natriumtiosulfat",
    source: "Wikidata Q339866 (CAS 7772-98-7, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium thiosulfate\"",
  },
  18: { // 질산칼륨
    en: "potassium nitrate", zh: "硝酸钾", ja: "硝酸カリウム", vi: "kali nitrat", de: "Kaliumnitrat", sv: "kaliumnitrat",
    source: "Wikidata Q177836 (CAS 7757-79-1, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Potassium nitrate\"",
  },
  19: { // 글리세린
    enAlt: ["glycerin", "glycerine"], enAltSource: "글리세린 영문 이명",
    en: "glycerol", zh: "甘油", ja: "グリセリン", vi: "glyxêrin", de: "Glycerin", sv: "propantriol",
    source: "Wikidata Q132501 (CAS 56-81-5, 2026-12-02), 중국어는 zh-cn 이름표",
    enCheck: "같음: 한국환경공단 \"Glycerol\"",
  },
  20: { // 질산칼슘
    en: "calcium nitrate", zh: "硝酸钙", ja: "硝酸カルシウム", vi: "Canxi nitrat", de: "Calciumnitrat", sv: "kalciumnitrat",
    source: "Wikidata Q407392 (CAS 10124-37-5, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Calcium nitrate\"",
  },
  21: { // 탄산수소나트륨
    en: "sodium bicarbonate", zh: "碳酸氢钠", ja: "炭酸水素ナトリウム", vi: "natri bicacbonat", de: "Natriumhydrogencarbonat", sv: "natriumvätekarbonat",
    source: "Wikidata Q179731 (CAS 144-55-8, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Sodium Bicarbonate\"",
  },
  22: { // 개미산나트륨
    en: "sodium formate", zh: "甲酸钠", ja: "ギ酸ナトリウム", vi: "Natri format", de: "Natriumformiat", sv: "Natriumformiat",
    source: "Wikidata Q409209 (CAS 141-53-7, 2026-12-02)",
    enCheck: "같음: 한국환경공단 \"Formic acid sodium salt; Sodium formate\"",
  },
  23: { // MAP
    // 베트남 검색명 근거: QCVN 106:2025/BNNMT, MAP NH4H2PO4 (PubChem CID 24402, 7722-76-1)
    en: "monobasic ammonium phosphate", zh: "磷酸二氢铵", ja: "リン酸二水素アンモニウム", vi: "Monoamoni phosphat", de: "Ammoniumdihydrogenphosphat", sv: "",
    source: "Wikidata Q419087 (CAS 7722-76-1, 2026-12-02)",
    enCheck: "다름: 한국환경공단 \"Ammonium dihydrogenorthophosphate\"",
    enAlt: ["Ammonium dihydrogenorthophosphate", "monoammonium phosphate", "ammonium dihydrogen phosphate"], enAltSource: "한국환경공단 화학물질 정보 API 영문명(sbstnNmEng), 2026-12-02",
  },
  24: { // DAP
    en: "dibasic ammonium phosphate", zh: "磷酸氢二铵", ja: "リン酸二アンモニウム", vi: "diamoni photphat", de: "Diammoniumhydrogenphosphat", sv: "",
    source: "Wikidata Q418889 (CAS 7783-28-0, 2026-12-02)",
    enCheck: "다름: 한국환경공단 \"Diammonium hydrogenorthophosphate\"",
    enAlt: ["Diammonium hydrogenorthophosphate"], enAltSource: "한국환경공단 화학물질 정보 API 영문명(sbstnNmEng), 2026-12-02",
  },
  25: { // MKP
    en: "monobasic potassium phosphate", zh: "磷酸二氢钾", ja: "リン酸二水素カリウム", vi: "Kali đihiđrophotphat", de: "Kaliumdihydrogenphosphat", sv: "Kaliumdivätefosfat",
    source: "Wikidata Q415049 (CAS 7778-77-0, 2026-12-02)",
    enCheck: "다름: 한국환경공단 \"Phosphoric acid monopotassium salt; Potassium dihydrogen orthophosphate\"",
    enAlt: ["Phosphoric acid monopotassium salt","Potassium dihydrogen orthophosphate", "monopotassium phosphate", "potassium dihydrogen phosphate"], enAltSource: "한국환경공단 화학물질 정보 API 영문명(sbstnNmEng), 2026-12-02",
  },
  26: { // CMC
    // 영어만 2026-12-09(86단계) 담당자가 정한 이름(Wikidata 항목이 2개라 언어별로 별도 확인)
    // 일본어는 2026-12-10(88단계) 담당자 결정. 다른 표기는 JA_ALT
    // 베트남 검색명 근거: QCVN 4-21:2011/BYT (9004-32-4)
    en: "sodium carboxymethyl cellulose", zh: "", ja: "カルボキシメチルセルロースナトリウム", vi: "Natri carboxymethyl cellulose", de: "", sv: "",
    source: "비움: Wikidata 항목 2개(Q21012207, Q72515598) (CAS 9004-32-4, 2026-12-02). 영어는 2026-12-09 담당자 결정",
    enCheck: "한국환경공단 \"Cellulose, carboxymethyl ether, sodium salt\"",
    enAlt: ["carboxymethyl cellulose"], enAltSource: "2026-12-09 담당자 결정(86단계)",
  },
  27: { // 포도당
    // 영어만 2026-12-09(86단계) 담당자가 정한 이름(Wikidata 항목이 2개라 언어별로 별도 확인)
    // 일본어는 2026-12-10(88단계) 담당자 결정(예: ぶどう糖·グルコース). 다른 표기는 JA_ALT
    // 베트남 검색명 근거: nifc.gov.vn/chi-tiet-mau-chuan-chat-chuan?id=119 (50-99-7)
    en: "glucose", zh: "", ja: "ぶどう糖", vi: "Glucose", de: "", sv: "",
    source: "비움: Wikidata 항목 2개(Q37525, Q21036645) (CAS 50-99-7, 2026-12-02). 영어는 2026-12-09 담당자 결정",
    enCheck: "한국환경공단 \"D-Glucose; dextrose, glucolin, glucose\"",
    enAlt: ["dextrose"], enAltSource: "2026-12-09 담당자 결정(86단계, 한국환경공단 영문명에도 있음)",
  },
  28: { // HPMC
    // 베트남 검색명 근거: heza.gov.vn 공개 환경 자료 Magnetec 30쪽 (9004-65-3)
    en: "hypromellose", zh: "羟丙甲纤维素", ja: "ヒプロメロース", vi: "Hydroxypropyl methylcellulose", de: "Hydroxypropylmethylcellulose", sv: "hydroxipropylmetylcellulosa",
    source: "Wikidata Q423846 (CAS 9004-65-3, 2026-12-02)",
    enCheck: "다름: 한국환경공단 \"Cellulose, 2-hydroxypropyl methyl ester; Hydroxypropyl methyl cellulose\"",
    enAlt: ["Cellulose, 2-hydroxypropyl methyl ester","Hydroxypropyl methyl cellulose"], enAltSource: "한국환경공단 화학물질 정보 API 영문명(sbstnNmEng), 2026-12-02",
  },
};

/**
 * 베트남어 다른 표기(2026-12-04 담당자 결정). 베트남어 화학물질 이름은 옛 베트남식(clorua·sunfat·photphat·hiđroxit)과
 * 국제식(clorid·sulfat·phosphat·hydroxid)을 함께 쓰고, 정부 문서 제목은 둘을 섞어 쓴다
 * (예: 2026-06-30 38/2026/TT-BCT "… chất lượng Natri hydroxit …". Wikidata 이름표 "Natri hiđroxit"로는 0건, "natri hydroxit"로 2건).
 * 그래서 Wikidata 이름표(vi)에 없는 쪽 표기를 여기에 더한다. 새 이름을 지어내지 않고 같은 이름의 두 표기만 적는다.
 * 2. 요소는 영문·국제 표기 "urea"를 더한다(짧은 "urê"는 단어 단위로만 맞춘다: viTitleHas).
 * 표시(성조)만 다른 표기는 검색이 같아 넣지 않는다(검색이 표시를 무시한다). 18. 질산칼륨 "kali nitrat"는 두 표기가 같다.
 */
export const VI_ALT: Readonly<Partial<Record<number, readonly string[]>>> = {
  1: ["canxi clorua", "calci clorid"],
  2: ["urea"],
  3: ["natri clorua", "natri clorid"],
  4: ["axit photphoric", "acid phosphoric"],
  5: ["natri hydroxit", "natri hydroxid"],
  6: ["amoni clorid"],
  7: ["amoni sulfat"],
  8: ["natri cacbonat"],
  9: ["kali acetat"],
  10: ["magie clorid", "magnesi clorid"],
  11: ["natri bisulfit"],
  12: ["natri percacbonat"],
  13: ["natri tripolyphosphat"],
  15: ["kali permanganat"],
  16: ["natri permanganat"],
  17: ["natri thiosulfat"],
  19: ["glyxerin", "glycerin", "glycerol"],
  20: ["calci nitrat"],
  21: ["natri hydrocacbonat", "natri bicarbonat"],
  22: ["natri formiat"],
  24: ["diamoni phosphat"],
  25: ["kali dihydrophotphat", "kali dihydrophosphat"],
};

/**
 * 인도(in-dcpc 화학부 QCO 목록, 48단계부터 in-egazette 인도 관보도)에서만 함께 쓰는 영어 이름(2026-12-04, 25단계). 인도 QCO 목록은 업계 이름을 써서 Wikidata·한국환경공단 이름으로 안 걸리는 것만 넣는다.
 * 지어내지 않고 그 목록 제목에 실제로 나온 말만, 근거(제목·게시일)와 함께. 다른 영어 사이트(미국·영국·호주) 검색에는 쓰지 않는다.
 * - 5. 가성소다 "Caustic Soda": "This Order may be called the Bureau of Indian Standard (Caustic Soda) Order, 2018." (게시 19-03-2021, 같은 제목 2줄)
 * 넣지 않은 것: 13. STPP "Sodium Tripolyphosphate"(Wikidata 영어 이름 "sodium tripolyphosphate"로 이미 걸림),
 *   4. 인산 "Ortho Phosphoric Acid"("phosphoric acid"가 단어 단위로 이미 걸림. "Polyphosphoric Acid"는 단어가 붙어 있어 걸리지 않음).
 */
export const IN_ALT: Readonly<Partial<Record<number, readonly string[]>>> = {
  // 2. 요소 "AUS 32"(2026-12-09 86단계): 인도 표준국 Scheme-I 표 IS 17042 (Part-1):2018 "Diesel Engines – NOx Reduction Agent AUS 32",
  //    "114. Diesel Engines – NOx Reduction Agent AUS 32 (Quality Control) Order, 2024" S.O. 922(E) 2024-02-26. 요소수(요소 32.5% 수용액)
  2: ["AUS 32"],
  // 3. 제설용소금 "Common salt"(2026-12-09 86단계): Scheme-I·Upcoming 표 IS 920 "Common salt and cattle licks for animal consumption",
  //    Animal Feeds and Feed Ingredients (Quality Control) Order, 2026, S.O. 5576(E) 2026-10-12, 시행 2027-04-01. 사료용이라 관련 품목은 "확인 필요"(IN_ALT_NOTES)
  3: ["Common salt"],
  5: ["Caustic Soda"],
  // 8. 소다회 "Soda Ash"(2026-12-06 48단계): 인도 관보 "Final Finding of Soda Ash SGQR"(2026-11-07, CG-DL-E-07112026-277795)에서 확인
  8: ["Soda Ash"],
};

/**
 * 영국 정부 안내(uk-govuk, 2026-12-06 46단계)에서만 함께 쓰는 영국식 철자·흔한 이름. 45단계 시험(2026-01-01 이후, 따옴표 검색)에서
 * 기본 이름은 0건이거나 적고 이 이름으로 실제 문서가 나온 것만: 7 "ammonium sulphate" 3건(기본 "ammonium sulfate" 0건),
 * 14 "sodium gluconate" 1건(기본 "sodium D-gluconate" 0건), 23 "monoammonium phosphate" 2건·24 "diammonium phosphate" 3건(기본 0건),
 * 5 "caustic soda" 10건, 8 "soda ash" 5건. 0건이라 넣지 않은 것: 25 "monopotassium phosphate", 11 "sodium bisulphite".
 * gov.uk 은 품목마다 기본 영어 이름 첫 번째 하나 + 이 이름으로만 묻는다(overseas-check.ts itemQueries, 45단계 시험과 같은 조건).
 */
export const UK_GOVUK_ALT: Readonly<Partial<Record<number, readonly string[]>>> = {
  5: ["caustic soda"],
  7: ["ammonium sulphate"],
  8: ["soda ash"],
  14: ["sodium gluconate"],
  23: ["monoammonium phosphate"],
  24: ["diammonium phosphate"],
};

/**
 * IN_ALT 이름으로 걸린 줄의 관련 품목 (i) 설명(2026-12-09 86단계 담당자 결정). check = 관련 품목 칸을 "확인 필요"로(용도가 다름).
 * 걸린 말(matched_terms)에 이 이름이 있으면 인도 출처 어디서나 같이 쓴다.
 */
export const IN_ALT_NOTES: Readonly<Record<string, { check: boolean; note: string }>> = {
  "AUS 32": { check: false, note: "요소수(요소 32.5% 수용액)" },
  "Common salt": { check: true, note: "사료용 소금 품질관리명령, 제설용과 용도가 다름" },
};

/** 걸린 말 중 IN_ALT_NOTES 에 있는 것(대소문자 무시) */
export function inAltNotesOf(terms: readonly string[] | null | undefined): { term: string; check: boolean; note: string }[] {
  const keys = Object.keys(IN_ALT_NOTES);
  return (terms ?? []).flatMap((t) => {
    const k = keys.find((x) => x.toLowerCase() === t.toLowerCase());
    return k ? [{ term: k, ...IN_ALT_NOTES[k] }] : [];
  });
}

/** 그 사이트에서만 더 쓰는 검색어(인도 IN_ALT: 화학부 QCO 목록·인도 관보·인도 표준국 표, 영국 정부 안내 UK_GOVUK_ALT) */
export function siteExtraTerms(source: string, itemNo: number): readonly string[] {
  if (source === "in-dcpc" || source === "in-egazette" || source === "in-bis") return IN_ALT[itemNo] ?? [];
  if (source === "uk-govuk") return UK_GOVUK_ALT[itemNo] ?? [];
  return [];
}

/** 품목 번호의 그 언어 이름. 없거나 빈 글자면 null(그 사이트에서 건너뜀). */
export function overseasName(itemNo: number, lang: OverseasLang): string | null {
  const n = OVERSEAS_NAMES[itemNo]?.[lang]?.trim();
  return n ? n : null;
}

/**
 * 품목 번호의 그 언어 검색어 전부(영어는 Wikidata 이름 + 한국환경공단 영문명, 베트남어는 Wikidata 이름 + VI_ALT).
 * 겹친 것은 뺀다(대소문자 무시, 베트남어는 표시도 무시: foldVi).
 */
/**
 * 일본어 다른 표기(2026-12-10 88단계 담당자 결정). 일본 세관은 "りん酸"처럼 히라가나 표기·관세율표 이름을 쓴다.
 * 일본 출처(jp-egov·jp-customs)에서 기본 이름 뒤에 같이 찾는다(가타카나·酸·化 앞 글자 규칙은 그대로).
 */
export const JA_ALT: Readonly<Partial<Record<number, readonly string[]>>> = {
  4: ["りん酸", "燐酸"],
  13: ["トリポリりん酸ナトリウム", "三りん酸ナトリウム"],
  26: ["カルボキシメチルセルロース"],
  27: ["グルコース", "ブドウ糖"],
};

// 중국어 비료 유통명과 글리세린의 화학명. 단독 약자나 공통 HS는 추가하지 않는다.
const ZH_ALT: Record<number, string[]> = {
  19: ["丙三醇"], 23: ["磷酸一铵"], 24: ["磷酸二铵"],
};

export function overseasTerms(itemNo: number, lang: OverseasLang): string[] {
  const row = OVERSEAS_NAMES[itemNo];
  if (!row) return [];
  if (lang === "vi" && !row.vi.trim()) return []; // 베트남어 이름이 없는 품목은 다른 표기도 쓰지 않는다
  const alt = lang === "en" ? (row.enAlt ?? []) : lang === "vi" ? (VI_ALT[itemNo] ?? []) : lang === "ja" ? (JA_ALT[itemNo] ?? []) : lang === "zh" ? (ZH_ALT[itemNo] ?? []) : [];
  const list = [row[lang], ...alt].map((t) => t.trim()).filter(Boolean);
  const key = (t: string) => (lang === "vi" ? foldVi(t) : t.toLowerCase());
  const seen = new Set<string>();
  return list.filter((t) => (seen.has(key(t)) ? false : (seen.add(key(t)), true)));
}

/**
 * 품목 하나의 그 언어 검색어(2026-12-04): 기본 28종은 overseasTerms(이 파일), 추가 품목은 DB 에 저장한 이름(overseasNames).
 * 추가 품목 규칙은 overseasTerms 와 같다: 영어는 이름 + 영어 다른 이름, 베트남어는 이름 + 다른 표기, 겹친 것은 뺀다(베트남어는 표시 무시).
 */
export function itemOverseasTerms(item: { no: number; custom?: boolean; overseasNames?: CustomOverseasNames }, lang: OverseasLang): string[] {
  if (!item.custom) return overseasTerms(item.no, lang);
  const n = item.overseasNames;
  if (!n || !n[lang]?.trim()) return [];
  const alt = lang === "en" ? n.enAlt : lang === "vi" ? n.viAlt : [];
  const key = (t: string) => (lang === "vi" ? foldVi(t) : t.toLowerCase());
  const seen = new Set<string>();
  return [n[lang], ...alt]
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => (seen.has(key(t)) ? false : (seen.add(key(t)), true)));
}

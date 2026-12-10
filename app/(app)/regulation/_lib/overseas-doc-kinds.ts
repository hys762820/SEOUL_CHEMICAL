// 해외 문서 종류의 화면 이름: "한국어 이름 (원문)". DB 의 doc_type 값은 바꾸지 않고 화면에 보여 줄 때만 쓴다.
// 같은 원문("Rule")도 나라마다 뜻이 달라 사이트(source)와 원문을 같이 보고 정한다. 이름은 아래 표에 있는 것만 쓰고 지어내지 않는다.
// 표에 없는 종류는 원문만 보여 주고, 실행 결과(run-overseas-check.mjs)에 "이름 없는 종류"로 알린다(2026-12-02 담당자 결정).
//
// doc_type 칸 모양(어댑터가 저장한 것):
//   일본·미국·영국·호주 = 사이트가 준 종류 그대로 / 오스트리아 "BGBl. II Nr. 339/2025 · Verordnung"(관보 번호 · Typ)
//   스웨덴 "SFS 2008:245"(법령집 번호, 종류는 제목 첫 단어의 끝으로 본다, swedishKind) / 베트남 법령문서 문서 번호(종류 없음) / 중국 2곳 빈 글자(종류 없음)
//   베트남 전자관보 "417/2026/NĐ-CP · Nghị định"(번호 · 종류, 63단계) / 인도 표준국 "S.O. 5309(E) · Withdrawal"(S.O. 번호 · 종류, 86단계)
//   EU 영어 제목 앞부분("Commission Implementing Regulation" 등, eu-cellar/real.ts euKind) / 캐나다 "법령 개정"(법령 묶음 감시의 개정 줄, 한국어 그대로)
//   KOTRA 동향 중국·일본 "KOTRA 동향(참고)"(한국어 그대로, 2026-12-04)

import { isKotraSource } from "../_adapters/overseas/kotra/types";
import { isDraftGazetteTitle } from "./india-rules";

/** 사이트별 원문 종류 → 한국어 이름(2026-12-02 담당자가 정한 표) */
const KO_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "jp-egov": { Act: "법률", CabinetOrder: "정령", MinisterialOrdinance: "성령", Rule: "규칙" },
  "us-fr": { Rule: "최종 규칙", "Proposed Rule": "규칙안", Notice: "공고", "Presidential Document": "대통령 문서" },
  // 인도 관보(2026-12-06 48단계): 특별호만 쓴다
  // 87단계: 제목에 Draft 가 있으면 "개정안(의견수렴)"(영국 정부 안내의 의견수렴 분류와 같은 뜻, 확정 고시와 나눔)
  "in-egazette": { "Extra Ordinary": "관보 고시", Draft: "개정안(의견수렴)" },
  // 베트남 정부 전자관보(2026-12-08 63단계): 종류는 링크 주소 이름에서 읽은 베트남어(vn-congbao/parse.ts). 의정·시행규칙은 담당자가 정함, 나머지는 63단계 제안
  "vn-congbao": {
    "Nghị định": "의정",
    "Thông tư": "시행규칙",
    "Thông tư liên tịch": "합동 시행규칙",
    "Quyết định": "결정",
    "Nghị quyết": "결의",
    "Nghị quyết liên tịch": "합동 결의",
    Luật: "법률",
    "Pháp lệnh": "법령(국회 상임위)",
    Lệnh: "공포령",
    "Chỉ thị": "지시",
    "Văn bản hợp nhất": "통합 문서",
    "Công điện": "긴급 지시",
    "Hiến pháp": "헌법",
    "Thông báo": "공지",
    "Công văn": "공문",
    "Hướng dẫn": "지침",
  },
  // 영국 정부 안내(GOV.UK format, 2026-12-06 46단계, 2026-12-07 담당자가 이름을 정함). 넣는 종류(uk-govuk/real.ts GOVUK_KEEP_FORMATS) + form.
  // 2026-12-07 개발 DB 에 저장된 값: consultation_outcome, policy_paper, guidance, ukhsa_chemical_hazard, detailed_guide, closed_consultation, regulation.
  // 이 표에 없는 값은 "정부 안내"(UK_GOVUK_OTHER)로 보인다.
  "uk-govuk": {
    guidance: "안내",
    detailed_guide: "자세한 안내",
    statutory_guidance: "법정 안내",
    regulation: "규정",
    notice: "공지",
    policy_paper: "정책 문서",
    ukhsa_chemical_hazard: "화학 위험 정보",
    open_consultation: "의견수렴",
    closed_consultation: "의견수렴(마감)",
    consultation_outcome: "의견수렴 결과",
    document_collection: "문서 모음",
    impact_assessment: "영향 평가",
    form: "서식",
  },
  "uk-leg": {
    UnitedKingdomStatutoryInstrument: "행정입법",
    UnitedKingdomPublicGeneralAct: "법률",
    NorthernIrelandStatutoryRule: "북아일랜드 행정입법",
    ScottishStatutoryInstrument: "스코틀랜드 행정입법",
    WelshStatutoryInstrument: "웨일스 행정입법",
  },
  "at-ris": { Verordnung: "시행령", Gesetz: "법률", Kundmachung: "공고" },
  // 호주: 2026-12-04 담당자가 정함(F2026L00772 처음 나옴)
  "au-frl": { LegislativeInstrument: "하위 법령" },
  "se-riksdag": { Förordning: "시행령", Lag: "법률", Balk: "법전", Kungörelse: "고시", SFS: "법령집" },
  // EU(2026-12-04, 29단계 담당자 승인 표)
  "eu-cellar": {
    Regulation: "규칙",
    "Commission Regulation": "위원회 규칙",
    "Commission Implementing Regulation": "위원회 시행규칙",
    "Commission Delegated Regulation": "위원회 위임규칙",
    "Council Regulation": "이사회 규칙",
    "Council Implementing Regulation": "이사회 시행규칙",
    Directive: "지침",
    "Commission Directive": "위원회 지침",
    "Commission Delegated Directive": "위원회 위임지침",
    "Council Directive": "이사회 지침",
    Decision: "결정",
    "Commission Decision": "위원회 결정",
    "Commission Implementing Decision": "위원회 시행결정",
    "Commission Delegated Decision": "위원회 위임결정",
    "Council Decision": "이사회 결정",
    "Council Implementing Decision": "이사회 시행결정",
    Corrigendum: "정정문", // 2026-12-04 담당자 결정
  },
  "in-dcpc": {
    Withdrawal: "철회",
    "Extension of enforcement date": "시행일 연기",
    "Temporary Suspension": "일시 중지",
    Amendment: "개정",
    "Quality Control Order": "품질관리명령",
    Notification: "공고",
  },
  // 인도 표준국(2026-12-09 86단계): 25단계 종류 그대로 + Upcoming 표에서 온 줄은 "시행 예정"(in-bis/parse.ts bisOrderKind)
  "in-bis": {
    Withdrawal: "철회",
    "Extension of enforcement date": "시행일 연기",
    Amendment: "개정",
    "Quality Control Order": "품질관리명령",
    Upcoming: "시행 예정",
    "Enforcement date changed": "시행일 변경", // 시행 예정 줄의 시행일이 앞당겨졌거나 비교할 날짜가 없을 때(늦춰지면 시행일 연기, 86단계)
  },
};

/**
 * 인도(2026-12-04 담당자 결정): 목록에 종류 칸이 없어 제목 말(과 PDF 파일 이름)로 나눈다. 앞에서부터 처음 맞는 것.
 * withdrawal·rescind → 철회 / 제목에 extension("extension of QCOs" 처럼 enforcement date 가 없는 제목도) 또는
 * PDF 파일 이름에 Extension(제목에는 없어도, 예: 2021-12-02 인산 "Extension_of_Methylene_Chloride_and_Ortho_Phosphoric_Acid.pdf") → 시행일 연기 /
 * Temporary Suspension → 일시 중지 / Amendment → 개정 /
 * "Quality Control Order"·QCO·"(… ) Order"·"Order, 20xx"(예: "Bureau of Indian Standard (Caustic Soda) Order, 2018") → 품질관리명령 /
 * 그 밖("Sodium Tripolyphosphate 2nd Revision" 등) → 공고.
 */
const IN_RULES: readonly [RegExp, string, "title" | "file"][] = [
  [/\bwithdrawal\b|\brescind/i, "Withdrawal", "title"],
  [/\bextension\b/i, "Extension of enforcement date", "title"],
  [/extension/i, "Extension of enforcement date", "file"],
  [/\btemporary\s+suspension\b/i, "Temporary Suspension", "title"],
  [/\bamendment\b/i, "Amendment", "title"],
  [/quality\s+control\)?\s*orders?\b|\bQCOs?\b|\([^)]*\)\s*Order\b|\bOrder,?\s*(?:19|20)\d{2}\b/i, "Quality Control Order", "title"],
];

/** fileName: PDF 파일 이름(어댑터가 doc_type 칸에 둔다). 없으면 빈 글자 */
export function indiaKind(title: string, fileName = ""): string {
  return IN_RULES.find(([re, , where]) => re.test(where === "file" ? fileName : title))?.[1] ?? "Notification";
}

/**
 * 스웨덴: 제목 첫 단어의 끝(대소문자 무시)으로 종류를 본다(2026-12-02 담당자 결정). 앞에서부터 처음 맞는 것.
 * 예: "Förordning (2008:245) …", "Klimatrapporteringsförordning (2014:1434)" → Förordning / "Drivmedelslag (2011:319)" → Lag / "Miljöbalk" → Balk.
 */
const SE_ENDINGS: readonly [string, string][] = [
  ["förordning", "Förordning"],
  ["lag", "Lag"],
  ["balk", "Balk"],
  ["kungörelse", "Kungörelse"],
];

function swedishKind(title: string): string {
  const first = (title.trim().split(/[\s(]/)[0] ?? "").toLocaleLowerCase("sv");
  return SE_ENDINGS.find(([end]) => first.endsWith(end))?.[1] ?? "SFS";
}

export type DocKindInfo = {
  raw: string | null; // 종류 원문(없으면 null: 중국 2곳·베트남)
  ko: string | null; // 한국어 이름(표에 없으면 null)
  number: string | null; // doc_type 칸에 함께 든 문서 번호(오스트리아 관보 번호, 스웨덴 SFS 번호, 베트남 문서 번호)
  label: string; // 화면 글자: "성령 (MinisterialOrdinance)" / 이름 없으면 원문 / 종류 없으면 "종류 없음"
  key: string; // 메뉴 묶음·주소 값(?dtype=): 한국어 이름, 이름 없으면 원문, 종류 없으면 "-"
};

/** 종류 없음(주소 값) */
export const DOC_KIND_NONE_KEY = "-";

/** 사이트·doc_type·제목으로 종류를 읽는다. */
export function docKindInfo(source: string, docType: string, title: string): DocKindInfo {
  const t = docType.trim();
  let raw: string | null = t || null;
  let number: string | null = null;
  if (source === "at-ris" || source === "in-egazette" || source === "vn-congbao" || source === "in-bis") {
    // 오스트리아 "BGBl. II Nr. 339/2025 · Verordnung" / 인도 관보(48단계) "CG-DL-E-05122026-278489 · Extra Ordinary"
    // 베트남 전자관보(63단계) "417/2026/NĐ-CP · Nghị định" / 인도 표준국(86단계) "S.O. 5309(E) · Withdrawal"(번호가 없으면 "-")
    const [no, typ] = t.split(" · ");
    number = no?.trim() && no.trim() !== "-" ? no.trim() : null;
    raw = typ?.trim() || null;
    // 87단계: 인도 관보 개정안·의견수렴 공고(제목에 Draft)는 종류를 나눈다(doc_type 칸은 그대로, 화면에서만)
    if (source === "in-egazette" && raw === "Extra Ordinary" && isDraftGazetteTitle(title)) raw = "Draft";
  } else if (source === "se-riksdag") {
    number = t || null;
    raw = swedishKind(title);
  } else if (source === "vn-vanban") {
    number = t || null;
    raw = null;
  } else if (source === "cn-gov" || source === "cn-mem") {
    raw = null;
  } else if (source === "in-dcpc") {
    raw = indiaKind(title, t);
  } else if (source === "eu-cellar" && !raw && /^Corrigendum\b/i.test(title.trim())) {
    // 종류 칸이 빈 채로 저장된 EU 정정문(2026-12-04 이전 저장분)도 제목으로 "정정문"
    raw = "Corrigendum";
  } else if (source === "ca-justice" || source === "tw-moj" || source === "eu-a2m" || source === "us-itc" || source === "vn-chinhphu-draft" || source === "vn-vbpl" || source === "jp-customs" || source === "jp-maff" || source === "jp-mhlw" || source === "jp-nite" || source === "tw-trade" || source === "tw-customs" || source === "tw-cha" || source === "jp-caa" || source === "eu-food-additives" || source === "uk-hse" || source === "au-fsanz" || isKotraSource(source)) {
    // 102단계 호주·뉴질랜드 식품기준청: "호주·뉴질랜드 식품기준 신청 공개·제안 공개·의견 수렴·승인·관보 게재"
    // 99단계 영국 HSE: "영국 화학물질 목록 갱신"
    // 98단계 EU 식품첨가물 DB: "EU 식품첨가물 사용 조건 변경"
    // 97단계 일본 소비자청: "일본 식품첨가물 기준 개정"·"일본 식품첨가물 지정"·"일본 기존첨가물 삭제"·"일본 식품첨가물 공정서"·"일본 식품첨가물 통지"
    // 96단계 대만 화학물질관리서: "대만 독성화학물질 지정"·"대만 관심화학물질 지정"·"대만 화학물질 공고"·"대만 화학물질 규칙 초안"·"대만 식품안전 우려 물질 목록 변경"
    // 94단계 대만 세관: "대만 반덤핑 조사·부과·연장·종료"·"대만 상계관세 …"·"대만 세관 공고"·"대만 세관 규칙 초안"(한국어 종류만)
    // 93단계 대만 국제무역서: "대만 수출입 규정 변경"·"대만 수출 통제"·"대만 반덤핑·세이프가드"(한국어 종류만)
    // 92단계 일본 NITE: "일본 화학물질 목록 추가·삭제·수정", 지정 취소 목록（取消）은 "일본 화학물질 지정 취소"(한국어 종류만)
    // 91단계 일본 후생성: "라벨·SDS 대상물질(의견 모집)"·"대체화학명 지침"·"작업장 화학물질 규칙 개정" 등(한국어 종류만)
    // 90단계 일본 농수성: "비료 고시"·"비료 규격 고시 개정"·"비료 통지" 등(한국어 종류만)
    // 88단계 일본 세관: "세관 공지"·"품목 분류 개정"·"품목 분류 회답"·"반덤핑 부과" 등(한국어 종류만)
    // 12단계 베트남 국가 법률 DB: "효력 상태 바뀜"·"통합본 생김"(한국어 종류만)
    // 캐나다 법령 개정 줄 / KOTRA 동향 중국·일본(2026-12-04) / EU 수입 조치 신설·종료·변경(44단계) / 미국 무역위원회 새 조사·상태·일정 변경(46단계): 원문 종류가 없어 한국어만 보인다
    return { raw: t || null, ko: t || null, number: null, label: t || "종류 없음", key: t || DOC_KIND_NONE_KEY };
  }
  if (source === "uk-govuk") {
    // 영국 정부 안내(2026-12-07): format 값(policy_paper 등)은 화면에 보이지 않게 한국어만. 표에 없는 값은 "정부 안내"
    const ko = (raw && KO_NAMES["uk-govuk"][raw]) || UK_GOVUK_OTHER;
    return { raw, ko, number: null, label: ko, key: ko };
  }
  const ko = raw ? (KO_NAMES[source]?.[raw] ?? null) : null;
  // 인도 관보(2026-12-07): "관보 고시"만(원문 "Extra Ordinary"는 보이지 않게). 관보 번호는 number 로 따로
  const label = !raw ? "종류 없음" : ko ? (source === "in-egazette" ? ko : `${ko} (${raw})`) : raw;
  return { raw, ko, number, label, key: ko ?? raw ?? DOC_KIND_NONE_KEY };
}

/** 영국 정부 안내에서 이름 표에 없는 format 의 화면 이름 */
export const UK_GOVUK_OTHER = "정부 안내";

/** 이름 표에 없는 종류(사이트 · 원문). 실행 결과와 확인용 */
export function unnamedKinds(docs: { source: string; docType: string; title: string }[]): string[] {
  const out = new Set<string>();
  for (const d of docs) {
    const k = docKindInfo(d.source, d.docType, d.title);
    if (k.raw && !k.ko) out.add(`${d.source} · ${k.raw}`);
  }
  return [...out].sort();
}

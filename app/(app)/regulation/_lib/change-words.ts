// 변경 내역을 실무자가 읽는 쉬운 말로: 바뀐 종류 이름, 출처 이름·공개 조회 주소, 법령 판 글자 읽기.
// 화면(서버·브라우저)과 알림 메일이 같이 쓴다. 다른 파일을 import 하지 않는다(브라우저에서도 쓰려고).

export type ChangeKind = "추가" | "삭제" | "값 변경";
export type SourceKey = "customs" | "A" | "B" | "C" | "D" | "E" | "F" | "law";

/** 바뀐 종류(DB 값) → 쉬운 말. 법령은 "개정". */
export const CHANGE_WORD: Record<ChangeKind, string> = {
  추가: "신설",
  삭제: "삭제",
  "값 변경": "변경",
};
export const LAW_CHANGE_WORD = "개정";

/** 법령 ↔ 관련 품목(law-items.ts가 만든다). all이면 모든 품목. */
export type RelatedItem = { no: number; nameKo: string; reason: string };
// reason: all일 때 이유. note: 관련 품목을 확인하지 못한 부분 안내(감시 고시, 2026-12-04 26단계. 예: "본문이 첨부 파일뿐이라 확인 필요")
export type LawItems = { all: boolean; reason: string; items: RelatedItem[]; note?: string };

/** "관련 품목: 19. 글리세린, … 외 N개" / "관련 품목: 모든 품목" / "관련 품목 없음". 목록·관련 법령 탭·메일이 같이 쓴다. */
export function relatedItemsText(li: LawItems | null | undefined, max = 3): string {
  if (!li) return "관련 품목 없음";
  if (li.all) return "관련 품목: 모든 품목";
  if (li.items.length === 0) return "관련 품목 없음";
  const shown = li.items.slice(0, max).map((i) => `${i.no}. ${i.nameKo}`).join(", ");
  return `관련 품목: ${shown}${li.items.length > max ? ` 외 ${li.items.length - max}개` : ""}`;
}

/**
 * 출처 이름과 공개 조회 주소(OC·키 없이 열리는 공식 주소만, 2026-12-01 HTTP 200 확인).
 * 화면·메일에 보이는 출처 이름은 모두 여기서 가져온다(코드 안 이름 'A'·'B'·'C'는 화면·메일에 쓰지 않는다).
 *   short: 좁은 곳(변경 내역 구분 아래, 칩, 팝업)   label: 보통 쓰는 이름   name: 자세히 보기의 공식 출처 이름
 * 화학물질 정보(화학물질정보시스템 ncis.nier.go.kr)는 접속을 확인하지 못해 주소 없이 이름만 둔다.
 */
export const SOURCE_INFO: Record<SourceKey, { short: string; label: string; name: string; url: string | null }> = {
  customs: { short: "세관장확인", label: "세관장확인(관세청)", name: "관세청 세관장확인대상 물품(세관장확인 고시)", url: null }, // 고시 주소는 판마다 만든다
  A: { short: "화학물질 정보", label: "화학물질 정보(한국환경공단)", name: "한국환경공단 화학물질 정보(화학물질정보시스템)", url: null },
  B: {
    short: "MSDS",
    label: "MSDS(안전보건공단)",
    name: "한국산업안전보건공단 물질안전보건자료(MSDS)",
    url: "https://msds.kosha.or.kr/MSDSInfo/kcic/msdssearchMsds.do",
  },
  C: { short: "위험물", label: "위험물(소방청)", name: "소방청 국가위험물통합정보시스템", url: "https://hazmat.nfa.go.kr/" },
  // 42단계(2026-12-05): 공공데이터포털 API 만 쓰고 공개 조회 주소는 두지 않는다
  D: { short: "GHS 분류", label: "유독물 GHS(한국환경공단)", name: "한국환경공단 유독물 GHS 정보(공공데이터포털)", url: "https://www.data.go.kr/data/15149423/openapi.do" },
  E: { short: "해상 위험물", label: "해상 위험물(해양수산부)", name: "해양수산부 위험물정보(해상 운송 IMDG, 공공데이터포털)", url: "https://www.data.go.kr/data/15029605/openapi.do" },
  // 60단계(2026-12-08): 식품첨가물공전. 식품안전나라 OpenAPI(I0950)만 쓰고 공개 조회 주소는 식품안전나라 첫 화면
  F: { short: "식품첨가물 기준", label: "식품첨가물공전(식품안전나라)", name: "식품의약품안전처 식품안전나라(식품첨가물공전)", url: "https://www.foodsafetykorea.go.kr/" },
  law: { short: "법령", label: "법령(국가법령정보)", name: "법제처 국가법령정보센터", url: null }, // 법령 주소는 판마다 만든다
};

/** 화학물질 출처를 한꺼번에 부를 때: "화학물질 정보·MSDS·위험물·GHS 분류·해상 위험물" */
export const CHEM_SOURCES_SHORT = `${SOURCE_INFO.A.short}·${SOURCE_INFO.B.short}·${SOURCE_INFO.C.short}·${SOURCE_INFO.D.short}·${SOURCE_INFO.E.short}`;

/**
 * 불러온 개정 이력 줄(load-history.mjs)의 field 앞글자. 안에서만 구분하고 화면에는 보이지 않는다.
 * 이 줄은 매일 확인이 찾은 것이 아니라 공식 개정 이력에서 불러온 것이라, 자세히 보기에서 감지일 대신 그렇게 적는다(change-item.tsx).
 */
export const HISTORY_PREFIX = "[과거 이력] ";

/** 2026-12-12: 같은 판의 시행일 정정 / 감시 법령이 현행 목록에서 빠짐(폐지 또는 이름 변경) 줄의 field */
export const LAW_EFFECTIVE_FIELD = "시행일 변경";
export const LAW_ENDED_FIELD = "폐지";

/** 법령 판 글자 "공포 2026-12-01 제36901호 (일부개정) / 시행 2026-12-31 (시행 예정)" 읽기(law-check.ts versionText 형식). */
export type LawVersionParts = {
  word: "공포" | "발령";
  promulgatedOn: string | null;
  no: string | null;
  revisionType: string | null;
  effectiveOn: string | null;
};

export function parseLawVersionText(text: string | null): LawVersionParts | null {
  if (!text) return null;
  const m = text.match(/^(공포|발령) (\d{4}-\d{2}-\d{2}|날짜 없음)(?: 제(\S+)호)?(?: \(([^)]+)\))?(?: \/ 시행 (\d{4}-\d{2}-\d{2}))?/);
  if (!m) return null;
  return {
    word: m[1] as "공포" | "발령",
    promulgatedOn: m[2] === "날짜 없음" ? null : m[2],
    no: m[3] ?? null,
    revisionType: m[4] ?? null,
    effectiveOn: m[5] ?? null,
  };
}

/** 법령 한 줄 쉬운 말: "일부개정 공포"(시행일은 날짜 칸에만, 2026-12-03). */
export function lawWhatText(afterValue: string | null, effectiveOn: string | null, today: string): string {
  const p = parseLawVersionText(afterValue);
  const word = p?.word ?? "공포";
  const type = p?.revisionType ?? LAW_CHANGE_WORD;
  // 2026-12-03: 시행일은 날짜 칸에만(시행 예정이면 "시행 예정 · D-N"). 변경 내용 칸에는 "일부개정 공포"처럼 사실만.
  void effectiveOn;
  void today;
  return `${type} ${word}`;
}

/** 규제 한 줄 쉬운 말: 칸 이름 + 바뀐 종류. 예: "화학물질관리법 수입요건 내용 바뀜". */
export function regulationWhatText(field: string, kind: ChangeKind): string {
  const f = field.replace(/^\[과거 이력\] /, "").replace(/ > /g, " ");
  return `${f} ${CHANGE_WORD[kind]}`;
}

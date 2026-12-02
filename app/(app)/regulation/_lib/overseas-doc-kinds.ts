// 해외 문서 종류의 화면 이름: "한국어 이름 (원문)". DB 의 doc_type 값은 바꾸지 않고 화면에 보여 줄 때만 쓴다.
// 같은 원문("Rule")도 나라마다 뜻이 달라 사이트(source)와 원문을 같이 보고 정한다. 이름은 아래 표에 있는 것만 쓰고 지어내지 않는다.
// 표에 없는 종류는 원문만 보여 주고, 실행 결과(run-overseas-check.mjs)에 "이름 없는 종류"로 알린다(2026-12-02 담당자 결정).
//
// doc_type 칸 모양(어댑터가 저장한 것):
//   일본·미국·영국·호주 = 사이트가 준 종류 그대로 / 오스트리아 "BGBl. II Nr. 339/2025 · Verordnung"(관보 번호 · Typ)
//   스웨덴 "SFS 2008:245"(법령집 번호, 종류는 제목 첫 단어의 끝으로 본다, swedishKind) / 베트남 문서 번호(종류 없음) / 중국 2곳 빈 글자(종류 없음)

/** 사이트별 원문 종류 → 한국어 이름(2026-12-02 담당자가 정한 표) */
const KO_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "jp-egov": { Act: "법률", CabinetOrder: "정령", MinisterialOrdinance: "성령", Rule: "규칙" },
  "us-fr": { Rule: "최종 규칙", "Proposed Rule": "규칙안", Notice: "공고", "Presidential Document": "대통령 문서" },
  "uk-leg": {
    UnitedKingdomStatutoryInstrument: "행정입법",
    UnitedKingdomPublicGeneralAct: "법률",
    NorthernIrelandStatutoryRule: "북아일랜드 행정입법",
    ScottishStatutoryInstrument: "스코틀랜드 행정입법",
    WelshStatutoryInstrument: "웨일스 행정입법",
  },
  "at-ris": { Verordnung: "시행령", Gesetz: "법률", Kundmachung: "공고" },
  "se-riksdag": { Förordning: "시행령", Lag: "법률", Balk: "법전", Kungörelse: "고시", SFS: "법령집" },
};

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
  if (source === "at-ris") {
    const [no, typ] = t.split(" · ");
    number = no?.trim() || null;
    raw = typ?.trim() || null;
  } else if (source === "se-riksdag") {
    number = t || null;
    raw = swedishKind(title);
  } else if (source === "vn-vanban") {
    number = t || null;
    raw = null;
  } else if (source === "cn-gov" || source === "cn-mem") {
    raw = null;
  }
  const ko = raw ? (KO_NAMES[source]?.[raw] ?? null) : null;
  const label = !raw ? "종류 없음" : ko ? `${ko} (${raw})` : raw;
  return { raw, ko, number, label, key: ko ?? raw ?? DOC_KIND_NONE_KEY };
}

/** 이름 표에 없는 종류(사이트 · 원문). 실행 결과와 확인용 */
export function unnamedKinds(docs: { source: string; docType: string; title: string }[]): string[] {
  const out = new Set<string>();
  for (const d of docs) {
    const k = docKindInfo(d.source, d.docType, d.title);
    if (k.raw && !k.ko) out.add(`${d.source} · ${k.raw}`);
  }
  return [...out].sort();
}

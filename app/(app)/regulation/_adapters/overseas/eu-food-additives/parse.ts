// EU 집행위 식품·사료 포털 식품첨가물 DB 읽기(2026-12-10, 98단계). 사이트에 요청하지 않는 순수 함수만.
// - 화면(ec.europa.eu/food/food-feed-portal/screen/food-additives/search)이 부르는 목록 JSON 하나:
//   {기본}/policy-items?foodDomain=fin&authorisationType=fad_auth → 413개(12.6MB). 공식 문서가 있는 API 는 아니다(regulation.md).
// - 모양: "값 이름(valueIdentifier) + 값(value) + 하위 값(childrenValues)" 나무. 칸마다 lastModificationDate.
//   policyItemObject > policyItemCode / policyItemSpecs(displayName·identifyingName·policyItemType(group|substanceFAD)·substanceFAD(eNumber·synonyms·memberOfFADGroup)·group(groupMemberRefs))
//   / conditionsOfUse > foodCategoryRestriction(foodCategory>foodCategoryId, restriction(type·value·unit·comment), foodCategoryRestrictionNote(번호·글), restrictionsSourceLegislationID)
//   / legislationWrapper > legislation(legislationRefId·legislationTitle·eurlexLink·publicationDate).
// - CAS 칸이 없다 → 영어 이름으로만 맞춘다(eu-food-additives.ts 이름 규칙).

export const EUFA_API_BASE = "https://ec.europa.eu/food/food-feed-portal/backend/api";
export const EUFA_LIST = `${EUFA_API_BASE}/policy-items?foodDomain=fin&authorisationType=fad_auth`;
/** 식품 분류 이름 목록(화면 코드 getRefDataFoodCategories 가 쓰는 주소, 155개·약 275KB) */
export const EUFA_CATEGORIES = `${EUFA_API_BASE}/food_categories?domain_code=fad`;
/** 화면 주소(원문 링크) */
export const EUFA_SCREEN = "https://ec.europa.eu/food/food-feed-portal/screen/food-additives/search";
export const eufaDetailScreen = (code: string) => `${EUFA_SCREEN}/details/${code}`;

type Node = { value?: unknown; valueIdentifier?: string | null; childrenValues?: Node[]; lastModificationDate?: string | null; id?: number };
const first = (n: Node, id: string): Node | null => {
  if (n.valueIdentifier === id) return n;
  for (const c of n.childrenValues ?? []) {
    const r = first(c, id);
    if (r) return r;
  }
  return null;
};
const every = (n: Node, id: string, out: Node[] = []): Node[] => {
  if (n.valueIdentifier === id) out.push(n);
  for (const c of n.childrenValues ?? []) every(c, id, out);
  return out;
};
const val = (n: Node | null) => (n?.value == null ? "" : String(n.value).replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim());

export type EufaCondition = {
  categoryId: string;
  restrictions: { type: string; value: string; unit: string; comment: string }[];
  notes: { number: string; text: string }[];
  legislationId: string;
};
export type EufaItem = {
  code: string;
  type: "group" | "substance";
  eNumber: string;
  name: string;
  identifyingName: string;
  synonyms: string[];
  memberOf: string[]; // 속한 그룹 policyItemCode
  members: string[]; // 그룹이면 구성원 policyItemCode
  conditions: EufaCondition[];
  legislations: { id: string; title: string; url: string }[];
};

/** 목록 JSON 글자 → 첨가물. 모양이 아니면 null */
export function parseEufaList(json: string): EufaItem[] | null {
  let arr: unknown;
  try {
    arr = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(arr) || !arr.length) return null;
  const out: EufaItem[] = [];
  for (const x of arr as Node[]) {
    const code = val(first(x, "policyItemCode"));
    if (!code) continue;
    out.push({
      code,
      type: val(first(x, "policyItemType")) === "group" ? "group" : "substance",
      eNumber: val(first(x, "eNumber")),
      name: val(first(x, "displayName")),
      identifyingName: val(first(x, "identifyingName")),
      synonyms: val(first(x, "synonyms"))
        .split(/;/)
        .map((s) => s.trim())
        .filter(Boolean),
      memberOf: every(x, "memberOfFADGroup").map(val).filter(Boolean),
      members: every(x, "groupMemberRefs").map(val).filter(Boolean),
      conditions: every(x, "foodCategoryRestriction").map((fr) => ({
        categoryId: val(first(fr, "foodCategoryId")),
        restrictions: every(fr, "restriction").map((r) => ({
          type: val(first(r, "restrictionType")),
          value: val(first(r, "restrictionValue")),
          unit: val(first(r, "restrictionUnit")),
          comment: val(first(r, "restrictionComment")),
        })),
        notes: every(fr, "foodCategoryRestrictionNote")
          .map((n) => ({ number: val(first(n, "foodCategoryRestrictionNoteNumber")), text: val(first(n, "foodCategoryRestrictionNoteText")) }))
          .filter((n) => n.number || n.text),
        legislationId: val(first(fr, "restrictionsSourceLegislationID")),
      }))
        // 빈 자리 조건(분류·제한값·각주·근거 모두 없음, 예 E 222: 실제 조건은 그룹 E 220-228 쪽)은 버린다
        .filter((c) => c.categoryId || c.legislationId || c.notes.length || c.restrictions.some((r) => r.type || r.value || r.unit || r.comment)),
      legislations: every(x, "legislation").map((l) => ({ id: val(first(l, "legislationRefId")), title: val(first(l, "legislationTitle")), url: val(first(l, "eurlexLink")) })),
    });
  }
  return out.length ? out : null;
}

/** 분류 이름 목록 JSON → 분류 id → "번호 영어 이름"(예 "1.5 dehydrated milk as defined by directive 2001/114/ec"). 영어 이름은 refDataFoodCategoryEN, 없으면 키. 밑줄 → 띄어쓰기. 모양이 아니면 null */
export function parseFoodCategories(json: string): Record<string, string> | null {
  let arr: unknown;
  try {
    arr = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(arr)) return null;
  const out: Record<string, string> = {};
  const visit = (n: Node, top: boolean) => {
    if ((top || n.valueIdentifier === "refDataFoodCategory") && n.id != null) {
      const level = val(first(n, "refDataFoodCategoryLevel"));
      // 영어 이름 칸에도 밑줄이 섞인 것이 있다(예 "Flavoured_drinks")
      const name = (val(first(n, "refDataFoodCategoryEN")) || val(first(n, "refDataFoodCategoryKey"))).replace(/_/g, " ").replace(/\s+/g, " ").trim();
      if (level || name) out[String(n.id)] = [level, name].filter(Boolean).join(" ");
    }
    for (const c of n.childrenValues ?? []) visit(c, false);
  };
  for (const n of arr as Node[]) visit(n, true);
  return Object.keys(out).length ? out : null;
}
/** 화면에 보일 조건 줄: "식품 분류 315662" → "식품 분류 1.4 Flavoured …"(이름이 없으면 "식품 분류(이름 확인 안 됨)"). 지문에는 쓰지 않는다 */
export const displayLine = (line: string, cats: Readonly<Record<string, string>>) =>
  line.replace(/식품 분류 (\d+)/g, (_, id: string) => (cats[id] ? `식품 분류 ${cats[id]}` : "식품 분류(이름 확인 안 됨)"));

const RT: Record<string, string> = { FAD_RT_QS: "quantum satis", FAD_RT_ML: "최대" };

/**
 * 규정 제목 → 번호와 CELEX. "Commission Regulation (EU) No 1129/2011 …" → 1129/2011, 32011R1129 / "(EU) 2026/2298" → 2026/2298, 32026R2298 /
 * "(EU) 438/2013" → 438/2013, 32013R0438. 앞뒤 중 1950~2099 인 4자리가 연도. 못 읽으면 null
 */
export function regulationOfTitle(title: string): { number: string; celex: string } | null {
  const m = title.replace(/\s+/g, " ").match(/\((?:EU|EC|EEC)\)\s*(?:No\.?\s*)?(\d{1,4})\/(\d{1,4})\b/i);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const isYear = (n: number, s: string) => s.length === 4 && n >= 1950 && n <= 2099;
  // 2015 년부터는 "연도/번호", 그 전은 "번호/연도"
  if (isYear(a, m[1]) && a >= 2015) return { number: `${m[1]}/${m[2]}`, celex: `3${m[1]}R${m[2].padStart(4, "0")}` };
  if (isYear(b, m[2])) return { number: `${m[1]}/${m[2]}`, celex: `3${m[2]}R${m[1].padStart(4, "0")}` };
  return null;
}
export const celexOfTitle = (title: string) => regulationOfTitle(title)?.celex ?? null;

/** 사용 조건 한 줄(사람이 읽는 글, 지문에도 이 글을 쓴다). legTitle = 근거 규정 id → 제목 */
export function conditionLine(c: EufaCondition, legTitle: (id: string) => string): string {
  const r = c.restrictions
    .map((x) => [RT[x.type] ?? x.type, x.value && x.value !== "null" ? x.value : "", x.unit && x.unit !== "null" ? x.unit : "", x.comment ? `(${x.comment})` : ""].filter(Boolean).join(" "))
    .sort()
    .join(" / ");
  const n = c.notes.map((x) => `각주 ${x.number}${x.text ? `: ${x.text.slice(0, 160)}` : ""}`).sort().join(" / ");
  const t = c.legislationId ? legTitle(c.legislationId) : "";
  const leg = t ? (regulationOfTitle(t)?.number ?? t.slice(0, 60)) : "";
  return [`식품 분류 ${c.categoryId}`, r, n, leg ? `근거 ${leg}` : ""].filter(Boolean).join(" · ");
}

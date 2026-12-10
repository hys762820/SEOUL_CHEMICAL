// 유해화학물질 지정 고시(2026-12-07, 50단계 3) 줄을 알아보는 작은 함수들. DB·파일 읽기 없음(화면·메일·서버가 같이 쓴다).
// 목록 읽기·비교는 chem-designation.ts.

/** 고시 정식 이름 → 짧은 이름 */
export const DESIGNATION_SHORT: Readonly<Record<string, string>> = {
  "인체급성유해성물질, 인체만성유해성물질 및 생태유해성물질의 지정고시": "인체등유해성물질",
  "제한물질·금지물질의 지정": "제한물질·금지물질",
  "사고대비물질의 지정": "사고대비물질",
};

/** 지정 / 지정 해제 / 기준(농도) 변경(2026-12-09, 73단계: 앞 판·새 판에 둘 다 있는데 함량·제한 내용 등 기준이 바뀜) */
export const DESIGNATION_FIELD = { add: "유해화학물질 지정", remove: "유해화학물질 지정 해제", basis: "유해화학물질 기준 변경" } as const;
const HISTORY_PREFIX = "[과거 이력] ";
const bare = (field: string) => (field.startsWith(HISTORY_PREFIX) ? field.slice(HISTORY_PREFIX.length) : field);

/** 지정 고시 우리 품목 줄(지정·해제·기준 변경, 이력 줄 포함) */
export function isDesignationField(field: string): boolean {
  const f = bare(field);
  return f === DESIGNATION_FIELD.add || f === DESIGNATION_FIELD.remove || f === DESIGNATION_FIELD.basis;
}

/** 기준 변경 줄(73단계) */
export function isDesignationBasisField(field: string): boolean {
  return bare(field) === DESIGNATION_FIELD.basis;
}

/** DB 거르기(PostgREST or): 지정·해제("유해화학물질 지정…")와 기준 변경 줄. 이력 앞머리 포함. 값은 큰따옴표로 감싼다(괄호·쉼표가 든 값도 되게) */
export const DESIGNATION_OR = `field.like."*${DESIGNATION_FIELD.add}*",field.like."*${DESIGNATION_FIELD.basis}*"`;

/** PostgREST or 안의 like 한 칸(값을 큰따옴표로 감쌈: "지정 고시 새 판(화학 전반)"처럼 괄호가 든 값) */
export const fieldLike = (s: string) => `field.like."*${s}*"`;

/** 줄 값 "4. 인산 — 인체급성유해성 25% (고유번호 …) · 제2026-16호, … 발령, … 시행" → 기준 글자만 "인체급성유해성 25%" */
export function designationBasisText(value: string | null): string {
  return (value ?? "")
    .replace(/^\d+\.\s*[^—]+—\s*/, "")
    .replace(/\s*·\s*제[\d-]+호, .*$/, "")
    .replace(/\s*\(고유번호 [^)]*\)/, "")
    .trim();
}

/**
 * 기준 변경 한 줄: 함량 글자("인체급성유해성 25%, 생태유해성 2.5%")끼리면 바뀐 항목만 "인체급성유해성 25% → 10%",
 * 그 밖(제한 내용 등)은 앞·뒤 글자 그대로 "앞 → 뒤"
 */
export function designationBasisPair(before: string | null, after: string | null): string {
  const a = designationBasisText(before);
  const b = designationBasisText(after);
  const parse = (s: string) => {
    const m = new Map<string, string>();
    for (const p of s.split(/,\s*/)) {
      const x = p.match(/^(\S+유해성)\s+([\d.]+\s*%)$/);
      if (!x) return null;
      m.set(x[1], x[2]);
    }
    return m;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return `${a} → ${b}`;
  const out: string[] = [];
  for (const k of new Set([...pa.keys(), ...pb.keys()])) {
    const x = pa.get(k);
    const y = pb.get(k);
    if (x !== y) out.push(`${k} ${x ?? "없음"} → ${y ?? "없음"}`);
  }
  return out.length ? out.join(", ") : `${a} → ${b}`;
}

/** 짧은 이름(인체등유해성물질 등). 모르면 고시 이름 */
export function designationShort(name: string | null): string {
  return (name && DESIGNATION_SHORT[name]) ?? name ?? "";
}

/** 변경 내역 값에서 판 번호·발령일("제2026-16호, 2026-09-18 발령") */
export function designationVersionOf(value: string | null): { no: string; promulgatedOn: string } | null {
  const m = /제([\d-]+)호, (\d{4}-\d{2}-\d{2}) 발령/.exec(value ?? "");
  return m ? { no: m[1], promulgatedOn: m[2] } : null;
}

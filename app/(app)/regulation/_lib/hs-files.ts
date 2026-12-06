// HS 번호 확인·이름 찾기를 공개 파일로만 한다(2026-12-05, 40단계). 서버에서만 쓴다.
// UNI-PASS(관세청 통관포털 API)는 이용약관 제15조②③·제16조②(사전 승낙 없는 영리 이용·정보 제공·상업적 이용 금지) 때문에 쓰지 않는다.
// - hs-codes-all.json: 공공데이터포털 "관세청_HS부호"(15049722)의 지금 유효한 10자리 전부 [번호, 한글품목명, 8자리 상위 이름]
// - hs-std-names.json: 공공데이터포털 "관세청_표준품명"(15049721) [번호, 한글 표준품명, 영문 표준품명](update-hs-list.mjs --std-names)
// 둘 다 공공누리 제1유형(영리 이용 가능, 출처 표시). 파일을 바꿀 때는 regulation.md "HS부호 목록 갱신 방법".

type AllFile = { source: string; savedAt: string; rows: string[][] };
type StdFile = { source: string; sourceModified: string | null; savedAt: string; rows: string[][] };

export type HsFileRow = { code: string; nameKo: string; parent: string };

let allCache: Map<string, HsFileRow> | null = null;
let stdCache: StdFile | null = null;

/** HS부호 전체 목록(번호 → 이름) */
export async function hsAllIndex(): Promise<Map<string, HsFileRow>> {
  if (!allCache) {
    const { default: all } = (await import("./hs-codes-all.json", { with: { type: "json" } })) as { default: AllFile };
    allCache = new Map(all.rows.map((r) => [r[0] ?? "", { code: r[0] ?? "", nameKo: r[1] ?? "", parent: r[2] ?? "" }]));
  }
  return allCache;
}

/** 표준품명 목록 */
export async function hsStdNames(): Promise<StdFile> {
  if (!stdCache) {
    const { default: std } = (await import("./hs-std-names.json", { with: { type: "json" } })) as { default: StdFile };
    stdCache = std;
  }
  return stdCache;
}

/** HS부호 전체 목록의 번호 모음(매일·화면의 HS 코드 확인이 hs-codes.json 밖 번호를 볼 때, item-settings.ts hsCodeIssues) */
export async function hsAllCodes(): Promise<Set<string>> {
  return new Set((await hsAllIndex()).keys());
}

/** HS 10자리가 지금 HS부호 파일에 있는지(이름 포함). 없으면 null */
export async function hsFileLookup(code: string): Promise<HsFileRow | null> {
  return (await hsAllIndex()).get(code) ?? null;
}

/** HS 6자리 아래 10자리(번호 순, 최대 max) */
export async function hsFileUnder(hs6: string, max = 30): Promise<HsFileRow[]> {
  return [...(await hsAllIndex()).values()].filter((r) => r.code.startsWith(hs6)).sort((a, b) => a.code.localeCompare(b.code)).slice(0, max);
}

export type HsNameHit = { code: string; nameKo: string; matched: string; from: "표준품명" | "HS부호" };

/**
 * 이름으로 HS 후보 찾기: 표준품명(한글·영문)과 HS부호 한글품목명(8자리 상위 이름 포함)에서.
 * 순서: 이름이 같은 것 → 앞이 같은 것 → 들어 있는 것(같으면 짧은 이름, 번호 순). 같은 HS 는 한 번만, 최대 max.
 * 띄어쓰기·대소문자는 무시한다. 보여 줄 이름(nameKo)은 HS부호 파일의 품목명(상위 이름 › 이름), 걸린 이름은 matched.
 */
export async function hsFindByName(raw: string, max = 30): Promise<HsNameHit[]> {
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const q = norm(raw);
  if (!q) return [];
  const all = await hsAllIndex();
  const std = await hsStdNames();
  const label = (code: string) => {
    const r = all.get(code);
    return r ? `${r.parent ? `${r.parent} › ` : ""}${r.nameKo}` : "";
  };
  const cands: { code: string; matched: string; from: HsNameHit["from"]; rank: number }[] = [];
  const consider = (code: string, name: string, from: HsNameHit["from"]) => {
    const n = norm(name);
    if (!n) return;
    const rank = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : -1;
    if (rank >= 0) cands.push({ code, matched: name, from, rank });
  };
  for (const [code, ko, en] of std.rows) {
    consider(code, ko ?? "", "표준품명");
    consider(code, en ?? "", "표준품명");
  }
  for (const r of all.values()) {
    consider(r.code, r.nameKo, "HS부호");
    if (r.parent) consider(r.code, r.parent, "HS부호");
  }
  cands.sort((a, b) => a.rank - b.rank || a.matched.length - b.matched.length || a.code.localeCompare(b.code));
  const out: HsNameHit[] = [];
  const seen = new Set<string>();
  for (const c of cands) {
    if (seen.has(c.code)) continue;
    seen.add(c.code);
    out.push({ code: c.code, nameKo: label(c.code) || c.matched, matched: c.matched, from: c.from });
    if (out.length >= max) break;
  }
  return out;
}

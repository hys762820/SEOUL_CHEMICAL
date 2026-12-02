// 견적 접수 엑셀 → 수신처 목록 (1단계 정리 · 2단계 합치기). 순수 함수만 둔다(DB·파일 읽기 없음).
// 가져오기 스크립트(lib/weather/import/import-recipients.mjs)와 화면의 '수신처 추가'가 함께 쓴다.
// 시·군·구 이름과 격자는 기상청 격자표에서 만든 AREAS(lib/weather/data/areas.ts)를 기준으로 한다.
import { AREAS, type Area } from "./data/areas";

/* ───────── 시·도 ───────── */
export type SidoKey = string;
/** 17개 시·도 표준 이름 (앱 지역 키 → 짧은 이름) */
export const SIDO_SHORT: Record<SidoKey, string> = {
  seoul: "서울", busan: "부산", daegu: "대구", incheon: "인천", gwangju: "광주", daejeon: "대전", ulsan: "울산", sejong: "세종", gyeonggi: "경기",
  gangwon: "강원", chungbuk: "충북", chungnam: "충남", jeonbuk: "전북", jeonnam: "전남", gyeongbuk: "경북", gyeongnam: "경남", jeju: "제주",
};
const ALIAS: [string, SidoKey[]][] = (
  [
    ["서울특별시", ["seoul"]], ["서울시", ["seoul"]], ["서울", ["seoul"]],
    ["부산광역시", ["busan"]], ["부산시", ["busan"]], ["부산", ["busan"]],
    ["대구광역시", ["daegu"]], ["대구시", ["daegu"]], ["대구", ["daegu"]],
    ["인천광역시", ["incheon"]], ["인천시", ["incheon"]], ["인천", ["incheon"]],
    ["광주광역시", ["gwangju"]], ["대전광역시", ["daejeon"]], ["대전시", ["daejeon"]], ["대전", ["daejeon"]],
    ["울산광역시", ["ulsan"]], ["울산시", ["ulsan"]], ["울산", ["ulsan"]],
    ["세종특별자치시", ["sejong"]], ["세종시", ["sejong"]], ["세종", ["sejong"]],
    ["경기도", ["gyeonggi"]], ["경기", ["gyeonggi"]],
    ["강원특별자치도", ["gangwon"]], ["강원도", ["gangwon"]], ["강원", ["gangwon"]],
    ["충청북도", ["chungbuk"]], ["충북", ["chungbuk"]], ["충청남도", ["chungnam"]], ["충남", ["chungnam"]], ["충청도", ["chungbuk", "chungnam"]],
    ["전북특별자치도", ["jeonbuk"]], ["전라북도", ["jeonbuk"]], ["전북", ["jeonbuk"]],
    ["전남광주통합특별시", ["jeonnam", "gwangju"]], ["전라남도", ["jeonnam"]], ["전남", ["jeonnam"]], ["전라도", ["jeonbuk", "jeonnam"]],
    ["경상북도", ["gyeongbuk"]], ["경북", ["gyeongbuk"]], ["경상남도", ["gyeongnam"]], ["경남", ["gyeongnam"]], ["경상도", ["gyeongbuk", "gyeongnam"]],
    ["제주특별자치도", ["jeju"]], ["제주도", ["jeju"]], ["제주", ["jeju"]],
  ] as [string, SidoKey[]][]
).sort((a, b) => b[0].length - a[0].length);

/* ───────── 1단계: 지역 ───────── */
export type RegionStatus = "ok" | "check" | "unknown";
export type Region = {
  regionKey: SidoKey | null;
  /** 시·도 원문(격자표 이름). 예) 경기도 */
  sido: string | null;
  /** 시·군·구 (격자표 이름. 구가 있는 시를 구 없이 적었으면 '수원시'처럼 시 이름) */
  sigungu: string | null;
  areaCode: string | null;
  nx: number | null;
  ny: number | null;
  status: RegionStatus;
  /** 확인 사유 (화면·엑셀에 보임) */
  note: string | null;
};
const NONE: Region = { regionKey: null, sido: null, sigungu: null, areaCode: null, nx: null, ny: null, status: "unknown", note: "지역 미정" };

const fromArea = (a: Area, sigungu = a.name): Region => ({ regionKey: a.key, sido: a.sido, sigungu, areaCode: a.code, nx: a.nx, ny: a.ny, status: "ok", note: null });
const sidoOnly = (key: SidoKey, note: string): Region => {
  const all = AREAS.filter((x) => x.key === key);
  if (all.length === 1) return fromArea(all[0]); // 세종처럼 시·군·구가 하나뿐인 곳
  const a = all[0];
  return { ...NONE, regionKey: key, sido: a?.sido ?? null, status: "check", note };
};

/** 시·군·구 낱말 하나(+다음 낱말)로 격자표 시·군·구 찾기. 구가 있는 시는 시 단위로 돌려준다 */
function findSigungu(word: string, next: string | undefined, keys: SidoKey[] | null): { area: Area; name: string }[] {
  const pool = keys ? AREAS.filter((a) => keys.includes(a.key)) : AREAS;
  const w = word.replace(/[,.()]/g, "");
  if (!w) return [];
  const names = /(시|군|구)$/.test(w) ? [w] : [w + "시", w + "군", w + "구", w];
  for (const n of names) {
    const exact = pool.filter((a) => a.name === n);
    if (exact.length) return exact.map((a) => ({ area: a, name: a.name }));
    // 구가 있는 시: '수원시' → '수원시영통구' 등. 다음 낱말이 구 이름이면 그 구로
    if (n.endsWith("시")) {
      const sub = pool.filter((a) => a.name.startsWith(n) && a.name.length > n.length);
      if (sub.length) {
        if (next) {
          const g = sub.find((a) => a.name === n + next.replace(/[,.()]/g, ""));
          if (g) return [{ area: g, name: g.name }];
        }
        const bySido = new Map<string, Area>();
        for (const a of sub) if (!bySido.has(a.key)) bySido.set(a.key, a);
        return [...bySido.values()].map((a) => ({ area: a, name: n }));
      }
    }
  }
  return [];
}

/**
 * 주소(도-시-구) 칸을 표준 시·도·시·군·구로 바꾼다.
 * - 시·도 표기는 표준으로 ('경기도'·'경기'·'경기도화성시' → 경기)
 * - 끝에 시·군·구가 없으면 붙인다 ('수원' → '수원시')
 * - 행정구역 이름이 아닌 값('동탄')은 바꾸지 않고 '지역 확인 필요'
 * - 시·도가 없으면 시·군·구 이름으로 시·도를 찾고, 같은 이름이 여러 시·도에 있으면(강서구·중구) '지역 확인 필요'
 */
export function normRegion(text: string | null | undefined): Region | null {
  let t = (text ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t) return null;
  t = t.replace(/^\(([^)]*)\)\s*/, "$1 ").trim();
  let keys: SidoKey[] | null = null;
  for (const [alias, k] of ALIAS) {
    if (t.startsWith(alias)) {
      keys = k;
      t = t.slice(alias.length).trim();
      break;
    }
  }
  const [w1, w2] = t.split(" ");
  if (!w1) return keys && keys.length === 1 ? sidoOnly(keys[0], "시·군·구 없음") : { ...NONE, status: "check", note: `시·도 확인 필요 (${text})` };
  // 광주는 광역 단위로만 적힌 경우가 많다(구를 알 수 없음)
  if (keys?.some((k) => k === "jeonnam" || k === "gwangju") && /^광주(시|광역시)?$/.test(w1)) return sidoOnly("gwangju", "광주 구 확인 필요");
  const hit = findSigungu(w1, w2, keys);
  if (hit.length === 1) return fromArea(hit[0].area, hit[0].name);
  if (hit.length > 1) {
    const sidos = [...new Set(hit.map((h) => SIDO_SHORT[h.area.key]))].join("·");
    return keys && keys.length === 1 ? sidoOnly(keys[0], `'${w1}' 확인 필요`) : { ...NONE, status: "check", note: `'${w1}'이 여러 시·도에 있음 (${sidos})` };
  }
  if (keys && keys.length === 1) return sidoOnly(keys[0], `'${w1}'은 현재 행정구역 이름이 아님`);
  return { ...NONE, status: "check", note: `지역 확인 필요 (${text})` };
}

/** 주소(도-시-구)가 비었으면 상세주소 앞부분으로, 그래도 없으면 '지역 미정' */
export function resolveRegion(addr: string | null | undefined, detail: string | null | undefined): Region {
  const a = normRegion(addr);
  if (a) return a;
  const d = normRegion((detail ?? "").split(" ").slice(0, 3).join(" "));
  if (d && d.regionKey) return { ...d, note: d.note ? `상세주소로 판단 · ${d.note}` : "상세주소로 판단" };
  return NONE;
}

/* ───────── 1단계: 번호 ───────── */
/** 숫자만 남겨 하이픈 형식으로. 숫자가 아닌 값은 note 로 */
export function normPhones(v: string | null | undefined): { nums: string[]; note: string | null } {
  const s = (v ?? "").trim();
  if (!s) return { nums: [], note: null };
  if (/@/.test(s) || !/\d/.test(s)) return { nums: [], note: s };
  const nums: string[] = [];
  for (const part of s.split(/[,/\n]|\s{2,}/)) {
    const d = part.replace(/\D/g, "");
    if (!d) continue;
    nums.push(fmtPhone(d));
  }
  return { nums: [...new Set(nums)], note: null };
}
export function fmtPhone(d: string): string {
  if (d.startsWith("02")) return d.length === 9 ? `02-${d.slice(2, 5)}-${d.slice(5)}` : d.length === 10 ? `02-${d.slice(2, 6)}-${d.slice(6)}` : d;
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 12) return `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8)}`;
  return d;
}

/** 접수일 → YYYY-MM-DD ('2026. 1. 5.' · 날짜 값 모두) */
export function parseDate(v: unknown): string | null {
  if (v instanceof Date && !isNaN(+v)) return v.toISOString().slice(0, 10);
  const m = String(v ?? "").match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}

/* ───────── 2단계: 합치기 ───────── */
export type OrderRow = {
  /** 엑셀 줄 번호 (같은 날짜면 아래쪽 줄이 최신) */
  rowNo: number;
  date: string | null;
  name: string;
  office: string | null;
  fax: string | null;
  addr: string | null;
  detail: string | null;
};
export type Merged = {
  mergeKey: string;
  name: string;
  region: Region;
  detailAddress: string | null;
  prevAddresses: string[];
  faxCandidates: string[];
  officeCandidates: string[];
  lastOrderDate: string | null;
  notes: string[];
  rows: number;
};

const nameKey = (n: string) => n.normalize("NFC").replace(/\s+/g, "").toLowerCase();
/** 같은 수신처 판단: 이름 + 시·도 + 시·군·구 */
export const mergeKeyOf = (name: string, r: Region) => `${nameKey(name)}|${r.regionKey ?? ""}|${r.sigungu ?? ""}`;
const addrKey = (s: string) => s.normalize("NFC").replace(/\s+/g, "");

export function mergeRows(rows: OrderRow[]): Merged[] {
  const groups = new Map<string, { region: Region; rows: OrderRow[] }>();
  for (const r of rows) {
    if (!r.name.trim()) continue;
    const region = resolveRegion(r.addr, r.detail);
    const k = mergeKeyOf(r.name, region);
    const g = groups.get(k) ?? { region, rows: [] };
    g.rows.push(r);
    groups.set(k, g);
  }
  const out: Merged[] = [];
  for (const [mergeKey, g] of groups) {
    // 최신이 앞: 접수일 늦은 순, 같으면 엑셀 아래쪽 줄
    const rs = [...g.rows].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.rowNo - a.rowNo);
    const fax: string[] = [],
      office: string[] = [],
      notes: string[] = [];
    for (const r of rs) {
      const f = normPhones(r.fax),
        o = normPhones(r.office);
      f.nums.forEach((n) => !fax.includes(n) && fax.push(n));
      o.nums.forEach((n) => !office.includes(n) && office.push(n));
      if (f.note && !notes.includes(`팩스 칸: ${f.note}`)) notes.push(`팩스 칸: ${f.note}`);
      if (o.note && !notes.includes(`사무실번호 칸: ${o.note}`)) notes.push(`사무실번호 칸: ${o.note}`);
    }
    const details: string[] = [];
    for (const r of rs) {
      const d = (r.detail ?? "").replace(/\s+/g, " ").trim();
      if (d && !details.some((x) => addrKey(x) === addrKey(d))) details.push(d);
    }
    out.push({
      mergeKey,
      name: rs[0].name.replace(/\s+/g, " ").trim(),
      region: g.region,
      detailAddress: details[0] ?? null,
      prevAddresses: details.slice(1),
      faxCandidates: fax,
      officeCandidates: office,
      lastOrderDate: rs.map((r) => r.date).filter(Boolean).sort().at(-1) ?? null,
      notes,
      rows: rs.length,
    });
  }
  return out;
}

/** 수신처 번호(가명이 아닌 실제 자료용): 합치는 열쇠로 늘 같은 값 */
export function importId(mergeKey: string): string {
  let h1 = 0x811c9dc5,
    h2 = 0x1b873593;
  for (const ch of mergeKey) {
    const c = ch.codePointAt(0)!;
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return "R-" + (h1 >>> 0).toString(36).padStart(7, "0") + (h2 >>> 0).toString(36).padStart(7, "0");
}

/** 화면에서 직원이 고른 시·도 + 시·군·구 → 지역 (시 단위 '수원시'도 받음) */
export function regionFromPick(regionKey: string, sigungu: string): Region | null {
  const exact = AREAS.find((a) => a.key === regionKey && a.name === sigungu);
  if (exact) return fromArea(exact);
  const sub = AREAS.find((a) => a.key === regionKey && sigungu.endsWith("시") && a.name.startsWith(sigungu));
  return sub ? fromArea(sub, sigungu) : null;
}

/** 시·도의 시·군·구 고르기 목록: 구가 있는 시는 '수원시'(시 단위)와 각 구를 함께 */
export function sigunguChoices(regionKey: string): string[] {
  const names = AREAS.filter((a) => a.key === regionKey).map((a) => a.name);
  const out: string[] = [];
  for (const n of names) {
    const m = n.match(/^(.+?시)(.+구)$/);
    if (m && !out.includes(m[1])) out.push(m[1]);
    out.push(n);
  }
  return out;
}

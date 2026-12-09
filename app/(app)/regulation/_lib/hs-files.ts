// HS 번호 확인·이름 찾기(2026-12-05 40단계 공개 파일만, 2026-12-09 76단계부터 DB 지금 판). 서버에서만 쓴다.
// UNI-PASS(관세청 통관포털 API)는 이용약관 제15조②③·제16조②(사전 승낙 없는 영리 이용·정보 제공·상업적 이용 금지) 때문에 쓰지 않는다.
// - DB: regulation_hs_codes(공공데이터포털 "관세청_HS부호" 15049722 의 10자리 [번호, 한글품목명, 8자리 상위 이름, 영문명])와
//   regulation_hs_std_names("관세청_표준품명" 15049721 [번호, 한글·영문 표준품명])의 지금 판(regulation_hs_list_versions is_current).
//   목록 전체(1만 줄)를 읽지 않고 필요한 번호·앞자리·이름만 묻는다. 적용종료일·만료일로 거르지 않는다.
// - 비상용: 지금 판이 없거나 조회가 실패하면 저장소 JSON(hs-codes-all.json, hs-std-names.json)을 그대로 쓴다(운영 DB 에 처음 넣기 전 배포 대비).
//   비상용을 쓰면 서버 기록에만 한 줄 남기고 화면에는 표시하지 않는다(hs-codes.ts warnHsFallback).
// 둘 다 공공누리 제1유형(영리 이용 가능, 출처 표시). 새 파일 넣기는 regulation.md "HS부호 목록 갱신 방법".

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { warnHsFallback } from "./hs-codes";

type AllFile = { source: string; savedAt: string; rows: string[][] };
type StdFile = { source: string; sourceModified: string | null; savedAt: string; rows: string[][] };

export type HsFileRow = { code: string; nameKo: string; parent: string };

// ---- 지금 판 ----

type Version = { id: number; sourceFile: string; sourceModified: string | null };
type Versions = { hs: Version; std: Version };
const VERSION_TTL_MS = 60_000;
let verCache: { at: number; v: Versions | null } | null = null;

/** 지금 판 기억을 비운다(76-2b: 새 판을 저장한 바로 뒤, 화면에 새 판이 곧바로 나오게) */
export function resetHsVersionCache(): void {
  verCache = null;
}

/** 두 목록의 지금 판(1분 동안 기억). 하나라도 없거나 읽지 못하면 null(비상용 JSON) */
async function currentVersions(): Promise<Versions | null> {
  if (verCache && Date.now() - verCache.at < VERSION_TTL_MS) return verCache.v;
  let v: Versions | null = null;
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("regulation_hs_list_versions")
      .select("id, kind, source_file, source_modified")
      .eq("is_current", true);
    if (error) throw new Error(error.message);
    const pick = (kind: string): Version | null => {
      const r = (data ?? []).find((x) => x.kind === kind);
      return r ? { id: Number(r.id), sourceFile: String(r.source_file), sourceModified: r.source_modified ? String(r.source_modified).slice(0, 10) : null } : null;
    };
    const hs = pick("hs_codes");
    const std = pick("std_names");
    if (!hs || !std) throw new Error("지금 판 없음");
    v = { hs, std };
  } catch (e) {
    warnHsFallback(e instanceof Error ? e.message : String(e));
  }
  verCache = { at: Date.now(), v };
  return v;
}

// ---- 비상용 JSON ----

let allCache: Map<string, HsFileRow> | null = null;
let stdCache: StdFile | null = null;
async function jsonAll(): Promise<Map<string, HsFileRow>> {
  if (!allCache) {
    const { default: all } = (await import("./hs-codes-all.json", { with: { type: "json" } })) as { default: AllFile };
    allCache = new Map(all.rows.map((r) => [r[0] ?? "", { code: r[0] ?? "", nameKo: r[1] ?? "", parent: r[2] ?? "" }]));
  }
  return allCache;
}
async function jsonStd(): Promise<StdFile> {
  if (!stdCache) {
    const { default: std } = (await import("./hs-std-names.json", { with: { type: "json" } })) as { default: StdFile };
    stdCache = std;
  }
  return stdCache;
}

const toRow = (r: { hs10: unknown; name_ko: unknown; parent_name: unknown }): HsFileRow => ({
  code: String(r.hs10),
  nameKo: String(r.name_ko ?? ""),
  parent: String(r.parent_name ?? ""),
});

// ---- 내보내는 함수 ----

/** 두 목록의 원본 파일 이름·수정일(매일 확인의 "새 파일이 올라왔는지" 비교). 비상용이면 JSON 에 적힌 값 */
export async function hsListInfo(): Promise<{ hs: { sourceFile: string; sourceModified: string | null }; std: { sourceFile: string; sourceModified: string | null } }> {
  const v = await currentVersions();
  if (v) return { hs: { sourceFile: v.hs.sourceFile, sourceModified: v.hs.sourceModified }, std: { sourceFile: v.std.sourceFile, sourceModified: v.std.sourceModified } };
  const std = await jsonStd();
  const { HS_LIST_JSON } = await import("./hs-codes");
  return { hs: { sourceFile: HS_LIST_JSON.source, sourceModified: HS_LIST_JSON.sourceModified }, std: { sourceFile: std.source, sourceModified: std.sourceModified } };
}

/** 이 번호들 중 지금 HS부호 목록에 있는 것(번호 하나씩 묻지 않고 한 번에) */
export async function hsKnownCodes(codes: readonly string[]): Promise<Set<string>> {
  const want = [...new Set(codes.filter((c) => /^\d{10}$/.test(c)))];
  if (want.length === 0) return new Set();
  const v = await currentVersions();
  if (v) {
    const { data, error } = await createSupabaseAdminClient().from("regulation_hs_codes").select("hs10").eq("version_id", v.hs.id).in("hs10", want);
    if (!error) return new Set((data ?? []).map((r) => String(r.hs10)));
    warnHsFallback(error.message);
  }
  const all = await jsonAll();
  return new Set(want.filter((c) => all.has(c)));
}

/** HS 10자리가 지금 HS부호 목록에 있는지(이름 포함). 없으면 null */
export async function hsFileLookup(code: string): Promise<HsFileRow | null> {
  const v = await currentVersions();
  if (v) {
    const { data, error } = await createSupabaseAdminClient()
      .from("regulation_hs_codes")
      .select("hs10, name_ko, parent_name")
      .eq("version_id", v.hs.id)
      .eq("hs10", code)
      .maybeSingle();
    if (!error) return data ? toRow(data) : null;
    warnHsFallback(error.message);
  }
  return (await jsonAll()).get(code) ?? null;
}

/** 앞자리(6자리 또는 8자리) 아래 10자리(번호 순, 최대 max) */
export async function hsFileUnder(prefix: string, max = 30): Promise<HsFileRow[]> {
  if (!/^\d{2,10}$/.test(prefix)) return [];
  const v = await currentVersions();
  if (v) {
    const { data, error } = await createSupabaseAdminClient()
      .from("regulation_hs_codes")
      .select("hs10, name_ko, parent_name")
      .eq("version_id", v.hs.id)
      .like("hs10", `${prefix}%`)
      .order("hs10")
      .limit(max);
    if (!error) return (data ?? []).map(toRow);
    warnHsFallback(error.message);
  }
  return [...(await jsonAll()).values()].filter((r) => r.code.startsWith(prefix)).sort((a, b) => a.code.localeCompare(b.code)).slice(0, max);
}

export type HsNameHit = { code: string; nameKo: string; matched: string; from: "표준품명" | "HS부호" };

/**
 * 이름으로 HS 후보 찾기: 표준품명(한글·영문)과 HS부호 한글품목명(8자리 상위 이름 포함)에서.
 * 순서: 이름이 같은 것 → 앞이 같은 것 → 들어 있는 것(같으면 짧은 이름, 번호 순). 같은 HS 는 한 번만, 최대 max.
 * 띄어쓰기·대소문자는 무시한다. 보여 줄 이름(nameKo)은 HS부호 목록의 품목명(상위 이름 › 이름), 걸린 이름은 matched.
 * DB 는 regulation_hs_find_by_name(지금 판에서 걸린 이름만 돌려줌), 비상용은 JSON 전체에서 같은 규칙.
 */
export async function hsFindByName(raw: string, max = 30): Promise<HsNameHit[]> {
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const q = norm(raw);
  if (!q) return [];
  type Cand = { code: string; matched: string; from: HsNameHit["from"]; rank: number };
  let cands: Cand[] | null = null;
  let label: (code: string) => string = () => "";
  const v = await currentVersions();
  if (v) {
    const db = createSupabaseAdminClient();
    const { data, error } = await db.rpc("regulation_hs_find_by_name", { p_q: raw, p_limit: max * 5 });
    if (!error) {
      cands = ((data ?? []) as { hs10: string; matched: string; src: string; rank: number }[]).map((r) => ({
        code: String(r.hs10),
        matched: String(r.matched),
        from: r.src === "표준품명" ? "표준품명" : "HS부호",
        rank: Number(r.rank),
      }));
      const codes = [...new Set(cands.map((c) => c.code))];
      const names = new Map<string, HsFileRow>();
      if (codes.length) {
        const res = await db.from("regulation_hs_codes").select("hs10, name_ko, parent_name").eq("version_id", v.hs.id).in("hs10", codes);
        for (const r of res.data ?? []) names.set(String(r.hs10), toRow(r));
      }
      label = (code) => {
        const r = names.get(code);
        return r ? `${r.parent ? `${r.parent} › ` : ""}${r.nameKo}` : "";
      };
    } else warnHsFallback(error.message);
  }
  if (!cands) {
    const all = await jsonAll();
    const std = await jsonStd();
    label = (code) => {
      const r = all.get(code);
      return r ? `${r.parent ? `${r.parent} › ` : ""}${r.nameKo}` : "";
    };
    cands = [];
    const consider = (code: string, name: string, from: HsNameHit["from"]) => {
      const n = norm(name);
      if (!n) return;
      const rank = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : -1;
      if (rank >= 0) cands!.push({ code, matched: name, from, rank });
    };
    for (const [code, ko, en] of std.rows) {
      consider(code, ko ?? "", "표준품명");
      consider(code, en ?? "", "표준품명");
    }
    for (const r of all.values()) {
      consider(r.code, r.nameKo, "HS부호");
      if (r.parent) consider(r.code, r.parent, "HS부호");
    }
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

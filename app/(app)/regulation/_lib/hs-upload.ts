// HS 목록 파일 올리기(2026-12-09, 76-2b단계). 서버에서만 쓴다(secret 키). 화면 동작은 hs-upload-actions.ts, 화면은 _components/hs-upload-panel.tsx.
// 흐름: 서버가 보관함 regulation-hs-files 에 올릴 자리를 만든다(createSignedUploadUrl) → 브라우저가 바로 올린다 →
//   [확인] 서버가 내려받아 읽고(hs-file-read.ts) 지금 판과 비교한 결과만 돌려준다(DB 에 쓰지 않음) →
//   [저장] 판을 loading 으로 만들고 1,000줄씩 넣은 뒤(화면이 한 덩어리씩 불러 진행을 보여 줌) ready → regulation_hs_set_current.
// - 저장 막음: 종류를 모름, 필요한 열 없음, 글자가 깨짐, 줄 수가 지금보다 20% 넘게 적음. 지금 판과 같으면 저장 버튼 없음.
// - 우리 품목 번호가 없어지는 것은 막지 않는다(HS 개정 때 실제로 바뀐다). 화면에서 "확인했습니다"를 눌러야 저장된다.
// - 실패하면 그 판은 failed 로 바꾸고 넣던 줄을 지운다(지금 판은 그대로). 같은 종류 loading 판이 10분 안에 있으면 저장하지 않는다.
// - 지난 판 정리: 종류마다 지금 판과 지난 판 2개만 남기고 더 오래된 판과 그 보관함 파일을 지운다.
//   확인만 하고 저장하지 않은 보관함 파일은 다음 올리기 때 하루 지난 것부터 지운다.
// - 원본 수정일 = 저장할 때 공공데이터포털에 적힌 수정일(매일 확인의 "새 파일" 비교와 같은 값이라, 올리면 안내 띠가 사라진다).

import type { SupabaseClient } from "@supabase/supabase-js";
import { getCatalogAdapter, HS_CODE_DATASET_ID, STD_NAME_DATASET_ID } from "../_adapters/data-go-kr-catalog";
import { HsFileError, parseHsCodes, parseStdNames, readHsTable, type HsCodeEntry, type HsListKind, type HsStdEntry } from "./hs-file-read";
import { resetHsVersionCache } from "./hs-files";
import type { ListItem } from "./item-list";

export const HS_BUCKET = "regulation-hs-files";
export const HS_MAX_BYTES = 20 * 1024 * 1024;
export const HS_CHUNK = 1000;
const KIND_KO: Record<HsListKind, string> = { hs_codes: "HS부호", std_names: "표준품명" };
export const HS_PORTAL = {
  hs_codes: "https://www.data.go.kr/data/15049722/fileData.do",
  std_names: "https://www.data.go.kr/data/15049721/fileData.do",
} as const;

// ---- 지금 판 정보(접힌 칸 한 줄) ----

export type HsListStatus = { kind: HsListKind; label: string; sourceModified: string | null; rowCount: number; uploadedAt: string; uploadedBy: string | null };

/** 두 목록의 지금 판(없으면 그 종류는 빠짐) */
export async function loadHsListStatus(db: SupabaseClient): Promise<HsListStatus[]> {
  const { data, error } = await db
    .from("regulation_hs_list_versions")
    .select("kind, source_modified, row_count, uploaded_at, uploaded_by")
    .eq("is_current", true);
  if (error) return [];
  return (["hs_codes", "std_names"] as HsListKind[]).flatMap((kind) => {
    const r = (data ?? []).find((x) => x.kind === kind);
    if (!r) return [];
    const by = String(r.uploaded_by ?? "");
    return [
      {
        kind,
        label: KIND_KO[kind],
        sourceModified: r.source_modified ? String(r.source_modified).slice(0, 10) : null,
        rowCount: Number(r.row_count ?? 0),
        uploadedAt: String(r.uploaded_at),
        uploadedBy: by && by !== "seed" ? by.split("@")[0] : null, // 처음 넣기 판은 올린 사람 없이
      },
    ];
  });
}

// ---- 보관함 ----

/** 보관함 경로가 이 기능이 만든 모양인지(hs/<날짜시각>_<이름>) */
export function isHsPath(path: string): boolean {
  return /^hs\/\d{8}-\d{6}_[A-Za-z0-9._-]{1,120}$/.test(path);
}

/** 올릴 자리 만들기. 하루 지난, 판에 쓰이지 않은 파일은 먼저 지운다 */
export async function startHsUpload(db: SupabaseClient, fileName: string, size: number): Promise<{ ok: true; path: string; token: string } | { ok: false; message: string }> {
  if (!/\.(xlsx|csv)$/i.test(fileName)) return { ok: false, message: "xlsx 또는 csv 파일을 골라 주세요." };
  if (!(size > 0) || size > HS_MAX_BYTES) return { ok: false, message: "파일은 20MB까지 올릴 수 있습니다." };
  await cleanupStaleFiles(db).catch(() => undefined);
  const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .format(new Date())
    .replace(/[-: ]/g, "")
    .replace(/^(\d{8})(\d{6})$/, "$1-$2");
  // 보관함 열쇠는 영문·숫자만(한글 이름은 판의 source_file 에 원래 이름으로 남긴다)
  const safe = fileName.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+/, "").slice(-100) || "file";
  const path = `hs/${stamp}_${safe}`;
  const { data, error } = await db.storage.from(HS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, message: "올릴 자리를 만들지 못했습니다. 잠시 뒤 다시 해 주세요." };
  return { ok: true, path, token: data.token };
}

/** 하루 지난 보관함 파일 중 어느 판에도 쓰이지 않은 것(확인만 하고 저장하지 않은 파일)을 지운다 */
async function cleanupStaleFiles(db: SupabaseClient): Promise<void> {
  const { data: files } = await db.storage.from(HS_BUCKET).list("hs", { limit: 1000 });
  const { data: used } = await db.from("regulation_hs_list_versions").select("storage_path").not("storage_path", "is", null);
  const keep = new Set((used ?? []).map((r) => String(r.storage_path)));
  const dayAgo = Date.now() - 86_400_000;
  const stale = (files ?? [])
    .filter((f) => f.created_at && Date.parse(f.created_at) < dayAgo)
    .map((f) => `hs/${f.name}`)
    .filter((p) => !keep.has(p));
  if (stale.length) await db.storage.from(HS_BUCKET).remove(stale);
}

// ---- 읽기와 비교 ----

type Parsed = { kind: HsListKind; format: string; codes: HsCodeEntry[]; std: HsStdEntry[]; rows: number };
const parsedCache = new Map<string, { at: number; p: Parsed }>();

/** 보관함 파일을 내려받아 읽는다(같은 파일을 저장할 때 다시 읽지 않게 10분 기억) */
async function readUploaded(db: SupabaseClient, path: string): Promise<Parsed> {
  const hit = parsedCache.get(path);
  if (hit && Date.now() - hit.at < 600_000) return hit.p;
  const { data, error } = await db.storage.from(HS_BUCKET).download(path);
  if (error || !data) throw new HsFileError("올린 파일을 찾지 못했습니다. 파일을 다시 골라 주세요.");
  const t = readHsTable(Buffer.from(await data.arrayBuffer()));
  const p: Parsed =
    t.kind === "hs_codes"
      ? { kind: t.kind, format: t.format, codes: parseHsCodes(t.rows), std: [], rows: 0 }
      : { kind: t.kind, format: t.format, codes: [], std: parseStdNames(t.rows).entries, rows: 0 };
  p.rows = p.kind === "hs_codes" ? p.codes.length : p.std.length;
  parsedCache.set(path, { at: Date.now(), p });
  return p;
}

/** 지금 판의 줄 전부(비교용, 1,000줄씩) */
async function currentRows(db: SupabaseClient, kind: HsListKind): Promise<{ versionId: number | null; rows: { hs10: string; name: string }[] }> {
  const { data: v } = await db.from("regulation_hs_list_versions").select("id").eq("kind", kind).eq("is_current", true).maybeSingle();
  if (!v) return { versionId: null, rows: [] };
  const table = kind === "hs_codes" ? "regulation_hs_codes" : "regulation_hs_std_names";
  const cols = kind === "hs_codes" ? "hs10, name_ko" : "hs10, name_ko, name_en";
  const rows: { hs10: string; name: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(cols).eq("version_id", v.id).order("hs10").range(from, from + 999);
    if (error) throw new Error(`지금 판 읽기 실패: ${error.message}`);
    for (const r of (data ?? []) as unknown as { hs10: string; name_ko: string; name_en?: string }[]) {
      rows.push({ hs10: String(r.hs10), name: kind === "hs_codes" ? String(r.name_ko ?? "") : `${r.name_ko ?? ""}|${r.name_en ?? ""}` });
    }
    if ((data ?? []).length < 1000) break;
  }
  return { versionId: Number(v.id), rows };
}

export type HsCheck = {
  ok: boolean; // 읽기 성공
  kind: HsListKind | null;
  kindLabel: string;
  format: string;
  rows: number;
  currentRows: number;
  diffPct: number | null; // 지금 판 대비 줄 수 차이(%)
  added: number;
  removed: number;
  renamed: number;
  examples: { added: string[]; removed: string[]; renamed: string[] };
  ourRemoved: { code: string; item: string }[]; // 우리 품목 번호 중 새 파일에 없는 것
  warnings: string[]; // 저장은 되지만 "확인했습니다"를 눌러야 하는 주의(예: 엑셀 기본 CSV 로 저장해 글자가 깨짐)
  same: boolean; // 지금 판과 같음
  blocked: string | null; // 저장 막는 이유(쉬운 말)
  sourceModified: string | null; // 포털에 적힌 원본 수정일(저장할 때 판에 남김)
  summary: string; // 판 note 한 줄
};

const emptyCheck = (blocked: string): HsCheck => ({
  ok: false,
  kind: null,
  kindLabel: "",
  format: "",
  rows: 0,
  currentRows: 0,
  diffPct: null,
  added: 0,
  removed: 0,
  renamed: 0,
  examples: { added: [], removed: [], renamed: [] },
  ourRemoved: [],
  warnings: [],
  same: false,
  blocked,
  sourceModified: null,
  summary: "",
});

/** [확인]: 읽고 지금 판과 비교(DB 에 쓰지 않음) */
export async function checkHsUpload(db: SupabaseClient, path: string, items: readonly ListItem[]): Promise<HsCheck> {
  let p: Parsed;
  try {
    p = await readUploaded(db, path);
  } catch (e) {
    return emptyCheck(e instanceof HsFileError ? e.message : "파일을 읽지 못했습니다. 엑셀에서 'CSV UTF-8'로 저장하거나 받은 xlsx 그대로 올려 주세요.");
  }
  const cur = await currentRows(db, p.kind);
  const newMap = new Map<string, string>();
  if (p.kind === "hs_codes") for (const e of p.codes) newMap.set(e.hs10, e.nameKo);
  else for (const e of p.std) newMap.set(e.hs10, [newMap.get(e.hs10), `${e.nameKo}|${e.nameEn}`].filter(Boolean).sort().join(" / "));
  const curMap = new Map<string, string>();
  if (p.kind === "hs_codes") for (const r of cur.rows) curMap.set(r.hs10, r.name);
  else for (const r of cur.rows) curMap.set(r.hs10, [curMap.get(r.hs10), r.name].filter(Boolean).sort().join(" / "));
  const added = [...newMap.keys()].filter((c) => !curMap.has(c));
  const removed = [...curMap.keys()].filter((c) => !newMap.has(c));
  const renamed = [...newMap.keys()].filter((c) => curMap.has(c) && curMap.get(c) !== newMap.get(c));
  const nameOf = (c: string, m: Map<string, string>) => `${c} ${(m.get(c) ?? "").split(" / ")[0].replace(/\|.*$/, "")}`.trim();
  // 우리 품목 번호(후보 10자리 전부) 중 새 HS부호 파일에 없는 것. 표준품명 파일은 모든 번호를 담지 않아 보지 않는다
  const ourRemoved =
    p.kind === "hs_codes"
      ? items.flatMap((it) => it.hsk10.filter((h) => !newMap.has(h.code)).map((h) => ({ code: h.code, item: `${it.no}. ${it.nameKo}` })))
      : [];
  const curRows = cur.rows.length;
  const diffPct = curRows ? Math.round(((p.rows - curRows) / curRows) * 1000) / 10 : null;
  const same = curRows > 0 && p.rows === curRows && added.length === 0 && removed.length === 0 && renamed.length === 0;
  const blocked = curRows > 0 && p.rows < curRows * 0.8 ? `줄 수가 지금보다 ${Math.abs(diffPct ?? 0)}% 적습니다(지금 ${curRows.toLocaleString()}줄, 새 파일 ${p.rows.toLocaleString()}줄). 받은 파일이 맞는지 확인해 주세요.` : null;
  let sourceModified: string | null = null;
  try {
    sourceModified = (await getCatalogAdapter().getDataset(p.kind === "hs_codes" ? HS_CODE_DATASET_ID : STD_NAME_DATASET_ID)).modified;
  } catch {
    sourceModified = null; // 포털을 읽지 못하면 비워 둔다
  }
  // 엑셀 기본 "CSV"(EUC-KR)는 표에 없는 글자(∙ é 일부 한자 등)를 "?"로 바꾼다. 읽기는 되지만 이름이 깨질 수 있어 알린다
  const warnings =
    p.format === "csv-euckr"
      ? [
          `엑셀 기본 'CSV'로 저장한 파일이라 일부 글자가 깨질 수 있습니다${renamed.length ? `(이름 바뀜 ${renamed.length}개 중 일부가 이 때문일 수 있음)` : ""}. 'CSV UTF-8'로 다시 저장하거나 받은 xlsx 를 그대로 올리는 것이 좋습니다.`,
        ]
      : [];
  const summary = `줄 ${curRows}→${p.rows}${diffPct != null ? `(${diffPct >= 0 ? "+" : ""}${diffPct}%)` : ""}, 새로 생김 ${added.length} · 없어짐 ${removed.length} · 이름 바뀜 ${renamed.length}${ourRemoved.length ? `, 우리 품목 번호 없어짐 ${ourRemoved.length}` : ""}`;
  return {
    ok: true,
    kind: p.kind,
    kindLabel: KIND_KO[p.kind],
    format: p.format,
    rows: p.rows,
    currentRows: curRows,
    diffPct,
    added: added.length,
    removed: removed.length,
    renamed: renamed.length,
    examples: {
      added: added.slice(0, 5).map((c) => nameOf(c, newMap)),
      removed: removed.slice(0, 5).map((c) => nameOf(c, curMap)),
      renamed: renamed.slice(0, 5).map((c) => `${c} ${nameOf(c, curMap).slice(11)} → ${nameOf(c, newMap).slice(11)}`),
    },
    ourRemoved,
    warnings,
    same,
    blocked,
    sourceModified,
    summary,
  };
}

// ---- 저장(seed-hs-list.mjs 도 같은 함수를 쓴다) ----

/** 판의 줄 → 표에 넣을 모양 */
export function hsInsertRows(kind: HsListKind, versionId: number, codes: readonly HsCodeEntry[], std: readonly HsStdEntry[]): Record<string, unknown>[] {
  return kind === "hs_codes"
    ? codes.map((e) => ({ version_id: versionId, hs10: e.hs10, name_ko: e.nameKo, parent_name: e.parent, name_en: e.nameEn, starts_on: e.startsOn, ends_on: e.endsOn }))
    : std.map((e) => ({ version_id: versionId, hs10: e.hs10, name_ko: e.nameKo, name_en: e.nameEn, starts_on: e.startsOn, ends_on: e.endsOn }));
}

/** 판 만들기(loading). 같은 종류 loading 판이 10분 안에 있으면 멈춘다 */
export async function createHsVersion(
  db: SupabaseClient,
  v: { kind: HsListKind; sourceFile: string; sourceModified: string | null; storagePath: string | null; uploadedBy: string; note: string },
): Promise<number> {
  const since = new Date(Date.now() - 600_000).toISOString();
  const { data: busy } = await db.from("regulation_hs_list_versions").select("id").eq("kind", v.kind).eq("status", "loading").gte("uploaded_at", since).limit(1);
  if ((busy ?? []).length) throw new HsFileError("다른 저장이 진행 중입니다. 잠시 뒤 다시 해 주세요.");
  const { data, error } = await db
    .from("regulation_hs_list_versions")
    .insert({ kind: v.kind, source_file: v.sourceFile, source_modified: v.sourceModified, storage_path: v.storagePath, row_count: 0, status: "loading", uploaded_by: v.uploadedBy, note: v.note })
    .select("id")
    .single();
  if (error || !data) throw new Error(`판 만들기 실패: ${error?.message ?? "응답 없음"}`);
  return Number(data.id);
}

/** 줄 넣기 한 덩어리 */
export async function insertHsChunk(db: SupabaseClient, kind: HsListKind, rows: Record<string, unknown>[]): Promise<void> {
  const { error } = await db.from(kind === "hs_codes" ? "regulation_hs_codes" : "regulation_hs_std_names").insert(rows);
  if (error) throw new Error(`줄 넣기 실패: ${error.message}`);
}

/** 다 넣은 판: 줄 수를 확인하고 ready → 지금 판으로 옮기고 지난 판 정리 */
export async function finishHsVersion(db: SupabaseClient, kind: HsListKind, versionId: number, expected: number): Promise<void> {
  const { count, error: ce } = await db
    .from(kind === "hs_codes" ? "regulation_hs_codes" : "regulation_hs_std_names")
    .select("version_id", { count: "exact", head: true })
    .eq("version_id", versionId);
  if (ce) throw new Error(`넣은 줄 세기 실패: ${ce.message}`);
  if ((count ?? 0) !== expected) throw new Error(`넣은 줄 수가 맞지 않습니다(${count ?? 0}/${expected})`);
  const { error: ue } = await db.from("regulation_hs_list_versions").update({ status: "ready", row_count: expected }).eq("id", versionId);
  if (ue) throw new Error(`판 마치기 실패: ${ue.message}`);
  const { error: re } = await db.rpc("regulation_hs_set_current", { p_version_id: versionId });
  if (re) throw new Error(`지금 판 옮기기 실패: ${re.message}`);
  resetHsVersionCache();
  await pruneHsVersions(db, kind).catch(() => undefined);
}

/** 실패한 판: failed 로 바꾸고 넣던 줄을 지운다(지금 판은 그대로) */
export async function failHsVersion(db: SupabaseClient, kind: HsListKind, versionId: number, why: string): Promise<void> {
  await db.from(kind === "hs_codes" ? "regulation_hs_codes" : "regulation_hs_std_names").delete().eq("version_id", versionId);
  await db.from("regulation_hs_list_versions").update({ status: "failed", note: why.slice(0, 300) }).eq("id", versionId).eq("is_current", false);
}

/** 종류마다 지금 판과 지난 판 2개만 남기고 더 오래된 판(넣던 줄은 cascade)과 그 보관함 파일을 지운다 */
async function pruneHsVersions(db: SupabaseClient, kind: HsListKind): Promise<void> {
  const { data } = await db.from("regulation_hs_list_versions").select("id, is_current, status, storage_path, uploaded_at").eq("kind", kind).order("id", { ascending: false });
  const since = Date.now() - 600_000;
  const past = (data ?? []).filter((r) => !r.is_current && !(r.status === "loading" && Date.parse(String(r.uploaded_at)) > since));
  const keep = new Set(past.filter((r) => r.status === "ready").slice(0, 2).map((r) => r.id));
  const drop = past.filter((r) => !keep.has(r.id));
  if (drop.length === 0) return;
  await db.from("regulation_hs_list_versions").delete().in("id", drop.map((r) => r.id));
  const paths = drop.map((r) => r.storage_path).filter((p): p is string => Boolean(p));
  if (paths.length) await db.storage.from(HS_BUCKET).remove(paths);
}

/** 저장 시작: 다시 확인하고(화면 값을 믿지 않음) 판을 만든다. 넣을 줄 수를 돌려준다 */
export async function startHsSave(
  db: SupabaseClient,
  path: string,
  originalName: string,
  acknowledged: boolean,
  email: string,
  items: readonly ListItem[],
): Promise<{ versionId: number; kind: HsListKind; total: number }> {
  const c = await checkHsUpload(db, path, items);
  if (!c.ok || !c.kind) throw new HsFileError(c.blocked ?? "파일을 읽지 못했습니다.");
  if (c.blocked) throw new HsFileError(c.blocked);
  if (c.same) throw new HsFileError("지금 판과 같습니다. 저장할 것이 없습니다.");
  if ((c.ourRemoved.length || c.warnings.length) && !acknowledged) throw new HsFileError("주의할 내용을 확인했다고 표시해 주세요.");
  const name = originalName.replace(/[\\/]/g, "_").slice(0, 200) || path.split("/").pop()!;
  const versionId = await createHsVersion(db, { kind: c.kind, sourceFile: name, sourceModified: c.sourceModified, storagePath: path, uploadedBy: email, note: c.summary });
  return { versionId, kind: c.kind, total: c.rows };
}

/** 저장 한 덩어리(from 부터 1,000줄). 다음 시작 위치를 돌려준다 */
export async function saveHsChunk(db: SupabaseClient, path: string, kind: HsListKind, versionId: number, from: number): Promise<number> {
  const p = await readUploaded(db, path);
  if (p.kind !== kind) throw new Error("파일 종류가 바뀌었습니다");
  const rows = hsInsertRows(kind, versionId, p.codes.slice(from, from + HS_CHUNK), p.std.slice(from, from + HS_CHUNK));
  if (rows.length) await insertHsChunk(db, kind, rows);
  return from + rows.length;
}

/** 저장 마치기 */
export async function finishHsSave(db: SupabaseClient, path: string, kind: HsListKind, versionId: number): Promise<number> {
  const p = await readUploaded(db, path);
  await finishHsVersion(db, kind, versionId, p.rows);
  parsedCache.delete(path);
  return p.rows;
}

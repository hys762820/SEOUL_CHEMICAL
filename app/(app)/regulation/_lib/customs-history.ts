// 세관장확인 고시 별표(HSK 10자리별 수입요건 표)의 지난 판끼리 비교해, 우리 품목의 실제 과거 수입요건 변경을 만든다.
// 터미널 실행 파일(load-history.mjs --list-customs/--add-customs/--remove-customs)에서만 쓴다(파일 읽기·쓰기 있음).
//
// 1) 판 목록: 행정규칙 목록(target=admrul, nw=1 현행 + nw=2 연혁)에서 고시 이름이 정확히 같은 판.
//    from(2025-01-01) 이후 발령된 판과 그 바로 앞 판 하나.
// 2) 판마다 행정규칙 본문 조회(target=admrul&ID=일련번호)의 첨부파일 중
//    이름에 "개정전문"과 "HSK 10단위로 연계되는 물품의 수입요건"이 있는 .xlsx 를 고른다(6-1 조사의 규칙).
//    표 자리는 이름에서 읽는다: 2026-07 판은 "별표 2의2", 그 전 판은 "별표 2 나. (2)"/"(3)".
//    API가 준 링크만 받고, 받은 파일은 저장소 밖 cacheDir 에 둔다(이미 있으면 다시 받지 않는다).
// 3) 표 칸: A 품목번호(0000.00-0000), B 품명, C 수입요건, D 관계법령. 머리줄은 "품목번호"로 찾는다.
// 4) 같은 줄 기준: HS 10자리 + 관계법령. 비교 칸: 수입요건(셀 원문 전부), 품명.
//    매일 비교(regulation_customs_requirements)의 기준 hs_code + law_code + agency_code + document_name 중
//    표에는 법령 코드·기관·서류가 없어서, 표에 있는 hs_code + 법령 이름(관계법령)으로 맞춘다. 표에서 법령 하나는 한 줄이다.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AdmrulDetail, LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import { customsApplies } from "./applicability";
import type { Applies } from "./applicability";
import type { ItemLookup } from "./regulation-check";
import { readFirstSheet } from "./xlsx-lite";

/** 과거 이력 줄 표시: 매일 비교의 칸 이름 앞에 붙인다(새 칸 없이 구분하고, 원래 칸 이름도 남긴다). */
export const PAST_PREFIX = "[과거 이력] ";

export const CUSTOMS_NOTICE_NAME = "관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시";
const CUSTOMS_NOTICE_QUERY = "세관장확인물품 및 확인방법 지정고시";
const TABLE_NAME_RE = /HSK\s*10단위로\s*연계되는\s*물품의\s*수입요건/;

export type TableVersion = {
  serialNo: string;
  promulgatedOn: string; // 발령일 YYYY-MM-DD
  promulgationNo: string;
  effectiveOn: string | null; // 그 고시 판의 시행일
  location: string; // 표 자리: "별표 2의2" / "별표 2 나. (3)" …
  attachmentName: string;
  url: string; // OC 없는 공개 링크
};

export type RequirementRow = { hsCode: string; lawName: string; itemName: string; requirement: string };

export type LoadedTable = {
  version: TableVersion;
  file: { path: string; bytes: number; cached: boolean; format: string };
  totalRows: number; // 품목번호가 있는 줄
  ours: Map<string, RequirementRow>; // `${hsCode}|${lawName}`
};

export type PastChange = {
  source: "customs";
  change_type: "추가" | "삭제" | "값 변경";
  item_no: number | null;
  name_ko: string | null;
  key: string; // HS 10자리
  field: string; // PAST_PREFIX + 매일 비교 형식의 칸 이름
  before_value: string | null;
  after_value: string | null;
  applies: Applies;
  reviewed: false;
  detected_at: string; // 그 판 발령일 09:00 서울
  revised_on: string; // 개정일 = 그 고시 판의 발령일
  effective_on: string | null; // 시행일 = 그 고시 판의 시행일
};

/** 6-1 조사 규칙: 첨부파일 중 "개정전문" + "HSK 10단위로 연계되는 물품의 수입요건" + .xlsx */
export function selectRequirementTable(detail: AdmrulDetail): { location: string; name: string; url: string } | null {
  const hit = detail.attachments.find((a) => /개정전문/.test(a.name) && TABLE_NAME_RE.test(a.name) && /\.xlsx$/i.test(a.name));
  if (!hit) return null;
  const loc = hit.name.match(/별표\s*2의2|별표\s*2\s*나\.\s*\(\d\)/)?.[0]?.replace(/\s+/g, " ") ?? "알 수 없음";
  return { location: loc, name: hit.name, url: hit.url };
}

/** 고시의 판들(이름이 정확히 같은 것, 일련번호마다 하나): from 이후 판 + 그 바로 앞 판. 발령일 오름차순. */
export async function listNoticeVersions(adapter: LawAdapter, from: string): Promise<LawVersion[]> {
  const all = await adapter.searchHistory("admrul", CUSTOMS_NOTICE_QUERY);
  const byKey = new Map<string, LawVersion>();
  for (const v of all) if (v.name === CUSTOMS_NOTICE_NAME && !byKey.has(v.versionKey)) byKey.set(v.versionKey, v);
  const sorted = [...byKey.values()].sort((a, b) => (a.promulgatedOn ?? "").localeCompare(b.promulgatedOn ?? ""));
  const first = sorted.findIndex((v) => (v.promulgatedOn ?? "") >= from);
  if (first < 0) return [];
  return sorted.slice(Math.max(0, first - 1));
}

/** 판의 표 xlsx를 받아(또는 저장된 것을 써서) 우리 코드 줄만 읽는다. */
export async function loadTable(
  adapter: LawAdapter,
  v: LawVersion,
  cacheDir: string,
  ourCodes: Set<string>,
): Promise<LoadedTable> {
  const detail = await adapter.getAdmrulDetail(v.versionKey);
  const pick = selectRequirementTable(detail);
  if (!pick) {
    throw new Error(
      `${v.promulgatedOn} 판(일련번호 ${v.versionKey})에서 HSK 10자리별 수입요건 xlsx 첨부를 찾지 못했습니다. 첨부: ${detail.attachments.map((a) => a.name).join(", ") || "없음"}`,
    );
  }
  const version: TableVersion = {
    serialNo: v.versionKey,
    promulgatedOn: v.promulgatedOn ?? "",
    promulgationNo: v.promulgationNo,
    effectiveOn: v.effectiveOn,
    location: pick.location,
    attachmentName: pick.name,
    url: pick.url,
  };

  // 저장된 파일: "<발령일8자리>_<발령번호>_" 로 시작하고 HSK 수입요건 xlsx 인 것(6-1 조사 때 받은 파일 포함)
  mkdirSync(cacheDir, { recursive: true });
  const prefix = `${version.promulgatedOn.replaceAll("-", "")}_${version.promulgationNo}_`;
  const existing = readdirSync(cacheDir).find(
    (f) => f.startsWith(prefix) && /HSK.*수입요건/.test(f) && /개정전문/.test(f) && /\.xlsx$/i.test(f),
  );
  let filePath: string;
  let cached = true;
  if (existing) {
    filePath = path.join(cacheDir, existing);
  } else {
    const got = await adapter.downloadFile(pick.url);
    filePath = path.join(cacheDir, `${prefix}첨부_${pick.name.replace(/[\\/:*?"<>|\s]+/g, "_")}`);
    writeFileSync(filePath, got.bytes);
    cached = false;
  }
  const buf = readFileSync(filePath);
  const format = buf.subarray(0, 4).toString("hex") === "504b0304" ? "xlsx(zip)" : "알 수 없음";
  const { totalRows, ours } = parseRequirementTable(readFirstSheet(buf), ourCodes);
  return { version, file: { path: filePath, bytes: buf.length, cached, format }, totalRows, ours };
}

/** 표에서 우리 코드 줄만. 칸은 머리줄(품목번호·품명·수입요건·관계법령)로 찾는다. */
export function parseRequirementTable(rows: string[][], ourCodes: Set<string>) {
  const norm = (s: string) => s.replace(/\s+/g, "");
  const headerIdx = rows.findIndex((r) => r.some((c) => norm(c) === "품목번호"));
  if (headerIdx < 0) throw new Error('표에서 "품목번호" 머리줄을 찾지 못했습니다.');
  const header = rows[headerIdx].map(norm);
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`표 머리줄에 "${name}" 칸이 없습니다: ${rows[headerIdx].join(" | ")}`);
    return i;
  };
  const C = { code: col("품목번호"), item: col("품명"), req: col("수입요건"), law: col("관계법령") };
  const ours = new Map<string, RequirementRow>();
  let totalRows = 0;
  for (const r of rows.slice(headerIdx + 1)) {
    const code = (r[C.code] ?? "").replace(/\D/g, "");
    if (code.length !== 10) continue;
    totalRows++;
    if (!ourCodes.has(code)) continue;
    const lawName = (r[C.law] ?? "").trim();
    const key = `${code}|${lawName}`;
    if (ours.has(key)) throw new Error(`같은 줄 기준(코드+관계법령)이 겹칩니다: ${key}`);
    ours.set(key, { hsCode: code, lawName, itemName: clean(r[C.item] ?? ""), requirement: clean(r[C.req] ?? "") });
  }
  return { totalRows, ours };
}

/** 줄바꿈을 \n 으로 맞추고 앞뒤 공백만 지운다(글자는 자르지 않는다). */
function clean(s: string): string {
  return s.replace(/\r\n?/g, "\n").trim();
}

function summary(r: RequirementRow): string {
  return `${r.lawName} / 수입요건: ${r.requirement}`;
}

/** 두 판 비교: 추가·삭제·값 변경(수입요건, 품명). 매일 비교와 같은 해당 여부(applicability.ts). */
export function compareTables(prev: LoadedTable, next: LoadedTable, lookup: ItemLookup): PastChange[] {
  const out: PastChange[] = [];
  const detectedAt = `${next.version.promulgatedOn}T09:00:00+09:00`;
  const base = (r: RequirementRow) => {
    const item = lookup.get(r.hsCode);
    return {
      source: "customs" as const,
      item_no: item?.no ?? null,
      name_ko: item?.nameKo ?? null,
      key: r.hsCode,
      applies: customsApplies(r.hsCode, r.lawName),
      reviewed: false as const,
      detected_at: detectedAt,
      revised_on: next.version.promulgatedOn,
      effective_on: next.version.effectiveOn,
    };
  };
  for (const [k, r] of next.ours) {
    const old = prev.ours.get(k);
    if (!old) {
      out.push({ ...base(r), change_type: "추가", field: `${PAST_PREFIX}${r.lawName}`, before_value: null, after_value: summary(r) });
      continue;
    }
    if (old.requirement !== r.requirement) {
      out.push({ ...base(r), change_type: "값 변경", field: `${PAST_PREFIX}${r.lawName} > 수입요건`, before_value: old.requirement, after_value: r.requirement });
    }
    if (old.itemName !== r.itemName) {
      out.push({ ...base(r), change_type: "값 변경", field: `${PAST_PREFIX}${r.lawName} > 품명`, before_value: old.itemName, after_value: r.itemName });
    }
  }
  for (const [k, old] of prev.ours) {
    if (!next.ours.has(k)) {
      out.push({ ...base(old), change_type: "삭제", field: `${PAST_PREFIX}${old.lawName}`, before_value: summary(old), after_value: null });
    }
  }
  return out.sort((a, b) => a.key.localeCompare(b.key) || a.field.localeCompare(b.field));
}

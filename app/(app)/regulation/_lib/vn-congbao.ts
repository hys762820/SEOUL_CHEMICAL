// 베트남 정부 전자관보(vn-congbao, 2026-12-08 63단계): 제목에서 우리 품목 찾기, 기관 이름, vn-vanban 과 같은 문서 번호 겹침.
// 서버에서만 쓴다(overseas-check.ts 매일·올해 이력, broad-rematch.ts 품목 추가 때 재매칭, overseas-screen.ts 화면 겹침 숨김).
//
// 품목 찾기(제목 + 문서 번호 글자):
// - 이름: 지금 품목 목록의 베트남어 이름·다른 표기(itemOverseasTerms vi, VI_ALT 포함), 영어 이름·다른 이름(itemOverseasTerms en).
//   베트남어는 성조 무시·단어 단위(viTitleHas), 영어는 단어 단위(titleHas).
// - HS: 품목 HS 6자리·HSK 8자리를 점 있는/없는 표기로(3102.10 / 310210 / 3102.10.00 / 31021000). 4자리(호)는 숫자만으로는
//   연도·번호와 섞여서 앞에 "HS"·"mã"·"nhóm"·"phân nhóm" 이 있을 때만(예 "mã HS 3102", "nhóm 2815").
// 품목이 없으면 화학 전반(chem-broad.ts broadJudgeVi)으로 DB 에만 남긴다(화면 숨김, 품목 추가 때 재매칭).
// 70단계(2026-12-08): 부속표는 수출 문서에 더해 제목에 hóa chất·tiền chất 가 있는 새 문서도 연다(isCongbaoBodyTitle). 부속표에서 CAS 도 본다.
//   읽었는데 품목이 없으면 숨김("본문 확인: 품목 없음"). 같은 번호의 vn-vanban 줄(단어로만 걸린 줄)은 그 결과로 고친다(vanbanPatchFromAnnex).

import type { SupabaseClient } from "@supabase/supabase-js";
import { itemOverseasTerms } from "./overseas-names";
import type { ListItem } from "./item-list";
import { viTitleHas } from "../_adapters/overseas/common";
import { normDocNo } from "../_adapters/overseas/vn-congbao/parse";
import { BODY_NONE_LABEL, HS6_ONLY_LABEL, bodyNoneTerms, casIn, isHsTerm } from "./body-read";
import { BROAD_LABEL, isBroadTerms } from "./chem-broad";

/** 품목 하나의 HS 표기들(6·8자리, 점 있는/없는) */
function hsForms(it: ListItem): { forms: string[]; heading: string } {
  const out = new Set<string>();
  for (const c of [it.hs6, ...it.hsk10.map((h) => h.code)]) {
    const d = String(c ?? "").replace(/\D/g, "");
    if (d.length >= 6) {
      out.add(d.slice(0, 6));
      out.add(`${d.slice(0, 4)}.${d.slice(4, 6)}`);
    }
    if (d.length >= 8) {
      out.add(d.slice(0, 8));
      out.add(`${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}`);
    }
  }
  return { forms: [...out], heading: String(it.hs6 ?? "").replace(/\D/g, "").slice(0, 4) };
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 해외 문서 표(overseas-check.ts OVERSEAS_TABLE 과 같은 이름. 그 파일이 이 파일을 불러서 여기서는 글자로 둔다) */
const OVERSEAS_TABLE = "regulation_overseas_docs";
/** 영어 이름 단어 단위(대소문자 무시, overseas-check.ts titleHas 와 같은 규칙) */
const enHas = (text: string, term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(term)}(?![\\p{L}\\p{N}])`, "iu").test(text);

/** 제목(+번호)에 걸린 품목과 걸린 말. 걸린 말 예: "urê", "urea", "HS 3102.10" */
export function congbaoItemHits(title: string, number: string, items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const text = `${title} ${number}`;
  const out: { no: number; terms: string[] }[] = [];
  for (const it of items) {
    const vi = itemOverseasTerms(it, "vi").filter((t) => viTitleHas(text, t));
    const en = itemOverseasTerms(it, "en").filter((t) => !vi.some((v) => v.toLowerCase() === t.toLowerCase()) && enHas(text, t));
    const { forms, heading } = hsForms(it);
    const hs = forms.filter((f) => new RegExp(`(?<![0-9.])${esc(f)}(?![0-9])`).test(text)).map((f) => `HS ${f}`);
    if (!hs.length && /^\d{4}$/.test(heading) && new RegExp(`(?:\\bHS|\\bmã|\\bnhóm)\\s*(?:HS\\s*)?${heading}(?![0-9])`, "iu").test(text)) {
      hs.push(`HS ${heading}`);
    }
    const terms = [...vi, ...en, ...hs];
    if (terms.length) out.push({ no: it.no, terms });
  }
  return out;
}

/** doc_type "번호 · 종류" 의 번호 */
export function congbaoNumberOf(docType: string): string {
  return docType.split(" · ")[0]?.trim() ?? "";
}

/**
 * vn-vanban(베트남 정부 법령문서)에 같은 문서 번호가 켜진 줄로 있으면 그 번호(비교용) 모음(DB 읽기만).
 * 전자관보 쪽은 그 문서를 저장하지 않고(매일·올해 이력), 화면에서도 같은 번호의 전자관보 줄은 숨긴다(한 줄로 보이게).
 */
export async function loadVanbanNumbers(db: SupabaseClient): Promise<Set<string>> {
  const out = new Set<string>();
  const { data, error } = await db.from(OVERSEAS_TABLE).select("doc_type").eq("source", "vn-vanban").eq("is_active", true).limit(5000);
  if (error) throw new Error(`베트남 법령문서 번호 읽기 실패: ${error.message}`);
  for (const r of data ?? []) {
    const n = normDocNo(String(r.doc_type ?? ""));
    if (n) out.add(n);
  }
  return out;
}

export type VanbanRow = { id: number; item_nos: number[] | null; matched_terms: string[] | null };

/** vn-vanban 켜진 줄을 문서 번호(비교용)로(70단계: 전자관보 부속표 결과로 같은 번호의 vn-vanban 줄을 판단할 때). DB 읽기만 */
export async function loadVanbanRows(db: SupabaseClient): Promise<Map<string, VanbanRow>> {
  const out = new Map<string, VanbanRow>();
  const { data, error } = await db.from(OVERSEAS_TABLE).select("id, doc_type, item_nos, matched_terms").eq("source", "vn-vanban").eq("is_active", true).limit(5000);
  if (error) throw new Error(`베트남 법령문서 번호 읽기 실패: ${error.message}`);
  for (const r of data ?? []) {
    const n = normDocNo(String(r.doc_type ?? ""));
    if (n) out.set(n, { id: Number(r.id), item_nos: (r.item_nos as number[] | null) ?? null, matched_terms: (r.matched_terms as string[] | null) ?? null });
  }
  return out;
}

/**
 * 70단계: 같은 번호의 전자관보 문서를 부속표까지 읽은 결과로 vn-vanban 줄을 고칠 값. 고칠 것이 없으면 null.
 * - vn-vanban 줄이 단어로만 걸린 줄(관련 품목 없음, 숨김 아님, 화면 "확인 필요")일 때만 고친다.
 * - 부속표에서 품목이 걸렸으면 그 품목·걸린 말("부속표 …")을 더하고, 읽었는데 품목이 없으면 숨김(화학 전반 + "본문 확인: 품목 없음").
 * - 부속표를 못 읽었거나(걸린 말에 부속표 결과가 없음) 제목으로만 걸린 문서는 그대로(null).
 */
export function vanbanPatchFromAnnex(row: VanbanRow, doc: { itemNos: number[]; matchedTerms: string[] }): { item_nos: number[]; matched_terms: string[] } | null {
  const terms = row.matched_terms ?? [];
  if ((row.item_nos ?? []).length > 0 || isBroadTerms(terms)) return null;
  const annexTerms = doc.matchedTerms.filter((t) => t.startsWith("부속표 "));
  if (doc.itemNos.length > 0 && annexTerms.length > 0) {
    // HS 코드로만 걸렸으면(이름·CAS 없음) "HS 6자리만 일치"(화면 "확인 필요")
    const hsOnly = annexTerms.every(isHsTerm);
    const add = doc.matchedTerms.filter((t) => t !== BROAD_LABEL);
    return { item_nos: [...doc.itemNos].sort((a, b) => a - b), matched_terms: [...new Set([...terms, ...add, ...(hsOnly ? [HS6_ONLY_LABEL] : [])])] };
  }
  if (doc.itemNos.length === 0 && doc.matchedTerms.includes(BODY_NONE_LABEL)) return { item_nos: [], matched_terms: bodyNoneTerms(terms) };
  return null;
}

// ---- 65단계(2026-12-08): 제목에 품목이 없는 수출 문서의 부속표(첨부 DOCX 표)에서 우리 HS·베트남어 이름 찾기 ----
// 회사는 베트남에서 사 오는 쪽이라 수출(xuất khẩu) 쪽만 연다. "nhập khẩu"(수입)만 있는 문서는 열지 않는다.

/** 부속표를 여는 제목 단어(성조 무시). 모두 "xuất khẩu" 를 품고 있어 사실상 그 말이 있으면 연다(담당자가 정한 목록 그대로 둔다) */
export const CONGBAO_EXPORT_WORDS: readonly string[] = [
  "xuất khẩu",
  "thuế xuất khẩu",
  "biểu thuế xuất khẩu",
  "hạn ngạch xuất khẩu",
  "cấm xuất khẩu",
  "tạm ngừng xuất khẩu",
];

export function isCongbaoExportTitle(title: string): boolean {
  return CONGBAO_EXPORT_WORDS.some((w) => viTitleHas(title, w));
}

/** 70단계(2026-12-08): 수출 단어와 "또는"으로 함께 여는 화학 단어(hóa chất 화학물질, tiền chất 전구물질). 성조 무시 */
export const CONGBAO_CHEM_WORDS: readonly string[] = ["hóa chất", "tiền chất"];

/** 부속표(상세 + DOCX)를 여는 제목: 수출 단어 또는 화학 단어(70단계) */
export function isCongbaoBodyTitle(title: string): boolean {
  return isCongbaoExportTitle(title) || CONGBAO_CHEM_WORDS.some((w) => viTitleHas(title, w));
}

/** 표 행의 HS 칸(첫 번째로 숫자 코드만 있는 칸) → 앞 4자리. 없으면 null */
function rowHeading(cells: string[]): string | null {
  for (const c of cells) {
    const t = c.trim();
    if (/^\d{2}\.?\d{2}(?:\.\d{2}){0,2}$/.test(t) || /^\d{4,8}$/.test(t)) return t.replace(/\D/g, "").slice(0, 4);
  }
  return null;
}

/**
 * 부속표 글자 줄(docxLines) → 걸린 품목과 걸린 말("부속표 HS 2834.21.00", "부속표 kali nitrat"). 품목마다 걸린 말은 3개까지.
 * - HS 8·6자리(점 있는/없는): 줄 안 어디든(앞뒤가 숫자가 아니어야). 4자리는 칸 하나가 4자리 숫자뿐일 때만("2501"). "1702.11.00" 의 앞부분 1702 는 아니다.
 * - 베트남어 이름(VI_ALT 포함): 그 행의 HS 칸 앞 4자리가 품목 HS 와 같거나, 행에 HS 칸이 없을 때만(다른 품목 설명 속 이름은 뺀다, 예: 종이 코팅 설명 속 glyxerin).
 * - CAS(70단계): 줄 안 어디든(앞뒤에 숫자·하이픈이 붙지 않게). 걸린 말 "부속표 CAS 7722-64-7".
 */
export function congbaoAnnexHits(lines: readonly string[], items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const out: { no: number; terms: string[] }[] = [];
  for (const it of items) {
    const { forms } = hsForms(it);
    const long = [...forms].sort((a, b) => b.length - a.length);
    const heading = String(it.hs6 ?? "").replace(/\D/g, "").slice(0, 4);
    const vi = itemOverseasTerms(it, "vi");
    const terms = new Set<string>();
    for (const line of lines) {
      if (terms.size >= 3) break;
      const cells = line.split(" | ");
      const hs = long.find((f) => new RegExp(`(?<![0-9.])${esc(f)}(?![0-9])`).test(line));
      if (hs) terms.add(`부속표 HS ${hs}`);
      else if (/^\d{4}$/.test(heading) && cells.some((c) => c.trim() === heading)) terms.add(`부속표 HS ${heading}`);
      const code = rowHeading(cells);
      if (code === null || code === heading) for (const v of vi) if (viTitleHas(line, v)) terms.add(`부속표 ${v}`);
      if (casIn(line, it.cas)) terms.add(`부속표 CAS ${it.cas}`);
    }
    if (terms.size) out.push({ no: it.no, terms: [...terms].slice(0, 3) });
  }
  return out;
}

/** 실행 기록(collection_runs note)에 남기는 마지막 문서 번호 글자. 다음 매일 실행은 이보다 큰 문서만 새 문서로 보고 부속표를 연다 */
export const CONGBAO_LAST_ID_NOTE = "전자관보 마지막 id";

/** 지난 성공 실행(vn-congbao)의 마지막 문서 번호. 기록이 없으면 null(그날 RSS 의 수출 문서를 모두 연다) */
export async function loadCongbaoLastId(db: SupabaseClient): Promise<number | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", "regulation-overseas-vn-congbao")
    .eq("success", true)
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  for (const r of data ?? []) {
    const m = String(r.note ?? "").match(new RegExp(`${CONGBAO_LAST_ID_NOTE} (\d+)`));
    if (m) return Number(m[1]);
  }
  return null;
}

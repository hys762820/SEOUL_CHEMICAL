// 베트남 정부 전자관보(vn-congbao, 2026-12-08 63단계): 제목에서 우리 품목 찾기, 기관 이름, vn-vanban 과 같은 문서 번호 겹침.
// 서버에서만 쓴다(overseas-check.ts 매일·올해 이력, broad-rematch.ts 품목 추가 때 재매칭, overseas-screen.ts 화면 겹침 숨김).
//
// 품목 찾기(제목 + 문서 번호 글자):
// - 이름: 지금 품목 목록의 베트남어 이름·다른 표기(itemOverseasTerms vi, VI_ALT 포함), 영어 이름·다른 이름(itemOverseasTerms en).
//   베트남어는 성조 무시·단어 단위(viTitleHas), 영어는 단어 단위(titleHas).
// - HS: 품목 HS 6자리·HSK 8자리를 점 있는/없는 표기로(3102.10 / 310210 / 3102.10.00 / 31021000). 4자리(호)는 숫자만으로는
//   연도·번호와 섞여서 앞에 "HS"·"mã"·"nhóm"·"phân nhóm" 이 있을 때만(예 "mã HS 3102", "nhóm 2815").
// 품목이 없으면 화학 전반(chem-broad.ts broadJudgeVi)으로 DB 에만 남긴다(화면 숨김, 품목 추가 때 재매칭).

import type { SupabaseClient } from "@supabase/supabase-js";
import { itemOverseasTerms } from "./overseas-names";
import type { ListItem } from "./item-list";
import { viTitleHas } from "../_adapters/overseas/common";
import { normDocNo } from "../_adapters/overseas/vn-congbao/parse";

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

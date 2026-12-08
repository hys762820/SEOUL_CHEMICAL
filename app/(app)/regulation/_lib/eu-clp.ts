// EU CLP 부속서 VI 개정 감시(2026-12-08, 68단계). eu-cellar 매일 실행 안에서 쓴다(overseas-check.ts). 서버에서만.
// EU 공식 위험 분류(조화 분류)는 CLP(Regulation (EC) No 1272/2008) 부속서 VI 표에 있고, 바꾸는 위임규정(ATP) 제목에는 물질 이름이 없다.
// - 매일: CLP 를 고치는 법령 목록 SPARQL 1번(어댑터 clpAmendments) → 지난 성공 실행 기록 note 의 "CLP 본 …"에 없는 CELEX 만 새 개정.
//   첫날(기록 없음)은 지금 목록을 모두 "이미 본 것"으로 채우고 본문은 열지 않는다.
// - 새 개정이 있는 날만 그 본문 HTML 1번(fetchActLines) → 표 행에서 우리 품목 CAS(그대로 표기) 또는 영어 이름(칸 조각이 통째로 같을 때만)을 찾는다.
//   걸리면 해외 규제 목록 EU 줄(걸린 말 "부속서 VI 과망간산칼륨(7722-64-7) 분류 변경"), 안 걸리면 "화학 전반"(DB 에만, 화면에 안 보임).
//   표 밖 문장에만 우리 CAS 가 나오면(삭제·정정 문장 등) 같은 EU 줄에 "부속서 VI ○○(CAS) 언급 — 본문 확인 필요". 표에서 이미 걸린 품목은 겹쳐 넣지 않는다.
// - "품목 분류 변경" 카드에는 넣지 않는다(국내 지정·HS 카드). 메일은 새 해외 문서 묶음으로 간다(다른 해외 문서와 같음).
// - 통합본(약 28MB)은 받지 않는다. 새 표·칸 없음(migration 없음).

import type { SupabaseClient } from "@supabase/supabase-js";
import { itemOverseasTerms } from "./overseas-names";
import type { ListItem } from "./item-list";

/** 실행 기록 note 에 남기는 머리 글자: "CLP 본 32020R1182,32021R0643,…" */
export const CLP_SEEN_NOTE = "CLP 본";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** note 글자 → 이미 본 CELEX. 그 글자가 없으면 null */
export function parseClpSeen(note: string | null | undefined): string[] | null {
  const m = String(note ?? "").match(new RegExp(`${CLP_SEEN_NOTE} ([0-9A-Z,()]+)`));
  return m ? m[1].split(",").filter(Boolean) : null;
}

export function clpSeenNote(celexes: readonly string[]): string {
  return `${CLP_SEEN_NOTE} ${[...new Set(celexes)].sort().join(",")}`;
}

/** 지난 성공한 eu-cellar 실행 기록의 이미 본 CLP 개정. 기록이 없으면 null(첫날) */
export async function loadClpSeen(db: SupabaseClient): Promise<string[] | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", "regulation-overseas-eu-cellar")
    .eq("success", true)
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  for (const r of data ?? []) {
    const seen = parseClpSeen(String(r.note ?? ""));
    if (seen) return seen;
  }
  return null;
}

/**
 * 법령 본문 줄(표 행은 " | ") → 걸린 품목과 걸린 말. 표 행만 본다.
 * - CAS: 품목 CAS 가 앞뒤에 숫자·하이픈 없이 그대로 있으면.
 * - 이름: 칸 글자를 ";" "," 로 나눈 조각이 품목 영어 이름(다른 이름 포함)과 통째로 같으면(대소문자 무시).
 *   "1-(4,6-dimethoxypyrimidin-2-yl)-…urea" 같은 긴 물질 이름 안의 "urea" 는 걸리지 않는다(2026-12-08 시험의 foramsulfuron).
 */
export function clpAnnexHits(lines: readonly string[], items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const out: { no: number; terms: string[] }[] = [];
  const rows = lines.filter((l) => l.includes(" | "));
  // 표 밖 문장(2026-12-08 보완): 삭제·정정이 "The entry for 7722-64-7 is deleted." 처럼 문장으로만 적힌 개정
  const prose = lines.filter((l) => !l.includes(" | "));
  for (const it of items) {
    const names = itemOverseasTerms(it, "en").map((n) => n.toLowerCase());
    const casRe = it.cas ? new RegExp(`(?<![0-9-])${esc(it.cas)}(?![0-9])`) : null;
    const hit = rows.some((r) => {
      if (casRe?.test(r)) return true;
      return r.split(" | ").some((cell) => cell.split(/[;,]/).some((part) => names.includes(part.replace(/\s+/g, " ").trim().toLowerCase())));
    });
    if (hit) out.push({ no: it.no, terms: [`부속서 VI ${it.nameKo}(${it.cas || "CAS 없음"}) 분류 변경`] });
    // 표 행에서 걸리지 않은 품목만: 표 밖 문장에 CAS 가 있으면 "언급 — 본문 확인 필요"(무엇이 바뀌었는지 문장을 읽지 않으므로 사람이 확인)
    else if (casRe && prose.some((p) => casRe.test(p))) out.push({ no: it.no, terms: [`부속서 VI ${it.nameKo}(${it.cas}) 언급 — 본문 확인 필요`] });
  }
  return out;
}

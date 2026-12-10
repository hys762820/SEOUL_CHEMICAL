// HS 번호가 HS 목록에서 없어졌을 때의 안내 문장. 매일 HS 점검은 HS부호 파일 점검(item-settings.ts hsCodeIssues)만 한다.
// 2026-12-05(40단계): UNI-PASS(관세청 통관포털 HS부호 조회 API018)로 켜진 코드를 조회하던 매일 점검을 없앴다.
//   통관포털 이용약관 제15조②③·제16조②: 사전 승낙 없는 영리 이용, 얻은 정보의 복사·제공, 상업적 이용 금지 → 회사 업무에 쓰지 않는다.
//   HS부호가 바뀐 것은 「관세ㆍ통계통합품목분류표」 고시 개정(법령 확인)과 공공데이터포털 새 HS부호·표준품명 파일 알림으로 안다.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Change } from "./regulation-check";

/**
 * 번호가 없어졌을 때 할 일(HS 10자리 바꾸기는 없앴다).
 * 추가 품목: 빼고 새 번호로 다시 추가 / 기본 28종: 관리자에게 알림.
 */
export const HS_GONE_CUSTOM =
  "이 번호가 HS 목록에서 없어졌습니다. 관세사·회사 담당자와 새 번호를 확인한 뒤, 품목을 빼고 새 번호로 다시 추가하세요.";
export const HS_GONE_BASE = "이 번호가 HS 목록에서 없어졌습니다. 관리자에게 알려 주세요.";

/** 없어진 번호 목록 → 안내 문장(추가 품목·기본 품목이 섞이면 둘 다). */
export function hsGoneAdvice(list: { custom: boolean }[]): string {
  const custom = list.some((x) => x.custom);
  const base = list.some((x) => !x.custom);
  if (custom && base) return `추가 품목: ${HS_GONE_CUSTOM} 기본 품목: ${HS_GONE_BASE}`;
  return custom ? HS_GONE_CUSTOM : HS_GONE_BASE;
}

// ---- HS 코드 변경 줄(2026-12-07, 53단계) ----
// 우리 품목의 지금 조회할 HS 코드가 HS부호 파일(hs-codes.json·hs-codes-all.json)에서 없어지거나 나뉘면 regulation_changes 에
// source "customs", field "HS 코드 변경" 한 줄을 남긴다(표 제약 안의 값이라 migration 없음). "품목 분류 변경" 카드·구분 "HS 코드"에 들어간다.
// 같은 코드·같은 내용의 줄이 이미 있으면 다시 넣지 않는다(파일을 고치기 전까지 매일 같은 줄이 생기지 않게).


export const HS_CODE_FIELD = "HS 코드 변경";

/**
 * 없어진 코드마다 한 줄. 같은 앞 8자리의 다른 코드가 파일에 있으면 "나뉨 → …", 없으면 "HS부호 파일에서 없어짐".
 * codes = 파일의 번호 전체(hs-codes.json + hs-codes-all.json), fileModified = 목록을 만든 HS부호 파일 수정일
 */
export function hsCodeChanges(issues: readonly { itemNo: number; nameKo: string; code: string }[], codes: ReadonlySet<string>, fileModified: string | null): Change[] {
  return issues.map((i) => {
    const next = [...codes].filter((c) => c !== i.code && c.slice(0, 8) === i.code.slice(0, 8)).sort();
    const file = fileModified ? ` (HS부호 파일 ${fileModified})` : "";
    return {
      source: "customs",
      change_type: "값 변경",
      item_no: i.itemNo,
      name_ko: i.nameKo,
      key: i.code,
      field: HS_CODE_FIELD,
      before_value: i.code,
      after_value: next.length ? `나뉨 → ${next.join(", ")}${file}` : `HS부호 파일에서 없어짐${file}`,
      applies: "항상",
      revised_on: fileModified,
      effective_on: null,
    };
  });
}

/** 이미 같은 코드·같은 내용으로 남긴 줄은 뺀다(DB 읽기만). 읽기 실패면 그대로 던진다 */
export async function newHsCodeChanges(db: SupabaseClient, changes: Change[]): Promise<Change[]> {
  if (changes.length === 0) return [];
  const { data, error } = await db
    .from("regulation_changes")
    .select("key, after_value")
    .eq("field", HS_CODE_FIELD)
    .in("key", changes.map((c) => c.key));
  if (error) throw new Error(`HS 코드 변경 줄 읽기 실패: ${error.message}`);
  const had = new Set((data ?? []).map((r) => `${r.key}|${r.after_value}`));
  return changes.filter((c) => !had.has(`${c.key}|${c.after_value}`));
}

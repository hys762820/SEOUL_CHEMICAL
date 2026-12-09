// 샘플 모드 (표 quote_delivery_mode · quote_delivery_sample_slots). 서버에서만 부른다 (secret 키).
// 켜면 지금 실제 기록을 따로 보관하고 샘플 기록으로 바꾼다. 끄면 샘플 기록을 보관하고 실제 기록을 되살린다 (DB 함수 하나로).
// 샘플 기능을 없앨 때: SAMPLE_FEATURE 를 false 로 바꾸면 화면에서 사라지고, 다음에 배차 화면을 열 때 샘플 기록을 모두 지운다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const SAMPLE_FEATURE = false;
export type DeliveryMode = "real" | "sample";

export async function readMode(): Promise<DeliveryMode> {
  const db = createSupabaseAdminClient();
  if (!SAMPLE_FEATURE) {
    const r = await db.rpc("quote_delivery_sample_purge", { who: "샘플 기능 끔" });
    if (r.error) throw new Error(`샘플 기록 지우기 실패: ${r.error.message}`);
    return "real";
  }
  const res = await db.from("quote_delivery_mode").select("mode").maybeSingle();
  if (res.error) throw new Error(`모드 읽기 실패: ${res.error.message}`);
  return (res.data as { mode: DeliveryMode } | null)?.mode ?? "real";
}

export async function switchMode(target: DeliveryMode, who: string): Promise<DeliveryMode> {
  if (!SAMPLE_FEATURE && target === "sample") throw new Error("샘플 기능이 꺼져 있습니다");
  const db = createSupabaseAdminClient();
  const r = await db.rpc("quote_delivery_switch_mode", { target, who });
  if (r.error) throw new Error(`모드 바꾸기 실패: ${r.error.message}`);
  return r.data as DeliveryMode;
}

/** 화면이 연 모드와 지금 모드가 다르면 저장을 막는다 (다른 사람이 모드를 바꾼 뒤 옛 화면이 저장하지 않게) */
export async function modeMismatch(expected: DeliveryMode | undefined): Promise<string | null> {
  // 모드를 안 보내는 화면은 샘플 모드 전에 연 옛 화면이다: 엉뚱한 표에 쓰지 않게 막는다
  if (!expected) return "화면이 오래됐습니다. 새로고침해 주세요.";
  const now = await readMode();
  return now === expected ? null : `다른 곳에서 ${now === "sample" ? "샘플 모드를 켰습니다" : "샘플 모드를 껐습니다"}. 새로고침해 주세요.`;
}

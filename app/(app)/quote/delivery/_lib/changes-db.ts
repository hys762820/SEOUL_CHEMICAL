// 서버에서만 쓴다 (actions.ts). 접수및견적이 연 변경 알림 함수를 secret 키로 부른다.
// 자세한 내용: app/(app)/quote/quote.md 의 '배차 변경 알림'

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { DeliveryChange } from "./changes";

/** 읽지 않은 알림 (샘플 제외, 최대 100건) */
export async function listChanges(): Promise<DeliveryChange[]> {
  const db = createSupabaseAdminClient();
  const r = await db.rpc("quote_delivery_changes_list", { payload: { unread_only: true, include_samples: false, limit: 100 } });
  if (r.error) throw new Error(`변경 알림 읽기 실패: ${r.error.message}`);
  return (Array.isArray(r.data) ? r.data : []) as DeliveryChange[];
}

/** 확인 처리. 확인한 개수 */
export async function ackChanges(ids: number[], by: string): Promise<number> {
  const db = createSupabaseAdminClient();
  const r = await db.rpc("quote_delivery_changes_ack", { payload: { ids, by } });
  if (r.error) throw new Error(`변경 알림 확인 실패: ${r.error.message}`);
  return Number(r.data) || 0;
}

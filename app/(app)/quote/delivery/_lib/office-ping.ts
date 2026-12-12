// 관리자 모드에 '바뀜' 신호 보내기 (Supabase 실시간 Broadcast, 공개 채널 delivery-office). 서버에서만 부른다 (secret 키).
// 기사님이 버튼을 누르면 관리자 화면이 20초를 기다리지 않고 바로 새로 읽게 한다.
// 신호에는 날짜만 넣는다 (고객 · 주소 · 기사 정보 없음). 실제 내용은 관리자 화면이 로그인한 채로 서버에서 읽는다.
// 실패해도 버튼 처리에는 영향이 없다 (관리자 화면은 20초마다 읽는 것도 그대로).

import { getSupabaseSecretKey, getSupabaseUrl } from "@/lib/supabase/env";
import { OFFICE_CHANNEL, OFFICE_EVENT } from "./office-channel";

export async function pingOffice(date: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  try {
    const key = getSupabaseSecretKey();
    await fetch(`${getSupabaseUrl()}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: [{ topic: OFFICE_CHANNEL, event: OFFICE_EVENT, payload: { date } }] }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // 신호를 못 보내도 관리자 화면은 20초 안에 새로 읽는다
  }
}

import { createClient } from "@supabase/supabase-js";
import { getSupabaseSecretKey, getSupabaseUrl } from "@/lib/supabase/env";
import { createRetryingFetch } from "./retry-fetch";

/**
 * 수집(예약 실행, 지금 수집, 과거 자료 받기)이 쓰는 DB 클라이언트. 공용 createSupabaseAdminClient 와 같고, 연결이 끊기면 다시 보내는 것만 다르다.
 * 공용 파일은 고칠 수 없어 입찰 폴더에 따로 둔다. 공용 쪽 설정이 바뀌면 여기도 맞춘다.
 */
export function createCollectDb() {
  return createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: createRetryingFetch() },
  });
}

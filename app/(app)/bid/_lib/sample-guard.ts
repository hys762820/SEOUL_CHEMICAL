import type { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = ReturnType<typeof createSupabaseAdminClient>;

/**
 * 지어낸 샘플 자료가 실제 자료와 섞이지 않게 막는다.
 * 샘플 구현은 빈 개발 DB에서 화면을 확인하는 용도로만 쓴다.
 */

/** 빌드해서 띄운 환경(배포 포함)인지. `next dev` 가 아니면 모두 해당한다. */
export function isBuiltEnvironment(): boolean {
  return process.env.NODE_ENV === "production";
}

/** 샘플 공고를 DB에 넣어도 되는지 확인한다. 안 되면 이유를 담아 던진다. */
export async function assertSampleCollectAllowed(db: Db): Promise<void> {
  if (isBuiltEnvironment()) {
    throw new Error("조달청 인증키(DATA_GO_KR_SERVICE_KEY)가 없어 수집할 수 없습니다. 배포 환경에서는 샘플 자료를 넣지 않습니다.");
  }
  const { count, error } = await db.from("bid_notices").select("id", { count: "exact", head: true }).eq("source", "g2b");
  if (error) throw new Error(`공고 조회 실패: ${error.message}`);
  if ((count ?? 0) > 0) {
    throw new Error("이 DB에는 실제 공고가 있어 샘플 자료를 넣지 않습니다. 조달청 인증키(DATA_GO_KR_SERVICE_KEY)를 .env.local 에 넣어 주세요.");
  }
}

/** 샘플 요약을 이 공고에 붙여도 되는지 확인한다. 실제 공고에는 지어낸 요약을 저장하지 않는다. */
export function assertSampleSummaryAllowed(noticeSource: string): void {
  if (isBuiltEnvironment() || noticeSource !== "sample") {
    throw new Error("AI 키(ANTHROPIC_API_KEY)가 없어 요약할 수 없습니다. 실제 공고에는 샘플 요약을 저장하지 않습니다.");
  }
}

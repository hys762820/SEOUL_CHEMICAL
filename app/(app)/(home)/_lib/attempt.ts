// 다른 분야 함수를 부를 때 오류를 잡아 그 카드만 "불러오지 못함"으로 보이게 한다. 오류는 서버 기록에만 남긴다.

export type Attempt<T> = { ok: true; value: T } | { ok: false };

export async function attempt<T>(label: string, run: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    console.error(`[home] ${label} 불러오기 실패:`, error instanceof Error ? error.message : error);
    return { ok: false };
  }
}

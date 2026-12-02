// 긴 값을 보여 줄 때 쓰는 줄 단위 비교(보여주기 전용, 새 패키지 없음).
// 저장된 값과 매일 비교 규칙은 건드리지 않는다. 화면(바뀐 내역)과 알림 메일 본문이 같이 쓴다.
// - 줄(\n)로 나눠 비교한다. 공백·줄바꿈만 다른 줄은 같은 줄로 본다(빈 줄은 무시).
// - 순서를 지키는 최장 공통 부분(LCS)으로 "빠진 줄"과 "새로 생긴 줄"만 고른다. 글자 단위 비교는 하지 않는다.

/** 이 글자 수를 넘으면 긴 값으로 본다. */
export const LONG_VALUE = 120;

export type LineDiff = { removed: string[]; added: string[] };

function key(line: string): string {
  return line.replace(/\s+/g, "");
}

function lines(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => key(l) !== "");
}

/** 전·후를 줄 단위로 비교해 빠진 줄과 새로 생긴 줄(원래 글자, 순서대로). */
export function diffLines(before: string, after: string): LineDiff {
  const a = lines(before);
  const b = lines(after);
  const ka = a.map(key);
  const kb = b.map(key);
  // LCS 표: dp[i][j] = a[i..], b[j..] 의 공통 줄 수
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = ka[i] === kb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const removed: string[] = [];
  const added: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (ka[i] === kb[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      removed.push(a[i++]);
    } else {
      added.push(b[j++]);
    }
  }
  while (i < a.length) removed.push(a[i++]);
  while (j < b.length) added.push(b[j++]);
  return { removed, added };
}

/** 전·후 중 하나라도 긴 값인지 */
export function isLong(...values: (string | null | undefined)[]): boolean {
  return values.some((v) => (v ?? "").length > LONG_VALUE);
}

/** 앞 LONG_VALUE 글자 + "…" (줄바꿈은 공백으로) */
export function shorten(value: string): string {
  const flat = value.replace(/\s*\n\s*/g, " ");
  return flat.length > LONG_VALUE ? `${flat.slice(0, LONG_VALUE)}…` : flat;
}

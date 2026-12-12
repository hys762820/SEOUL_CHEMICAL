// 법령 개정 변경 내역 줄의 품목 표시(2026-12-08, 70단계). 화면·메일·서버 어디서나 쓰는 순수 함수(DB·요청 없음).
// after_value = "공포 2026-04-07 제21531호 (일부개정) / 시행 2026-10-08" + 줄바꿈 + "품목 직접 관련: 가성소다" 또는 "법령 전체 개정".
// 둘째 줄이 없는 줄(70단계 전, 개정 이유를 못 받은 줄)은 표시 없음.

// 80단계: 사료검사기준 별표 5 를 못 열었을 때의 원문 확인 안내(feed-inspection.ts FEED_OPEN_FAIL_NOTE)도 둘째 줄로 본다
// 82단계: 전략물자수출입고시 별표를 못 읽었을 때의 안내(strategic-view.ts STRATEGIC_OPEN_FAIL_NOTE)도
const NOTE_RE = /^(품목 직접 관련: .+|법령 전체 개정|별표 \d+\(.+\)를 열지 못했습니다\. .+|별표를 자동으로 확인하지 못했어요\. .+)$/;

/** after_value → 판 글자와 품목 표시(없으면 null) */
export function splitLawNote(after: string | null | undefined): { text: string; note: string | null } {
  const s = after ?? "";
  const i = s.lastIndexOf("\n");
  if (i < 0) return { text: s, note: null };
  const note = s.slice(i + 1).trim();
  return NOTE_RE.test(note) ? { text: s.slice(0, i), note } : { text: s, note: null };
}

/** 판 글자에 품목 표시 줄을 붙인다(같은 표시가 이미 있으면 바꾼다) */
export function withLawNote(after: string, note: string): string {
  return `${splitLawNote(after).text}\n${note}`;
}

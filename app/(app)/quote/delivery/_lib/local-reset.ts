// 이 브라우저에 저장한 배차 기록(날짜·희망 시간·확정 노선·담당자 등)을 한 번만 비운다.
// DB 를 새로 시작할 때 RESET_ID 를 바꾸면, 각 브라우저가 배차 화면을 처음 열 때 옛 기록을 지운다
// (안 지우면 브라우저에만 남은 옛 값이 다시 DB 로 올라간다). 기사 목록은 DB 에서 다시 읽는다.

// 2026-12-05-dbonly: 배차 기록을 DB 에만 두게 바꾸면서, 브라우저에 남은 옛 사본을 지운다
const RESET_ID = "2026-12-05-dbonly";
const MARK = "seoul-chemical:delivery-reset";
const PREFIX = "seoul-chemical:delivery";

/** mode 가 바뀌어도 (샘플 모드 켜기·끄기) 한 번 비운다: 브라우저 기록이 다른 모드 표로 올라가지 않게 */
export function resetLocalOnce(mode: string): void {
  if (typeof window === "undefined") return;
  const id = `${RESET_ID}:${mode}`;
  try {
    if (window.localStorage.getItem(MARK) === id) return;
    for (const k of Object.keys(window.localStorage)) if (k.startsWith(PREFIX) && k !== MARK) window.localStorage.removeItem(k);
    window.localStorage.setItem(MARK, id);
  } catch {
    // 저장소를 못 쓰는 브라우저면 그냥 둔다
  }
}

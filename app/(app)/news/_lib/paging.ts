// 이 파일은 기사 목록 쪽 번호 계산 역할을 한다. 화면(news-board.tsx)과 자동 테스트가 함께 쓴다.

/** 쪽 번호가 많을 때 보여 줄 번호: 처음·끝·지금 쪽 앞뒤 하나씩, 사이는 "…" (예: 1 … 4 5 6 … 11) */
export function pageWindow(current: number, pages: number): (number | "gap")[] {
  const keep = new Set([0, pages - 1, current - 1, current, current + 1].filter((i) => i >= 0 && i < pages));
  const out: (number | "gap")[] = [];
  let last = -1;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i - last === 2) out.push(last + 1); // 하나만 빠지면 "…" 대신 그 번호를 보인다
    else if (i - last > 2) out.push("gap");
    out.push(i);
    last = i;
  }
  return out;
}

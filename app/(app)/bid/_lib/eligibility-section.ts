/**
 * 공고서 글자에서 '입찰참가자격' 항목을 잘라 낸다. DB와 네트워크를 쓰지 않는 함수만 둔다(테스트용).
 * - 항목은 번호 붙은 제목('3. 입찰참가자격', '4. 견적서 제출 참가 자격' 등)에서 시작해 다음 번호 제목 앞에서 끝난다.
 * - 줄바꿈은 PDF 그대로 둔다. 줄을 이으면 띄어쓰기를 짐작해야 해서 원문과 달라질 수 있다.
 */

/** 다음 제목을 못 찾으면 여기까지만 자른다 */
const MAX_LINES = 60;
const MAX_CHARS = 8000;

/** page·endPage: 항목이 시작하고 끝나는 쪽(1부터) */
export type EligibilitySection = { page: number; endPage: number; text: string };

const flat = (text: string) => text.replace(/\s+/g, "");
/** 제목이 '참가자격', '입찰서 제출 및 참가자격', '견적제출 참가자의 자격', '견적서 제출자격' 같은 꼴인지 */
const TITLE = /^[^:：]{0,12}?(참가|제출)[^:：]{0,4}자격/;
/** 글자를 뽑을 때 번호가 두 번 찍혀 '44'가 되는 PDF가 있다 */
const headingNumber = (raw: string) => {
  const n = Number(raw);
  return n >= 11 && n % 11 === 0 ? n / 11 : n;
};

/** 줄이 'N. 제목' 꼴의 큰 제목이면 번호와 제목을 준다. '1)'은 작은 항목이라 빼고, 'N 제목'(점이 빠진 꼴)과 '제목N.'(순서가 뒤집힌 꼴)도 받는다. */
function heading(line: string): { n: number; title: string } | null {
  // 점이 없으면 번호 뒤에 빈칸이 있어야 한다('4개월 이내'처럼 숫자로 시작하는 본문 줄을 제목으로 읽지 않게).
  const front = line.match(/^\s*(\d{1,2})(?:\s*[.．]\s*|\s+)([^\s\d)].*)$/);
  if (front && !/^\s*\d{1,2}\s*\)/.test(line)) return { n: headingNumber(front[1]), title: front[2] };
  const back = flat(line).match(/^([가-힣()·\s]{2,20})(\d{1,2})[.．]$/);
  if (back) return { n: headingNumber(back[2]), title: back[1] };
  return null;
}

/** PDF 쪽별 글자에서 입찰참가자격 항목을 찾는다. 못 찾으면 null */
export function findEligibilitySection(pages: string[]): EligibilitySection | null {
  const lines = pages.flatMap((text, index) => text.split("\n").map((line) => ({ line, page: index + 1 })));
  const start = lines.findIndex(({ line }) => {
    const head = heading(line);
    return !!head && TITLE.test(flat(head.title));
  });
  if (start < 0) return null;
  const n = heading(lines[start].line)!.n;
  let end = lines.findIndex(({ line }, index) => index > start && heading(line)?.n === n + 1 && /[가-힣「(【]/.test(line));
  if (end < 0) end = Math.min(lines.length, start + MAX_LINES);
  const kept = lines
    .slice(start, end)
    .map(({ line, page }) => ({ line: line.trimEnd(), page }))
    // 쪽 번호('- 3 -')와 빈 줄은 뺀다.
    .filter(({ line }) => line.trim() && !/^\s*-\s*\d+\s*-\s*$/.test(line));
  const text = kept.map(({ line }) => line).join("\n").slice(0, MAX_CHARS);
  return { page: lines[start].page, endPage: kept[kept.length - 1].page, text };
}

// 특이사항·비고 메모 정리.
//
// 접수 담당자가 한 칸에 견적·결제·배송·하차 이야기를 섞어 적는다 ("지게차 1시간 지원 , 비교견적2부 (A사,B사)").
// 배차에는 배송 일정과 하차 조건만 필요하고, 견적·단가·운임·결제·계산서·담당자 이야기는 필요 없다.
// 특히 출고지시서는 기사·창고에 가므로 비용 이야기를 넣지 않는다.
//
// 1. 메모를 조각으로 나눈다: 괄호 밖의 '/', '★', 괄호 밖의 ", " (쉼표 앞뒤 띄어쓰기). "11월3일,4일" 같은 붙은 쉼표는 나누지 않는다.
// 2. 조각마다 종류를 정한다. 숨김 → 하차 → 배송 순서로 먼저 맞는 것.
//    - 숨김: 견적, 단가, 운임, 원(금액), 결제, 입금, 계산서, 예산, 할인, 발주 예정·발주서, 담당자, 서류, 메일·팩스 전송
//    - 하차: 하차, 지게차, 지상·지하, 독차, 후진, 적재, 동 앞, 직접 가져감, 택배, 차량 톤수
//    - 배송: 날짜(월·일, 11/24), 납기·납품·배송·발송 요청, 요일 제외, 피해 주세요, 시각
//    - 나머지는 기타
// 날짜·약속 시간 읽기(notes.ts, time-window.ts)는 원래 메모 전체를 그대로 본다. 이 파일은 보여 주는 것만 정리한다.

export type MemoKind = "delivery" | "unload" | "other" | "hidden";

export const MEMO_LABEL: Record<MemoKind, string> = { delivery: "배송", unload: "하차", other: "기타", hidden: "견적·결제" };

const HIDDEN =
  /(견적|비교|단가|운임|운송비|배송료|\d\s*만?\s*원|원\s*\/|결제|결재|입금|계산서|세금|예산|할인|매입|발주\s*(?:예정|서|시)|사업자|통장|담당자|연락처|MSDS|메일|팩스|카드|홈페이지|주문일|매입처|가격)/i;
const UNLOAD = /(하차|지게차|지상|지하|독차|후진|적재|동\s*앞|동앞|입구|옆에|가져가|직접\s*수령|택배|\d(?:\.\d)?\s*톤\s*(?:차|축차|차량)|축차)/;
const DELIVERY =
  /(\d{1,2}\s*월|\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*일|납기|납품|배송|발송|도착|배차|요일|제외|피해|오전|오후|\d{1,2}\s*시(?!간))/;

export function memoKind(text: string): MemoKind {
  if (HIDDEN.test(text)) return "hidden";
  if (UNLOAD.test(text)) return "unload";
  if (DELIVERY.test(text)) return "delivery";
  return "other";
}

/** 메모 한 칸을 '/'·'★'로 나눈 덩어리, 그 안을 쉼표로 나눈 조각 */
function chunks(note: string): string[][] {
  const out: string[][] = [];
  let pieces: string[] = [];
  let depth = 0;
  let cur = "";
  const piece = () => {
    const t = cur.replace(/^[\s*·,\-]+|[\s*·,\-]+$/g, "").trim();
    if (t) pieces.push(t);
    cur = "";
  };
  const chunk = () => {
    piece();
    if (pieces.length) out.push(pieces);
    pieces = [];
  };
  for (let i = 0; i < note.length; i++) {
    const c = note[i];
    if (c === "(") depth++;
    if (c === ")") depth = Math.max(0, depth - 1);
    const slash = c === "/" && depth === 0 && !(/\d/.test(note[i - 1] ?? "") && /\d/.test(note[i + 1] ?? ""));
    const comma = c === "," && depth === 0 && (note[i + 1] === " " || note[i - 1] === " ");
    if (slash || c === "★") chunk();
    else if (comma) piece();
    else cur += c;
  }
  chunk();
  return out;
}

/** 메모 한 칸을 조각으로 나눈다 */
export function splitMemo(note: string): string[] {
  return chunks(note).flat();
}

export type Memo = Record<MemoKind, string[]>;

/**
 * 배송지 메모를 종류별로 나눈다. 같은 조각은 한 번만.
 * 쉼표로 이어 쓴 조각은 앞 조각이 견적·결제면 따라간다 ("비교견적서: A사, B사"의 "B사").
 */
export function sortMemo(notes: string[]): Memo {
  const memo: Memo = { delivery: [], unload: [], other: [], hidden: [] };
  for (const n of notes) {
    for (const ch of chunks(n)) {
      let prev: MemoKind | null = null;
      for (const part of ch) {
        let kind = memoKind(part);
        if (kind === "other" && prev === "hidden") kind = "hidden";
        if (!memo[kind].includes(part)) memo[kind].push(part);
        prev = kind;
      }
    }
  }
  return memo;
}

/** 기사·창고에 보여 줄 메모 (비용·견적·결제 빼고) */
export function fieldMemo(notes: string[]): string[] {
  const m = sortMemo(notes);
  return [...m.delivery, ...m.unload, ...m.other];
}

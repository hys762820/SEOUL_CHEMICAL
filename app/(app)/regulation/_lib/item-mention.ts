// 국내 글에서 우리 품목 찾기(2026-12-08, 70단계). 서버·실행 파일에서만 쓴다. 숨기지 않고 표시만 한다.
// - 법령 감시: 개정이 나온 날 새 판의 제·개정 이유(국가법령정보, 화면 "개정 이유 보기"와 같은 API) 1번 → 걸리면 "품목 직접 관련: 가성소다",
//   안 걸리면 "법령 전체 개정". 변경 내역 줄(regulation_changes) after_value 의 둘째 줄에 적는다(law-note.ts, migration 없음).
// - 입법·행정예고: 저장된 예고 내용(content_text, 요청 없음)으로 화면에서 "품목 언급: 가성소다" / "품목 언급 없음". 내용이 없으면 표시 없음.
// 맞추기: 품목 한글 이름(다른 이름 포함, kotra-match.ts kotraNameHit 규칙) · CAS · HS 6자리("2815.11" / "281511").

import { casIn } from "./body-read";
import type { ListItem } from "./item-list";
import { kotraItemNames, kotraNameHit } from "./kotra-match";

export type ItemMention = { no: number; nameKo: string; terms: string[] };
type MentionItem = Pick<ListItem, "no" | "nameKo" | "hs6"> & { cas?: string };

/** 글에 나온 우리 품목들(번호 순). CAS 가 없는 목록이면 이름·HS 만 본다 */
export function koItemMentions(text: string, items: readonly MentionItem[]): ItemMention[] {
  const names = kotraItemNames([...items]);
  const out: ItemMention[] = [];
  for (const it of items) {
    const t = names.filter((n) => n.no === it.no && kotraNameHit(text, n.name)).map((n) => n.name);
    if (it.cas && casIn(text, it.cas)) t.push(`CAS ${it.cas}`);
    const h6 = String(it.hs6 ?? "");
    if (/^\d{6}$/.test(h6) && new RegExp(`(?<![0-9])${h6.slice(0, 4)}\\.?${h6.slice(4)}(?![0-9])`).test(text)) t.push(`HS ${h6}`);
    if (t.length) out.push({ no: it.no, nameKo: it.nameKo, terms: [...new Set(t)] });
  }
  return out;
}

const nameList = (m: readonly ItemMention[]) => m.map((x) => x.nameKo).join(", ");

/** 법령 개정 표시: "품목 직접 관련: 가성소다, 요소" / "법령 전체 개정" */
export function lawRevisionNote(m: readonly ItemMention[]): string {
  return m.length ? `품목 직접 관련: ${nameList(m)}` : "법령 전체 개정";
}

/** 예고 표시: 내용이 없으면 null(표시 없음) */
export function noticeMentionNote(contentText: string | null | undefined, title: string, items: readonly MentionItem[]): string | null {
  if (!contentText?.trim()) return null;
  const m = koItemMentions(`${title}\n${contentText}`, items);
  return m.length ? `품목 언급: ${nameList(m)}` : "품목 언급 없음";
}

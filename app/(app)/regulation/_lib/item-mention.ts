// 국내 글에서 우리 품목 찾기(2026-12-08, 70단계). 서버·실행 파일에서만 쓴다. 숨기지 않고 표시만 한다.
// - 법령 감시: 개정이 나온 날 새 판의 제·개정 이유(국가법령정보, 화면 "개정 이유 보기"와 같은 API) 1번 → 걸리면 "품목 직접 관련: 가성소다",
//   안 걸리면 "법령 전체 개정". 변경 내역 줄(regulation_changes) after_value 의 둘째 줄에 적는다(law-note.ts, migration 없음).
// - 입법·행정예고: 저장된 예고 내용(content_text, 요청 없음)으로 화면에서 "품목 언급: 가성소다" / "품목 언급 없음". 내용이 없으면 표시 없음.
// 맞추기: 품목 한글 이름(다른 이름 포함, kotra-match.ts kotraNameHit 규칙) · CAS · HS 6자리("2815.11" / "281511").

import { chemicalIn } from "./chemical-match";
import { itemOverseasTerms } from "./overseas-names";
import { casIn } from "./body-read";
import type { ListItem } from "./item-list";
import { kotraItemNames, kotraNameHit } from "./kotra-match";

export type ItemMention = { no: number; nameKo: string; terms: string[] };
type MentionItem = Pick<ListItem, "no" | "nameKo" | "hs6"> & { cas?: string };

/** 글에 나온 우리 품목들(번호 순). CAS 가 없는 목록이면 이름·HS 만 본다 */
export function koItemMentions(text: string, items: readonly MentionItem[]): ItemMention[] {
  text = text.normalize("NFKC").replace(/[‐‑–−]/g, "-").replace(/(?<=\d)\s*-\s*(?=\d)/g, "-");
  const names = kotraItemNames([...items]);
  const out: ItemMention[] = [];
  for (const it of items) {
    const t = names.filter((n) => n.no === it.no && kotraNameHit(text, n.name)).map((n) => n.name);
    if (/[a-z]{4}/i.test(text)) {
      for (const name of itemOverseasTerms(it, "en")) {
        if (name.length >= 4 && chemicalIn(text, name)) t.push(name);
      }
    }
    if (it.cas && casIn(text, it.cas)) t.push(`CAS ${it.cas}`);
    const h6 = String(it.hs6 ?? "");
    if (h6 !== "283524" && /^\d{6}$/.test(h6) && new RegExp(`(?<![0-9])${h6.slice(0, 4)}\\.?${h6.slice(4)}(?![0-9])`).test(text)) t.push(`HS ${h6}`);
    if (t.length) out.push({ no: it.no, nameKo: it.nameKo, terms: [...new Set(t)] });
  }
  return out;
}

const nameList = (m: readonly ItemMention[]) => m.map((x) => x.nameKo).join(", ");

/** 법령 개정 표시: "품목 직접 관련: 가성소다, 요소" / "법령 전체 개정" */
export function lawRevisionNote(m: readonly ItemMention[]): string {
  return m.length ? `품목 직접 관련: ${nameList(m)}` : "법령 전체 개정";
}

export type DesignationRef = { law: string; cas: string; no: number; id: string };

// 지정고시 별표에서 추출해 저장한 물질 번호만 사용한다. 고시 이름·품목 번호·CAS가 모두 맞아야 한다.
export function noticeMentions(content: string | null, title: string, law: string,
  items: readonly MentionItem[], refs: readonly DesignationRef[]) {
  const text = (title + "\n" + (content ?? "")).normalize("NFKC").replace(/[‐‑–−]/g, "-")
    .replace(/(?<=\d)\s*-\s*(?=\d)/g, "-");
  const hits = koItemMentions(text, items);
  const ids = new Set(text.match(/(?<![\d-])\d{4}-\d{1,2}-\d{1,6}(?![\d-])/g));
  const matched: string[] = [];
  for (const ref of refs) {
    if (!ids.has(ref.id) || ref.law !== law) continue;
    const item = items.find(x => x.no === ref.no && x.cas === ref.cas);
    if (!item) continue;
    matched.push(ref.id);
    if (!hits.some(x => x.no === item.no)) hits.push({ no: item.no, nameKo: item.nameKo, terms: [ref.id] });
  }
  return {
    mentionNos: hits.map(x => x.no),
    mentionIds: [...new Set(matched)],
    mentionNote: hits.length ? (matched.length ? "고유번호 대조 포함: " : "품목 언급: ") + nameList(hits)
      : content?.trim() ? "품목 언급 없음" : null,
  };
}

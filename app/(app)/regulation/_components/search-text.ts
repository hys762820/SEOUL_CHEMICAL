// 규제 화면 검색창(2026-12-08, 61단계): 목록마다 "그 줄이 가진 글자"를 모은다. 규칙(나누기·비교)은 _lib/list-search.ts.
// 서버에서만 부른다(page.tsx 가 목록 읽기에 거르는 함수로 넘긴다). 화면에 보이는 글자와 같은 곳에서 글자를 가져온다:
// 변경 내역 = change-info.ts, 예고 = notice-view, 해외 = overseas-screen.ts 줄, 감시 중인 법령 = law-groups.ts 묶음.

import { SOURCE_INFO } from "../_lib/change-words";
import type { LawItems } from "../_lib/change-words";
import { GAZETTE_AD_FIELD, GAZETTE_CORRECTION_FIELD, gazetteLawName } from "../_lib/gazette-view";
import { isDesignationField } from "../_lib/designation-view";
import { isMfdsField } from "../_lib/mfds-view";
import { isFeedImportField } from "../_lib/feed-view";
import { isStrategicField } from "../_lib/strategic-view";
import { isSupplyField } from "../_lib/supply-view";
import { GAZETTE_SUPPLY_FIELD } from "../_lib/gazette-view";
import { haystackOf, matchesAll } from "../_lib/list-search";
import type { SearchHaystack } from "../_lib/list-search";
import type { ChangeRow } from "../_lib/screen-data";
import type { NoticeView } from "../_lib/notice-view";
import type { LawGroup } from "../_lib/law-groups";
import { changeInfo } from "./change-info";

export type SearchContext = {
  terms: string[]; // list-search.ts searchTerms
  today: string;
  itemWords: Map<number, string[]>; // 품목 번호 → 이름·별칭·CAS·HS(list-search.ts itemWordsMap)
  lawItems: Map<string, LawItems>; // 법령 이름 → 관련 품목(law-items.ts)
};

/** 관련 품목의 검색 글자: "모든 품목"이면 그 말만(모든 품목 이름을 넣으면 품목 이름 검색에 모든 품목 법령이 다 걸린다) */
function relatedWords(li: LawItems | null | undefined, ctx: SearchContext): string[] {
  if (!li) return [];
  if (li.all) return ["모든 품목"];
  return li.items.flatMap((i) => ctx.itemWords.get(i.no) ?? [i.nameKo]);
}

/** 변경 내역 한 줄(화면 changes-tab.tsx 와 같은 관련 품목 규칙) */
export function changeHaystack(c: ChangeRow, ctx: SearchContext): SearchHaystack {
  const info = changeInfo(c, ctx.today);
  const src = SOURCE_INFO[c.source];
  let items: string[];
  if (c.source === "law" && !isDesignationField(c.field)) {
    if ((c.field === GAZETTE_AD_FIELD || c.field === GAZETTE_SUPPLY_FIELD || isMfdsField(c.field) || isFeedImportField(c.field) || isStrategicField(c.field) || isSupplyField(c.field)) && c.itemNo != null) items = ctx.itemWords.get(c.itemNo) ?? [];
    else if (c.field === GAZETTE_CORRECTION_FIELD) items = relatedWords(ctx.lawItems.get(gazetteLawName(c.nameKo ?? "") ?? ""), ctx);
    else items = relatedWords(ctx.lawItems.get(c.nameKo ?? ""), ctx);
  } else {
    items = c.itemNo != null ? (ctx.itemWords.get(c.itemNo) ?? []) : [];
  }
  return haystackOf([
    info.name,
    info.kind,
    info.role,
    info.what,
    c.nameKo,
    c.field,
    c.beforeValue,
    c.afterValue,
    c.key, // 규제 줄은 HS 10자리·CAS, 법령 줄은 법령 번호
    src?.short,
    src?.label,
    ...items,
  ]);
}

/** 입법·행정예고 한 줄 */
export function noticeHaystack(n: NoticeView, ctx: SearchContext): SearchHaystack {
  return haystackOf([
    n.title,
    n.lawName,
    n.role,
    n.agency ? "행정예고" : `${n.kind}예고`,
    n.agency,
    n.ministry,
    n.department,
    ...(n.mentionIds ?? []),
    ...(n.mentionNos ?? []).flatMap(no => ctx.itemWords.get(no) ?? []),
    ...relatedWords(ctx.lawItems.get(n.lawName), ctx),
  ]);
}

/** 감시 중인 법령 묶음 한 줄 */
export function lawGroupHaystack(g: LawGroup, ctx: SearchContext): SearchHaystack {
  return haystackOf([
    g.name,
    ...g.members.map((m) => m.name),
    g.latest?.role,
    g.latest?.revisionType,
    ...relatedWords(g.related, ctx),
  ]);
}

/** 덤핑방지관세 묶음 한 줄(감시 중인 법령 보기): 묶음 이름 + 지금 규칙·잠정 고시 이름·물품·HS + 걸린 품목 */
export function antidumpingHaystack(
  ad: { name: string; rules: { name: string; goods: string; hsCodes: string[] }[]; related: LawItems | null },
  ctx: SearchContext,
): SearchHaystack {
  return haystackOf([ad.name, ...ad.rules.flatMap((r) => [r.name, r.goods, ...r.hsCodes]), ...relatedWords(ad.related, ctx)]);
}

/** 해외 문서 한 줄에서 검색에 쓰는 칸(overseas-screen.ts 가 목록 열쇠를 읽을 때 같이 읽는다) */
export type OverseasSearchDoc = {
  title: string;
  titleKo: string | null;
  countryKo: string;
  siteKo: string;
  docType: string;
  kindLabel: string;
  issuer: string;
  itemNos: number[];
  matchedTerms: string[];
};

export function overseasHaystack(d: OverseasSearchDoc, ctx: SearchContext): SearchHaystack {
  return haystackOf([
    d.title,
    d.titleKo,
    d.countryKo,
    d.siteKo,
    d.docType,
    d.kindLabel,
    d.issuer,
    ...d.matchedTerms,
    ...d.itemNos.flatMap((no) => ctx.itemWords.get(no) ?? []),
  ]);
}

/** 거르는 함수 만들기: 단어가 없으면 undefined(거르지 않음) */
export function matcher<T>(ctx: SearchContext, hay: (row: T, ctx: SearchContext) => SearchHaystack): ((row: T) => boolean) | undefined {
  if (ctx.terms.length === 0) return undefined;
  return (row: T) => matchesAll(hay(row, ctx), ctx.terms);
}

// 환경설정 서버 전용 코드. 호출하는 쪽(actions.ts)에서 먼저 로그인과 허용 목록을 확인한다.
// 입찰·뉴스·규제의 품목·키워드와 지금 켜짐 여부는 각 탭의 코드·표에서 읽기만 한다(그 표에는 쓰지 않는다).
// 켜고 끈 값과 환경설정에서 더한 품목·키워드는 settings_toggles 에만 저장한다. 그래서 지금은 각 탭의 수집·화면에 영향이 없다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { searchItemCandidates } from "../../bid/_lib/items";
import { PRODUCTS } from "../../news/_lib/keywords";
import { REGULATION_ITEMS } from "../../regulation/_lib/items";
import type { BidCandidate, ItemRow, KeywordKind, KeywordRow, ToggleTarget, Topic, TopicData } from "./types";

const TABLE = "settings_toggles";

type SavedRow = { topic: Topic; item_key: string; keyword_kind: KeywordKind | ""; keyword: string; enabled: boolean; added: boolean; sub: string };
type Saved = { values: Map<string, boolean>; added: SavedRow[] };
const keyOf = (topic: Topic, itemKey: string, kind: string, keyword: string) => `${topic}\u0000${itemKey}\u0000${kind}\u0000${keyword}`;

/** 환경설정에 저장한 값 */
async function loadSaved(): Promise<Saved> {
  const { data, error } = await createSupabaseAdminClient().from(TABLE).select("topic, item_key, keyword_kind, keyword, enabled, added, sub").order("updated_at");
  if (error) {
    console.error("[settings] 저장한 값 읽기 실패:", error.message);
    throw new Error("환경설정을 읽지 못했습니다.");
  }
  const rows = data as SavedRow[];
  return {
    values: new Map(rows.map((r) => [keyOf(r.topic, r.item_key, r.keyword_kind, r.keyword), r.enabled])),
    added: rows.filter((r) => r.added),
  };
}

type BaseItem = Omit<ItemRow, "enabled" | "keywords"> & { keywords: Omit<KeywordRow, "enabled">[] };

/** 각 탭의 값에 환경설정 값을 덮고, 환경설정에서 더한 키워드를 뒤에 붙인다. */
function withSaved(topic: Topic, saved: Saved, item: BaseItem): ItemRow {
  const have = new Set(item.keywords.map((k) => `${k.kind}\u0000${k.keyword}`));
  const extra = saved.added
    .filter((r) => r.topic === topic && r.item_key === item.key && r.keyword_kind !== "" && !have.has(`${r.keyword_kind}\u0000${r.keyword}`))
    .map((r) => ({ kind: r.keyword_kind as KeywordKind, keyword: r.keyword, tabEnabled: false, added: true }));
  return {
    ...item,
    enabled: saved.values.get(keyOf(topic, item.key, "", "")) ?? item.tabEnabled,
    keywords: [...item.keywords, ...extra].map((k) => ({ ...k, enabled: saved.values.get(keyOf(topic, item.key, k.kind, k.keyword)) ?? k.tabEnabled })),
  };
}

const unique = (values: string[]) => [...new Set(values.map((v) => v.trim()).filter(Boolean))];

/** 나라장터 입찰: bid_items + 환경설정에서 더한 품목 (키워드 없음) */
async function bidItems(saved: Saved): Promise<ItemRow[]> {
  const { data, error } = await createSupabaseAdminClient().from("bid_items").select("name, detail_item_no, is_active").order("name");
  if (error) throw new Error("입찰 품목을 읽지 못했습니다.");
  const tab = data.map((r) =>
    withSaved("bid", saved, {
      key: r.name as string,
      name: r.name as string,
      sub: (r.detail_item_no as string | null) ? `세부품명번호 ${r.detail_item_no}` : undefined,
      tabEnabled: r.is_active as boolean,
      keywords: [],
    }),
  );
  const names = new Set(tab.map((i) => i.key));
  const added = saved.added
    .filter((r) => r.topic === "bid" && r.keyword_kind === "" && !names.has(r.item_key))
    .map((r) => withSaved("bid", saved, { key: r.item_key, name: r.item_key, sub: r.sub ? `세부품명번호 ${r.sub}` : undefined, tabEnabled: false, added: true, keywords: [] }));
  return [...tab, ...added];
}

/** 뉴스: 코드 기본 품목(keywords.ts) + 화면에서 바꾼 값(news_product_overrides) + 환경설정에서 더한 키워드 */
async function newsItems(saved: Saved): Promise<ItemRow[]> {
  const { data, error } = await createSupabaseAdminClient()
    .from("news_product_overrides")
    .select("product, enabled, extra_en_terms, extra_ko_queries, extra_ko_exclude");
  if (error) throw new Error("뉴스 품목을 읽지 못했습니다.");
  const overrides = new Map(data.map((r) => [r.product as string, r]));
  return PRODUCTS.map((p) => {
    const o = overrides.get(p.ko);
    const kw = (kind: KeywordKind, words: string[]): Omit<KeywordRow, "enabled">[] => unique(words).map((keyword) => ({ kind, keyword, tabEnabled: true }));
    const extra = (column: string) => ((o?.[column as keyof typeof o] as string[] | null | undefined) ?? []);
    return withSaved("news", saved, {
      key: p.ko,
      name: p.ko,
      sub: p.en,
      tabEnabled: (o?.enabled as boolean | null | undefined) ?? p.enabled,
      keywords: [
        ...kw("en_term", [...p.enTerms, ...extra("extra_en_terms")]),
        ...kw("ko_query", [...p.koQueries, ...extra("extra_ko_queries")]),
        ...kw("ko_exclude", [...(p.koExclude ?? []), ...extra("extra_ko_exclude")]),
      ],
    });
  });
}

type Slot = { default?: string; code?: string; enabled?: boolean };

/** 규제: 기본 28종(items.ts) + 더한 품목(regulation_custom_items), 알림 켜기·HS코드 켜기는 regulation_item_settings */
async function regulationItems(saved: Saved): Promise<ItemRow[]> {
  const db = createSupabaseAdminClient();
  const [settings, custom] = await Promise.all([
    db.from("regulation_item_settings").select("item_no, alerts_enabled, code_slots"),
    db.from("regulation_custom_items").select("item_no, name_ko, cas, hsk10, is_active").eq("is_active", true).order("item_no"),
  ]);
  if (settings.error || custom.error) throw new Error("규제 품목을 읽지 못했습니다.");
  const byNo = new Map(settings.data.map((r) => [r.item_no as number, r]));
  const base = [
    ...REGULATION_ITEMS.map((i) => ({ no: i.no, name: i.nameKo, cas: i.cas, codes: i.hsk10 })),
    ...custom.data.map((r) => ({ no: r.item_no as number, name: r.name_ko as string, cas: r.cas as string, codes: (r.hsk10 as { code: string; label: string }[]) ?? [] })),
  ];
  return base.map((item) => {
    const s = byNo.get(item.no);
    const slots = Array.isArray(s?.code_slots) ? (s.code_slots as Slot[]) : null;
    // HS코드: 규제 탭에서 코드를 바꿨으면 바꾼 코드와 켜기 여부, 아니면 items.ts 후보 전부 켜짐
    const codes: Omit<KeywordRow, "enabled">[] = slots
      ? slots.filter((x) => x.code).map((x) => ({ kind: "hs_code" as const, keyword: x.code as string, tabEnabled: x.enabled !== false }))
      : item.codes.map((c) => ({ kind: "hs_code" as const, keyword: c.code, label: c.label || undefined, tabEnabled: true }));
    return withSaved("regulation", saved, {
      key: String(item.no),
      name: item.name,
      sub: item.cas ? `CAS ${item.cas}` : undefined,
      tabEnabled: (s?.alerts_enabled as boolean | undefined) ?? true,
      keywords: codes,
    });
  });
}

/** 팝업에 보일 세 주제. 한 주제를 못 읽어도 나머지는 보인다. */
export async function loadSettings(): Promise<TopicData[]> {
  const saved = await loadSaved();
  const read = async (topic: Topic, load: (s: Saved) => Promise<ItemRow[]>): Promise<TopicData> => {
    try {
      return { topic, items: await load(saved) };
    } catch (error) {
      console.error(`[settings] ${topic} 읽기 실패:`, error instanceof Error ? error.message : error);
      return { topic, items: [], error: "목록을 읽지 못했습니다. 잠시 뒤 다시 열어 보세요." };
    }
  };
  return Promise.all([read("bid", bidItems), read("news", newsItems), read("regulation", regulationItems)]);
}

function fail(what: string, message: string): never {
  console.error(`[settings] ${what} 실패:`, message);
  throw new Error(`${what}하지 못했습니다.`);
}

/** 켜기·끄기 한 줄을 저장한다. (더한 줄이면 added·sub 는 그대로 둔다) */
export async function saveToggle(target: ToggleTarget, enabled: boolean, by: string): Promise<void> {
  const { error } = await createSupabaseAdminClient()
    .from(TABLE)
    .upsert(
      { topic: target.topic, item_key: target.itemKey, keyword_kind: target.kind, keyword: target.keyword, enabled, updated_at: new Date().toISOString(), updated_by: by },
      { onConflict: "topic,item_key,keyword_kind,keyword" },
    );
  if (error) fail("저장", error.message);
}

/** 환경설정에서 품목이나 키워드를 더한다(켜진 채로). */
export async function saveAdded(target: ToggleTarget, sub: string, by: string): Promise<void> {
  const { error } = await createSupabaseAdminClient()
    .from(TABLE)
    .upsert(
      { topic: target.topic, item_key: target.itemKey, keyword_kind: target.kind, keyword: target.keyword, enabled: true, added: true, sub, updated_at: new Date().toISOString(), updated_by: by },
      { onConflict: "topic,item_key,keyword_kind,keyword" },
    );
  if (error) fail("저장", error.message);
}

/** 환경설정에서 더한 것만 지운다. 품목이면 그 품목의 줄을 모두 지운다. 각 탭에 있는 것은 지우지 않는다(끄기만 된다). */
export async function deleteAdded(target: ToggleTarget): Promise<void> {
  const db = createSupabaseAdminClient();
  if (target.kind === "") {
    const { data, error } = await db.from(TABLE).select("added").eq("topic", target.topic).eq("item_key", target.itemKey).eq("keyword_kind", "").maybeSingle();
    if (error) fail("삭제", error.message);
    if (!data?.added) throw new Error("각 탭에 있는 품목은 지울 수 없습니다. 끄기만 할 수 있습니다.");
    const { error: deleteError } = await db.from(TABLE).delete().eq("topic", target.topic).eq("item_key", target.itemKey);
    if (deleteError) fail("삭제", deleteError.message);
    return;
  }
  const { error } = await db
    .from(TABLE)
    .delete()
    .eq("topic", target.topic)
    .eq("item_key", target.itemKey)
    .eq("keyword_kind", target.kind)
    .eq("keyword", target.keyword)
    .eq("added", true);
  if (error) fail("삭제", error.message);
}

/** 입찰 품목: 이름·세부품명번호가 이미 입찰 탭이나 환경설정에 있는지 */
export async function findBidDuplicate(name: string, no: string): Promise<string | null> {
  const db = createSupabaseAdminClient();
  const [tab, added] = await Promise.all([
    db.from("bid_items").select("name, detail_item_no"),
    db.from(TABLE).select("item_key, sub").eq("topic", "bid").eq("keyword_kind", "").eq("added", true),
  ]);
  if (tab.error || added.error) fail("확인", tab.error?.message ?? added.error?.message ?? "");
  const rows = [
    ...tab.data.map((r) => ({ name: r.name as string, no: (r.detail_item_no as string | null) ?? "" })),
    ...added.data.map((r) => ({ name: r.item_key as string, no: r.sub as string })),
  ];
  const same = rows.find((r) => r.name === name || (no && r.no === no));
  return same ? `${same.name}${same.no ? ` (${same.no})` : ""}` : null;
}

/** 입찰 품목 이름으로 찾기(입찰 탭과 같은 방법: 지금까지 받은 공고에 나온 품목) */
export async function searchBidCandidates(word: string): Promise<BidCandidate[]> {
  return searchItemCandidates(word);
}

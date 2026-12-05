// 환경설정 서버 전용 코드. 호출하는 쪽(actions.ts)에서 먼저 로그인과 허용 목록을 확인한다.
// 입찰·뉴스·규제의 품목·키워드와 지금 켜짐 여부는 각 탭의 코드·표에서 읽기만 한다(그 표에는 쓰지 않는다).
// 켜고 끈 값과 환경설정에서 더한 품목·키워드는 settings_toggles 에만 저장한다. 그래서 지금은 각 탭의 수집·화면에 영향이 없다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { searchItemCandidates } from "../../bid/_lib/items";
import { PRODUCTS } from "../../news/_lib/keywords";
import { REGULATION_ITEMS } from "../../regulation/_lib/items";
import type { BidCandidate, ItemRow, KeywordKind, KeywordRow, ToggleTarget, Topic, TopicData } from "./types";

const TABLE = "settings_toggles";

type SavedRow = {
  topic: Topic;
  item_key: string;
  keyword_kind: KeywordKind | "";
  keyword: string;
  enabled: boolean;
  added: boolean;
  sub: string;
  updated_at: string;
  updated_by: string;
};
type Change = { at: string; by: string };
type Saved = { values: Map<string, boolean>; added: SavedRow[]; changed: Map<string, Change> };
const keyOf = (topic: Topic, itemKey: string, kind: string, keyword: string) => `${topic}\u0000${itemKey}\u0000${kind}\u0000${keyword}`;
const itemOf = (topic: Topic, itemKey: string) => `${topic}\u0000${itemKey}`;

/** 서울 시각 "YYYY-MM-DD HH:mm" */
const SEOUL = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const seoulTime = (iso: string | null | undefined) => (iso ? SEOUL.format(new Date(iso)) : undefined);

/** 환경설정에 저장한 값 */
async function loadSaved(): Promise<Saved> {
  const { data, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .select("topic, item_key, keyword_kind, keyword, enabled, added, sub, updated_at, updated_by")
    .order("updated_at");
  if (error) {
    console.error("[settings] 저장한 값 읽기 실패:", error.message);
    throw new Error("환경설정을 읽지 못했습니다.");
  }
  const rows = data as SavedRow[];
  // 품목마다 환경설정에서 마지막으로 바꾼 때(updated_at 순으로 읽었으므로 뒤의 것이 최신)
  const changed = new Map<string, Change>();
  for (const r of rows) changed.set(itemOf(r.topic, r.item_key), { at: r.updated_at, by: r.updated_by });
  return {
    values: new Map(rows.map((r) => [keyOf(r.topic, r.item_key, r.keyword_kind, r.keyword), r.enabled])),
    added: rows.filter((r) => r.added),
    changed,
  };
}

type BaseItem = Omit<ItemRow, "enabled" | "keywords" | "changedAt" | "changedBy"> & {
  keywords: Omit<KeywordRow, "enabled">[];
  /** 각 탭의 마지막 변경(없으면 비움) */
  tabChange?: { at?: string | null; by?: string | null };
};

/** 각 탭의 값에 환경설정 값을 덮고, 환경설정에서 더한 키워드를 뒤에 붙인다. */
function withSaved(topic: Topic, saved: Saved, { tabChange, ...item }: BaseItem): ItemRow {
  const have = new Set(item.keywords.map((k) => `${k.kind}\u0000${k.keyword}`));
  const extra = saved.added
    .filter((r) => r.topic === topic && r.item_key === item.key && r.keyword_kind !== "" && !have.has(`${r.keyword_kind}\u0000${r.keyword}`))
    .map((r) => ({ kind: r.keyword_kind as KeywordKind, keyword: r.keyword, tabEnabled: false, added: true }));
  const mine = saved.changed.get(itemOf(topic, item.key));
  const change = mine ?? (tabChange?.at ? { at: tabChange.at, by: tabChange.by ?? "" } : undefined);
  return {
    ...item,
    enabled: saved.values.get(keyOf(topic, item.key, "", "")) ?? item.tabEnabled,
    changedAt: seoulTime(change?.at),
    changedBy: change?.by || undefined,
    keywords: [...item.keywords, ...extra].map((k) => ({ ...k, enabled: saved.values.get(keyOf(topic, item.key, k.kind, k.keyword)) ?? k.tabEnabled })),
  };
}

/** 환경설정에서 더한 품목(각 탭에 아직 없는 것) */
function addedItems(topic: Topic, saved: Saved, have: Set<string>, sub: (r: SavedRow) => string | undefined): ItemRow[] {
  return saved.added
    .filter((r) => r.topic === topic && r.keyword_kind === "" && !have.has(r.item_key))
    .map((r) => withSaved(topic, saved, { key: r.item_key, name: r.item_key, sub: sub(r), tabEnabled: false, added: true, keywords: [] }));
}

const unique = (values: string[]) => [...new Set(values.map((v) => v.trim()).filter(Boolean))];
const byName = (a: ItemRow, b: ItemRow) => a.name.localeCompare(b.name, "ko");

/** 나라장터 입찰: bid_items + 환경설정에서 더한 품목 (키워드 없음) */
async function bidItems(saved: Saved): Promise<ItemRow[]> {
  const { data, error } = await createSupabaseAdminClient().from("bid_items").select("name, detail_item_no, is_active, updated_at, updated_by");
  if (error) throw new Error("입찰 품목을 읽지 못했습니다.");
  const tab = data.map((r) =>
    withSaved("bid", saved, {
      key: r.name as string,
      name: r.name as string,
      sub: (r.detail_item_no as string | null) ? `세부품명번호 ${r.detail_item_no}` : undefined,
      tabEnabled: r.is_active as boolean,
      keywords: [],
      tabChange: { at: r.updated_at as string | null, by: r.updated_by as string | null },
    }),
  );
  const added = addedItems("bid", saved, new Set(tab.map((i) => i.key)), (r) => (r.sub ? `세부품명번호 ${r.sub}` : undefined));
  return [...tab, ...added].sort(byName);
}

type OverrideRow = {
  product: string;
  enabled: boolean | null;
  extra_en_terms: string[] | null;
  extra_ko_queries: string[] | null;
  extra_ko_exclude: string[] | null;
  updated_at: string | null;
  updated_by: string | null;
};

/** 뉴스: 코드 기본 품목(keywords.ts) + 뉴스 화면에서 더한 품목·바꾼 값(news_product_overrides) + 환경설정에서 더한 품목·키워드 */
async function newsItems(saved: Saved): Promise<ItemRow[]> {
  const { data, error } = await createSupabaseAdminClient()
    .from("news_product_overrides")
    .select("product, enabled, extra_en_terms, extra_ko_queries, extra_ko_exclude, updated_at, updated_by");
  if (error) throw new Error("뉴스 품목을 읽지 못했습니다.");
  const overrides = new Map((data as OverrideRow[]).map((r) => [r.product, r]));
  const kw = (kind: KeywordKind, words: string[]): Omit<KeywordRow, "enabled">[] => unique(words).map((keyword) => ({ kind, keyword, tabEnabled: true }));
  const item = (name: string, en: string | undefined, enabled: boolean, base: { en: string[]; ko: string[]; ex: string[] }, o: OverrideRow | undefined) =>
    withSaved("news", saved, {
      key: name,
      name,
      sub: en,
      tabEnabled: o?.enabled ?? enabled,
      keywords: [
        ...kw("en_term", [...base.en, ...(o?.extra_en_terms ?? [])]),
        ...kw("ko_query", [...base.ko, ...(o?.extra_ko_queries ?? [])]),
        ...kw("ko_exclude", [...base.ex, ...(o?.extra_ko_exclude ?? [])]),
      ],
      tabChange: { at: o?.updated_at, by: o?.updated_by },
    });
  const base = PRODUCTS.map((p) => item(p.ko, p.en, p.enabled, { en: p.enTerms, ko: p.koQueries, ex: p.koExclude ?? [] }, overrides.get(p.ko)));
  // 뉴스 화면에서 직원이 더한 품목 = 기본 품목에 없는 news_product_overrides 줄
  const defaults = new Set(PRODUCTS.map((p) => p.ko));
  const custom = [...overrides.values()]
    .filter((o) => !defaults.has(o.product))
    .map((o) => item(o.product, o.extra_en_terms?.[0], true, { en: [], ko: [], ex: [] }, o));
  const tab = [...base, ...custom];
  const added = addedItems("news", saved, new Set(tab.map((i) => i.key)), (r) => r.sub || undefined);
  return [...tab, ...added].sort(byName);
}

type Slot = { default?: string; code?: string; enabled?: boolean };

/** 규제: 기본 28종(items.ts) + 더한 품목(regulation_custom_items), 알림 켜기·HS코드 켜기는 regulation_item_settings */
async function regulationItems(saved: Saved): Promise<ItemRow[]> {
  const db = createSupabaseAdminClient();
  const [settings, custom] = await Promise.all([
    db.from("regulation_item_settings").select("item_no, alerts_enabled, code_slots, updated_at, updated_by"),
    db.from("regulation_custom_items").select("item_no, name_ko, cas, hsk10, is_active, updated_at, created_by").eq("is_active", true).order("item_no"),
  ]);
  if (settings.error || custom.error) throw new Error("규제 품목을 읽지 못했습니다.");
  const byNo = new Map(settings.data.map((r) => [r.item_no as number, r]));
  const base = [
    ...REGULATION_ITEMS.map((i) => ({ no: i.no, name: i.nameKo, cas: i.cas, codes: i.hsk10, at: null as string | null, by: null as string | null })),
    ...custom.data.map((r) => ({
      no: r.item_no as number,
      name: r.name_ko as string,
      cas: r.cas as string,
      codes: (r.hsk10 as { code: string; label: string }[]) ?? [],
      at: r.updated_at as string | null,
      by: r.created_by as string | null,
    })),
  ];
  const tab = base.map((item) => {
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
      tabChange: s ? { at: s.updated_at as string | null, by: s.updated_by as string | null } : { at: item.at, by: item.by },
    });
  });
  const added = addedItems("regulation", saved, new Set(tab.map((i) => i.key)), (r) => (r.sub ? `CAS ${r.sub}` : undefined));
  return [...tab, ...added].sort(byName);
}

const LOADERS: Record<Topic, (s: Saved) => Promise<ItemRow[]>> = { bid: bidItems, news: newsItems, regulation: regulationItems };

/** 팝업에 보일 세 주제. 한 주제를 못 읽어도 나머지는 보인다. */
export async function loadSettings(): Promise<TopicData[]> {
  const saved = await loadSaved();
  return Promise.all(
    (Object.keys(LOADERS) as Topic[]).map(async (topic): Promise<TopicData> => {
      try {
        return { topic, items: await LOADERS[topic](saved) };
      } catch (error) {
        console.error(`[settings] ${topic} 읽기 실패:`, error instanceof Error ? error.message : error);
        return { topic, items: [], error: "목록을 읽지 못했습니다. 잠시 뒤 다시 열어 보세요." };
      }
    }),
  );
}

/** 한 주제의 품목만 읽는다(품목 추가 때 같은 이름·번호가 있는지 보려고) */
export async function loadTopicItems(topic: Topic): Promise<ItemRow[]> {
  return LOADERS[topic](await loadSaved());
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

/** 환경설정에서 품목이나 키워드를 더한다(켜진 채로). 여러 줄을 한 번에 저장한다. */
export async function saveAdded(rows: { target: ToggleTarget; sub?: string }[], by: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await createSupabaseAdminClient()
    .from(TABLE)
    .upsert(
      rows.map(({ target, sub }) => ({
        topic: target.topic,
        item_key: target.itemKey,
        keyword_kind: target.kind,
        keyword: target.keyword,
        enabled: true,
        added: true,
        sub: sub ?? "",
        updated_at: now,
        updated_by: by,
      })),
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

/** 입찰 품목 이름으로 찾기(입찰 탭과 같은 방법: 지금까지 받은 공고에 나온 품목) */
export async function searchBidCandidates(word: string): Promise<BidCandidate[]> {
  return searchItemCandidates(word);
}

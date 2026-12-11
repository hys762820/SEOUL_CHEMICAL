// 매점매석·긴급수급조정 고시 감시(2026-12-09, 84단계). 서버·실행 파일에서만 쓴다.
// 1) 새 고시 놓치지 않기: 매일 국가법령정보 행정규칙 현행 검색 "매점매석"·"긴급수급조정"(요청 2번). 처음 보는 행정규칙ID 면 변경 내역 "새 고시".
//    첫날(상태 없음)은 현행·연혁 검색 결과 ID 를 모두 기준으로만 저장(연혁 검색 2번 더, 한 번만). 제목에 우리 품목 이름이 있으면 그 품목과 잇는다.
//    새 고시는 본문(적용대상·적용시한)과 별표 hwpx(있으면)를 한 번 읽어 우리 품목을 찾아 적는다.
// 2) 적용시한: 감시 고시(석유화학 98059·요소 96549)와 새 고시는 판이 바뀐 날만 부칙을 읽어 "적용시한 … 까지" / "시행된 날부터 N개월" 로 끝날을 구한다.
// 3) 석유화학 고시 별표(hwpx, 명칭 | MTI | HS 품목명 | HS 10자리): 판이 바뀐 날만 앞 판·새 판을 읽어 우리 품목(HS 6자리·이름) 추가·해제(82단계 방식).
//    별표를 못 열면 "고시 개정" 줄 둘째 줄에 원문 확인 안내(strategic-view.ts STRATEGIC_OPEN_FAIL_NOTE 와 같은 글).
// 상태(본 ID·적용시한·품목)는 실행 기록 regulation-supply note(JSON). migration 없음.
// 파일 받기는 User-Agent regulation-monitor/1.0, 요청 사이 2.2초(law.go.kr flDownload 만).

import { withChangeItems } from "./change-items";
import type { LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import { readHwpxTables } from "./hwpx-lite";
import { koItemMentions } from "./item-mention";
import type { ListItem } from "./item-list";
import type { Change } from "./regulation-check";
import { hwpxParagraphs } from "./strategic-goods";
import { SUPPLY_ANNEX_FIELD, SUPPLY_KEYWORDS, SUPPLY_NEW_FIELD, SUPPLY_WATCHED, type SupplyState } from "./supply-view";

const UA = "regulation-monitor/1.0";
const GAP_MS = 2200;
let lastFetch = 0;

/** 부칙(여러 개면 마지막)에서 적용시한 끝날. 못 찾으면 null */
export function parseEndsOn(addenda: string, effectiveOn: string | null): string | null {
  const parts = addenda.split(/부칙\s*</);
  const last = parts.at(-1) ?? addenda;
  const m = last.match(/(?:적용시한|유효기간)[^.]*?(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*까지/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const n = last.match(/(?:적용시한|유효기간)[^.]*?(\d+)\s*개월이\s*되는\s*날까지/);
  if (n && effectiveOn) {
    const d = new Date(`${effectiveOn}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + Number(n[1]));
    return d.toISOString().slice(0, 10);
  }
  return null;
}

async function getFile(url: string): Promise<Buffer> {
  const u = new URL(url.replace(/^http:/, "https:"));
  if (u.hostname !== "www.law.go.kr" || !/\/flDownload\.do$/.test(u.pathname)) throw new Error(`국가법령정보 파일 링크가 아님: ${u.hostname}${u.pathname}`);
  const wait = lastFetch + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  try {
    const res = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
    if ([403, 412, 429, 503].includes(res.status)) throw new Error(`국가법령정보가 요청을 받지 않음(HTTP ${res.status})`);
    if (!res.ok) throw new Error(`파일 받기 실패 HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } finally {
    lastFetch = Date.now();
  }
}

export type SupplyHit = { no: number; nameKo: string; why: string };

/** 그 판 별표(hwpx)들에서 우리 품목(HS 6자리 = 10자리 칸 앞 6자리, 이름). 별표가 없으면 빈 목록, hwpx 가 아니면 오류(못 엶) */
export async function loadSupplyAnnexHits(adapter: LawAdapter, versionKey: string, items: readonly ListItem[]): Promise<{ hits: SupplyHit[]; annexes: number }> {
  const d = await adapter.getAdmrulDetail(versionKey);
  const byl = d.byl.filter((b) => b.kind === "별표" && b.fileUrl);
  const hits = new Map<string, SupplyHit>();
  for (const b of byl) {
    const buf = await getFile(b.fileUrl);
    if (buf.subarray(0, 2).toString() !== "PK") throw new Error(`별표(${b.title})가 hwpx 가 아님`);
    const rows = readHwpxTables(buf).flat().map((r) => r.map((c) => c.replace(/\s+/g, " ").trim()));
    const text = [...rows.map((r) => r.join(" | ")), ...hwpxParagraphs(buf)].join("\n");
    for (const it of items) {
      const h6 = String(it.hs6 ?? "");
      const hsRow = /^\d{6}$/.test(h6) ? rows.find((r) => r.some((c) => new RegExp(`^${h6}\\d{4}$`).test(c.replace(/[.\-\s]/g, "")))) : undefined;
      if (hsRow) hits.set(`${it.no}|HS`, { no: it.no, nameKo: it.nameKo, why: `별표 HS ${hsRow.find((c) => /^\d{10}$/.test(c.replace(/[.\-\s]/g, ""))) ?? h6} ${hsRow.join(" ").slice(0, 60)}` });
    }
    for (const m of koItemMentions(text, items)) if (![...hits.keys()].some((k) => k.startsWith(`${m.no}|`))) hits.set(`${m.no}|이름`, { no: m.no, nameKo: m.nameKo, why: `별표 ${m.terms.join(", ")}` });
  }
  return { hits: [...hits.values()].sort((a, b) => a.no - b.no), annexes: byl.length };
}

/** 앞 판·새 판 별표의 우리 품목 추가·해제 → 변경 내역 줄 */
export function supplyAnnexChanges(lawName: string, before: readonly SupplyHit[], after: readonly SupplyHit[], v: Pick<LawVersion, "promulgatedOn" | "effectiveOn" | "promulgationNo">): Change[] {
  const b = new Set(before.map((h) => h.no));
  const a = new Set(after.map((h) => h.no));
  const tail = `${lawName} 제${v.promulgationNo}호(${v.promulgatedOn ?? "-"} 발령)`;
  return [
    ...after.filter((h) => !b.has(h.no)).map((h): Change => ({ source: "law", change_type: "추가", item_no: h.no, name_ko: lawName, key: `${h.no}`, field: SUPPLY_ANNEX_FIELD, before_value: null, after_value: `${h.no}. ${h.nameKo} — ${h.why} · ${tail}`, applies: "확인 필요", revised_on: v.promulgatedOn, effective_on: v.effectiveOn })),
    ...before.filter((h) => !a.has(h.no)).map((h): Change => ({ source: "law", change_type: "삭제", item_no: h.no, name_ko: lawName, key: `${h.no}`, field: SUPPLY_ANNEX_FIELD, before_value: `${h.no}. ${h.nameKo} — ${h.why}`, after_value: `별표에서 빠짐 · ${tail}`, applies: "확인 필요", revised_on: v.promulgatedOn, effective_on: v.effectiveOn })),
  ];
}

export type SupplyWatchResult = { state: SupplyState; changes: Change[]; log: string[]; baseline: boolean };

/**
 * 매일: 키워드 현행 검색 2번 → 처음 보는 ID = 새 고시. 판이 바뀐 감시 고시(changed)·새 고시는 부칙으로 적용시한.
 * prev 가 없으면(첫날) 현행·연혁 ID 를 모두 기준으로(새 고시 없음) + 감시 고시 적용시한(본문 2번).
 */
export async function runSupplyWatch(
  adapter: LawAdapter,
  items: readonly ListItem[],
  prev: SupplyState | null,
  watched: readonly LawVersion[], // 오늘 찾은 감시 고시 판(law-check, lawKey 로 고름)
  changedKeys: readonly string[], // 판이 바뀐 감시 고시 ID
  searched?: ReadonlyMap<string, LawVersion[]>, // 법령 확인이 이미 부른 현행 검색("admrul|매점매석"). 있으면 다시 부르지 않음
): Promise<SupplyWatchResult> {
  const log: string[] = [];
  const current = new Map<string, LawVersion>();
  let calls = 0;
  for (const q of SUPPLY_KEYWORDS) {
    let rows = searched?.get(`admrul|${q}`);
    if (!rows) {
      rows = await adapter.searchCurrent("admrul", q);
      calls++;
    }
    for (const v of rows) if (/매점매석|긴급수급조정/.test(v.name)) current.set(v.lawKey, v);
  }
  log.push(`매점매석·긴급수급조정 현행 검색 ${calls}번(법령 확인 결과를 같이 씀 ${SUPPLY_KEYWORDS.length - calls}번)`);
  const rules: SupplyState["rules"] = { ...(prev?.rules ?? {}) };
  const readEnds = async (v: LawVersion, itemNos: number[]) => {
    try {
      const body = await adapter.getBodyText("admrul", v.versionKey);
      rules[v.lawKey] = { name: v.name, versionNo: v.promulgationNo, endsOn: parseEndsOn(body.addenda, v.effectiveOn), items: itemNos };
      return body;
    } catch (e) {
      log.push(`적용시한 읽기 실패(${v.name}): ${e instanceof Error ? e.message : String(e)}`);
      rules[v.lawKey] = { name: v.name, versionNo: v.promulgationNo, endsOn: rules[v.lawKey]?.endsOn ?? null, items: itemNos };
      return null;
    }
  };
  const watchedItems = (k: string) => SUPPLY_WATCHED.find((w) => w.lawKey === k)?.items ?? [];

  if (!prev) {
    const known = new Set(current.keys());
    for (const q of SUPPLY_KEYWORDS) for (const v of await adapter.searchHistory("admrul", q, { maxPages: 3 })) if (/매점매석|긴급수급조정/.test(v.name)) known.add(v.lawKey);
    for (const v of watched) await readEnds(v, watchedItems(v.lawKey));
    log.push(`매점매석·긴급수급조정 고시 기준 저장: 본 적 있는 고시 ${known.size}개(현행·연혁), 감시 고시 적용시한 ${watched.map((v) => `${v.name.slice(0, 12)}… ${rules[v.lawKey]?.endsOn ?? "모름"}`).join(" / ")}`);
    return { state: { knownIds: [...known].sort(), rules }, changes: [], log, baseline: true };
  }

  for (const v of watched.filter((x) => changedKeys.includes(x.lawKey))) await readEnds(v, watchedItems(v.lawKey));
  const known = new Set(prev.knownIds);
  const changes: Change[] = [];
  for (const v of [...current.values()].filter((x) => !known.has(x.lawKey))) {
    known.add(v.lawKey);
    const titleHits = koItemMentions(v.name, items);
    const body = await readEnds(v, titleHits.map((h) => h.no));
    // 적용대상(제2조 근처)과 별표에서 우리 품목(상세에 적음)
    const art = (body?.articles ?? "").match(/제2조[\s\S]{0,600}/)?.[0] ?? "";
    const bodyHits = koItemMentions(art, items).filter((h) => !titleHits.some((t) => t.no === h.no));
    let annexText = "";
    try {
      const a = await loadSupplyAnnexHits(adapter, v.versionKey, items);
      annexText = a.annexes ? (a.hits.length ? ` · 별표 우리 품목: ${a.hits.map((h) => `${h.no}. ${h.nameKo}`).join(", ")}` : " · 별표에 우리 품목 없음") : "";
      for (const h of a.hits) if (!rules[v.lawKey].items.includes(h.no)) rules[v.lawKey].items.push(h.no);
    } catch {
      annexText = " · 별표를 자동으로 확인하지 못했어요(원문 확인)";
    }
    for (const h of bodyHits) if (!rules[v.lawKey].items.includes(h.no)) rules[v.lawKey].items.push(h.no);
    const ends = rules[v.lawKey].endsOn;
    const itemText = titleHits.length ? ` · 제목에 우리 품목: ${titleHits.map((h) => `${h.no}. ${h.nameKo}`).join(", ")}` : "";
    const bodyText = bodyHits.length ? ` · 적용대상에 우리 품목: ${bodyHits.map((h) => `${h.no}. ${h.nameKo}`).join(", ")}` : "";
    // 111단계: 제목에 품목이 있으면 제목·적용대상 품목 전체를 적어 둔다(메일 알림 거르기, change-items.ts). 제목에 없으면 지금처럼 늘 메일에
    const allNos = titleHits.length ? [...titleHits, ...bodyHits].map((h) => h.no) : [];
    changes.push(withChangeItems({
      source: "law",
      change_type: "추가",
      item_no: titleHits[0]?.no ?? null,
      name_ko: v.name,
      key: v.lawKey,
      field: SUPPLY_NEW_FIELD,
      before_value: null,
      after_value: `${v.lawType.includes(v.ministry) ? v.lawType : `${v.ministry} ${v.lawType}`} 제${v.promulgationNo}호 · ${v.promulgatedOn ?? "-"} 발령 · ${ends ? `${ends}까지 적용` : "적용시한 원문 확인"}${itemText}${bodyText}${annexText}`,
      applies: "확인 필요",
      revised_on: v.promulgatedOn,
      effective_on: v.effectiveOn,
    }, allNos));
    log.push(`새 매점매석·긴급수급조정 고시: ${v.name} (${v.promulgatedOn})${itemText}`);
  }
  return { state: { knownIds: [...known].sort(), rules }, changes, log, baseline: false };
}

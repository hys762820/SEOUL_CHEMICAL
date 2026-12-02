// 해외 규제 확인: 해외 9곳에서 우리 품목과 관련된 규제·법령 문서를 찾아 regulation_overseas_docs 와 비교·저장한다.
// 실행 파일 run-overseas-check.mjs 가 쓴다(한국 쪽 매일 비교 run-check.ts 와 따로 돈다. 해외 실패가 한국 비교를 멈추지 않는다).
//
// - 사이트 9곳은 동시에, 한 사이트 안에서는 사이트 규칙(간격·동시 요청 수·요청 상한)대로 차례로 묻는다(../_adapters/overseas/common.ts).
// - 품목 이름은 overseas-names.ts(언어마다, 영어는 한국환경공단 영문명 포함). 이름이 없는 언어의 사이트에서는 그 품목을 건너뛴다.
//   미국·영국은 이름이 없어도 CAS(미국은 HS 6자리도)로 찾는다. 사이트별로 이름을 쓰지 않는 품목은 overseas-names.ts NAME_SEARCH_OFF.
// - 목록형(중국 2곳, 호주): 목록 제목에 품목 이름이 있는 것. 중국어는 글자 포함, 영어는 단어 단위(앞뒤가 글자·숫자가 아닐 때, 대소문자 무시).
//   검색형(나머지 6곳): 사이트 검색 결과 품목당 5건.
// - 비교: 같은 source + doc_key 가 처음이면 새 문서(넣기), 이미 있으면 last_seen_at 만 고친다. 제목·품목 칸은 고치지 않는다.
//   그 사이트의 처음 실행(비교·저장을 마친 실행 기록이 없을 때)은 "기준 저장"만 하고 새 문서로 세지 않는다.
// - regulation_changes 에는 넣지 않는다. 요약·번역하지 않는다(원문 제목 그대로).
// - 실행 기록: 사이트마다 collection_runs 한 줄(regulation-overseas-<사이트>). 실패해도 남긴다. dry-run 이면 쓰지 않는다.
//   note 에 호출 수(상한)·다시 시도·시간·찾은 문서·새 문서(또는 기준 저장)를 적는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import {
  PoliteClient,
  SITES,
  getOverseasAdapter,
  type OverseasDoc,
  type OverseasSiteAdapter,
  type OverseasSource,
  type SiteInfo,
} from "../_adapters/overseas";
import { OVERSEAS_RUN_PREFIX } from "./failure-streak";
import type { ListItem } from "./item-list";
import { unnamedKinds } from "./overseas-doc-kinds";
import { translateOverseasTitles } from "./overseas-translate";
import { NAME_SEARCH_OFF, OVERSEAS_NAMES, overseasTerms } from "./overseas-names";

export const OVERSEAS_TABLE = "regulation_overseas_docs";

export type OverseasRunOptions = {
  dryRun: boolean;
  sample: boolean; // 샘플 구현(사이트에 요청하지 않음, DB 읽기·쓰기 없음)
  db: SupabaseClient | null; // null 이면 DB 없이(비교 없이) 찾기만
  items: ListItem[]; // 지금 품목 목록
  sources?: OverseasSource[]; // 시험: 이 사이트만
  itemNos?: number[]; // 시험: 이 품목만
  log: (line: string) => void;
};

/** 찾은 문서 하나 + 걸린 품목·말 */
export type FoundDoc = OverseasDoc & { itemNos: number[]; matchedTerms: string[] };

export type SiteRun = {
  site: SiteInfo;
  mode: "sample" | "real";
  calls: number;
  retries: number;
  seconds: number;
  queriedItems: number; // 물어본(또는 제목을 맞춰 본) 품목 수
  skippedItems: number[]; // 이름이 없어 건너뛴 품목
  listSize: number | null; // 목록형: 받은 목록 줄 수
  found: FoundDoc[];
  errors: string[]; // 실패 줄(품목 번호: 오류 또는 사이트 전체 오류)
  capNote: string; // 요청 상한에 닿았으면 그 말
  newDocs: FoundDoc[] | null; // DB와 비교한 결과(비교 못 했으면 null)
  baseline: boolean; // 그 사이트 줄이 표에 없어 기준 저장인지
  saved: boolean;
  effectiveFetches: number; // 새 문서 시행일을 따로 물은 수(영국·호주)
  adapter: OverseasSiteAdapter; // 시행일을 따로 물을 때 같은 사이트 규칙(client)으로 쓴다
  client: PoliteClient;
};

export type OverseasRunResult = { runs: SiteRun[]; seconds: number; startedAt: Date };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 목록 제목에 품목 이름이 있는지. 중국어·일본어는 글자 포함, 그 밖에는 단어 단위(대소문자 무시). */
export function titleHas(title: string, term: string, lang: string): boolean {
  if (lang === "zh" || lang === "ja") return title.includes(term);
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(term)}(?![\\p{L}\\p{N}])`, "iu").test(title);
}

type ItemQuery = { no: number; terms: string[]; cas: string; hs6: string };

/** 그 사이트에서 물어볼 품목들(이름이 없으면 건너뜀. 미국·영국은 CAS로도 찾는다). */
function itemQueries(site: SiteInfo, items: ListItem[]): { queries: ItemQuery[]; skipped: number[] } {
  const queries: ItemQuery[] = [];
  const skipped: number[] = [];
  for (const it of items) {
    const nameOff = NAME_SEARCH_OFF[site.source]?.includes(it.no) ?? false; // 그 사이트에서는 이름 없이 CAS·HS만
    const terms = OVERSEAS_NAMES[it.no] && !nameOff ? overseasTerms(it.no, site.lang) : [];
    const byCode = site.source === "us-fr" || site.source === "uk-leg";
    if (terms.length === 0 && !(byCode && it.cas)) {
      skipped.push(it.no);
      continue;
    }
    queries.push({ no: it.no, terms, cas: byCode ? it.cas : "", hs6: site.source === "us-fr" ? it.hs6 : "" });
  }
  return { queries, skipped };
}

function addFound(map: Map<string, FoundDoc>, doc: OverseasDoc, itemNo: number, terms: string[]): void {
  const cur = map.get(doc.docKey) ?? { ...doc, itemNos: [], matchedTerms: [] };
  if (!cur.itemNos.includes(itemNo)) cur.itemNos.push(itemNo);
  for (const t of terms) if (!cur.matchedTerms.includes(t)) cur.matchedTerms.push(t);
  map.set(doc.docKey, cur);
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 200);

/** 사이트 하나 찾기(DB 없음). */
async function collectSite(site: SiteInfo, items: ListItem[], sample: boolean): Promise<SiteRun> {
  const adapter = getOverseasAdapter(site.source, sample);
  const client = new PoliteClient(site);
  const { queries, skipped } = itemQueries(site, items);
  const found = new Map<string, FoundDoc>();
  const errors: string[] = [];
  let capNote = "";
  let listSize: number | null = null;
  if (adapter.listRecent) {
    try {
      const list = await adapter.listRecent(client);
      listSize = list.length;
      for (const doc of list) {
        for (const q of queries) {
          const hit = q.terms.filter((t) => titleHas(doc.title, t, site.lang));
          if (hit.length) addFound(found, doc, q.no, hit);
        }
      }
    } catch (e) {
      errors.push(errText(e));
    }
  } else if (adapter.search) {
    // 동시 요청 수만큼 품목을 나눠 묻는다(간격·상한은 client 가 지킨다).
    let next = 0;
    const worker = async () => {
      while (next < queries.length) {
        const q = queries[next++];
        if (client.capReached) {
          capNote = `요청 상한 ${site.maxRequests}번에 닿아 품목 ${queries.length - next + 1}개를 묻지 못함`;
          return;
        }
        try {
          const docs = await adapter.search!(client, { terms: q.terms, cas: q.cas, hs6: q.hs6 });
          const used = [...q.terms];
          if (q.cas) used.push(q.cas);
          if (q.hs6) used.push(`HS ${q.hs6.slice(0, 4)}.${q.hs6.slice(4)}`);
          for (const d of docs) addFound(found, d, q.no, used);
        } catch (e) {
          errors.push(`${q.no}: ${errText(e)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: site.concurrency }, worker));
  }
  return {
    site,
    mode: adapter.mode,
    calls: client.calls,
    retries: client.retries,
    seconds: client.seconds(),
    queriedItems: queries.length,
    skippedItems: skipped,
    listSize,
    found: [...found.values()],
    errors,
    capNote,
    newDocs: null,
    baseline: false,
    saved: false,
    effectiveFetches: 0,
    adapter,
    client,
  };
}

/**
 * 새 문서 중 시행일을 목록·검색에서 받지 못한 것(effectiveOn 이 빈 값, 영국·호주)만 문서마다 한 번씩 묻는다.
 * 같은 사이트 client 를 써서 간격·요청 상한을 지킨다. 실패한 문서는 시행일 없이(null) 두고 실패 줄로 남긴다.
 */
async function fillNewEffective(run: SiteRun, docs: FoundDoc[]): Promise<void> {
  const fetchEffective = run.adapter.fetchEffective;
  if (!fetchEffective) return;
  for (const d of docs) {
    if (d.effectiveOn !== undefined) continue;
    if (run.client.capReached) {
      run.capNote = `요청 상한 ${run.site.maxRequests}번에 닿아 시행일을 다 묻지 못함`;
      d.effectiveOn = null;
      continue;
    }
    try {
      d.effectiveOn = await fetchEffective.call(run.adapter, run.client, d);
      run.effectiveFetches += 1;
    } catch (e) {
      d.effectiveOn = null;
      run.errors.push(`시행일 ${d.docKey}: ${errText(e)}`);
    }
  }
  run.calls = run.client.calls;
  run.retries = run.client.retries;
  run.seconds = run.client.seconds();
}

/** DB와 비교하고(dry-run이 아니면) 저장한다. */
async function compareAndSave(db: SupabaseClient, run: SiteRun, dryRun: boolean, seenAt: string): Promise<void> {
  const source = run.site.source;
  // 처음 실행인지: 그 사이트에 비교·저장까지 마친 실행 기록(note 에 "기준 저장" 또는 "새 문서")이 없으면 처음이다.
  // (표 줄 수로 보면 처음에 0건이던 사이트(중국 2곳·호주)는 나중에 처음 걸린 문서도 기준 저장이 되어 "새 문서"로 알 수 없다.)
  const { count, error: countError } = await db
    .from("collection_runs")
    .select("id", { count: "exact", head: true })
    .eq("source", OVERSEAS_RUN_PREFIX + source)
    .or("note.like.%기준 저장%,note.like.%새 문서%");
  if (countError) throw new Error(`실행 기록 읽기 실패: ${countError.message}`);
  run.baseline = (count ?? 0) === 0;
  const keys = run.found.map((d) => d.docKey);
  const existing = new Set<string>();
  for (let i = 0; i < keys.length; i += 200) {
    const { data, error } = await db.from(OVERSEAS_TABLE).select("doc_key").eq("source", source).in("doc_key", keys.slice(i, i + 200));
    if (error) throw new Error(`표 읽기 실패: ${error.message}`);
    for (const r of data ?? []) existing.add(String(r.doc_key));
  }
  run.newDocs = run.found.filter((d) => !existing.has(d.docKey));
  await fillNewEffective(run, run.newDocs); // 영국·호주: 새 문서만 시행일을 따로 묻는다(dry-run 에서도 물어 보여 준다)
  if (dryRun) return;
  const now = seenAt; // 한 번 실행에서 저장하는 줄은 사이트와 상관없이 같은 시각
  const rows = run.newDocs.map((d) => ({
    source,
    country: run.site.country,
    doc_key: d.docKey,
    title: d.title,
    doc_type: d.docType,
    issuer: d.issuer,
    published_on: d.publishedOn,
    effective_on: d.effectiveOn ?? null,
    url: d.url,
    item_nos: [...d.itemNos].sort((a, b) => a - b),
    matched_terms: d.matchedTerms,
    first_seen_at: now,
    last_seen_at: now,
  }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from(OVERSEAS_TABLE).insert(rows.slice(i, i + 200));
    if (error) throw new Error(`새 문서 저장 실패: ${error.message}`);
  }
  const seen = [...existing];
  for (let i = 0; i < seen.length; i += 200) {
    const { error } = await db.from(OVERSEAS_TABLE).update({ last_seen_at: now }).eq("source", source).in("doc_key", seen.slice(i, i + 200));
    if (error) throw new Error(`last_seen_at 고치기 실패: ${error.message}`);
  }
  run.saved = true;
}

/** 실행 기록 note: 호출 수·시간·찾은 문서·새 문서 */
export function runNote(run: SiteRun): string {
  const parts = [
    `호출 ${run.calls}번(상한 ${run.site.maxRequests}, 다시 시도 ${run.retries})`,
    `${run.seconds}초`,
    `품목 ${run.queriedItems}개${run.skippedItems.length ? `(이름 없어 건너뜀 ${run.skippedItems.length}개)` : ""}`,
  ];
  if (run.listSize !== null) parts.push(`목록 ${run.listSize}줄`);
  parts.push(`찾은 문서 ${run.found.length}건`);
  if (run.newDocs) parts.push(run.baseline ? `기준 저장 ${run.newDocs.length}건` : `새 문서 ${run.newDocs.length}건`);
  if (run.effectiveFetches) parts.push(`시행일 조회 ${run.effectiveFetches}번`);
  if (run.capNote) parts.push(run.capNote);
  return parts.join(", ");
}

export async function runOverseasCheck(opts: OverseasRunOptions): Promise<OverseasRunResult> {
  const startedAt = new Date();
  const t0 = Date.now();
  const { log } = opts;
  const items = opts.itemNos?.length ? opts.items.filter((i) => opts.itemNos!.includes(i.no)) : opts.items;
  const sites = opts.sources?.length ? SITES.filter((s) => opts.sources!.includes(s.source)) : SITES;
  const db = opts.sample ? null : opts.db;
  log(`== 해외 규제 확인 (${opts.sample ? "샘플 구현" : "실제 사이트"}${opts.dryRun ? ", dry-run: DB에 쓰지 않음" : ""})`);
  log(`사이트 ${sites.length}곳, 품목 ${items.length}개${opts.itemNos?.length ? ` (시험: ${items.map((i) => i.no).join(",")})` : ""}`);
  const noNames = items.filter((i) => !OVERSEAS_NAMES[i.no]).map((i) => `${i.no}. ${i.nameKo}`);
  if (noNames.length) log(`외국어 이름 파일에 없는 품목(미국·영국 CAS 검색만): ${noNames.join(", ")}`);

  const runs = await Promise.all(sites.map((s) => collectSite(s, items, opts.sample)));

  const seenAt = new Date().toISOString();
  for (const run of runs) {
    if (db) {
      try {
        await compareAndSave(db, run, opts.dryRun, seenAt);
      } catch (e) {
        run.errors.push(`DB: ${errText(e)}`);
      }
    }
    if (db && !opts.dryRun) {
      await recordCollectionRun({
        source: OVERSEAS_RUN_PREFIX + run.site.source,
        startedAt,
        success: run.errors.length === 0,
        error: run.errors.length ? run.errors.join("\n").slice(0, 4000) : undefined,
        itemCount: run.found.length,
        note: runNote(run),
      });
    }
  }

  // 출력: 사이트마다
  log("");
  log("== 사이트마다");
  for (const run of runs) {
    log(`${run.site.siteKo} [${run.site.source}] ${run.mode === "sample" ? "(샘플) " : ""}${runNote(run)}${run.errors.length ? ` / 실패 ${run.errors.length}줄` : ""}`);
    for (const e of run.errors.slice(0, 5)) log(`    실패: ${e}`);
  }
  // 문서 종류 이름 표(overseas-doc-kinds.ts)에 없는 종류: 화면에는 원문만 보인다. 이름은 사람이 정해 표에 더한다
  const unnamed = unnamedKinds(runs.flatMap((r) => r.found.map((d) => ({ source: r.site.source, docType: d.docType, title: d.title }))));
  log(`이름 없는 종류: ${unnamed.length ? unnamed.join(", ") : "없음"}`);
  // 품목마다 건수
  log("");
  log("== 품목마다 찾은 문서 수 (사이트 순서: " + sites.map((s) => s.source).join(" / ") + ")");
  for (const it of items) {
    const per = runs.map((r) => (r.skippedItems.includes(it.no) ? "-" : String(r.found.filter((d) => d.itemNos.includes(it.no)).length)));
    const total = runs.reduce((n, r) => n + r.found.filter((d) => d.itemNos.includes(it.no)).length, 0);
    log(`  ${String(it.no).padStart(2)}. ${it.nameKo}: ${per.join(" / ")}  (합 ${total})`);
  }
  log("  (- = 그 언어 이름이 없어 건너뜀)");
  const seconds = Math.round((Date.now() - t0) / 100) / 10;
  log("");
  log(`== 합계: 찾은 문서 ${runs.reduce((n, r) => n + r.found.length, 0)}건, 호출 ${runs.reduce((n, r) => n + r.calls, 0)}번, 걸린 시간 ${seconds}초`);
  if (db) {
    if (opts.dryRun) log("dry-run 이라 표와 collection_runs 에 쓰지 않았습니다(표는 읽기만).");
    else log(`표 ${OVERSEAS_TABLE} 에 저장하고 collection_runs 에 ${runs.length}줄 기록했습니다.`);
  } else {
    log("DB 없이 실행했습니다(비교·저장 없음).");
  }
  // 끝으로 제목 번역: 번역이 빈 문서(새 문서, 지난번 실패)만, 하루 상한 안에서(overseas-translate.ts).
  // 시험 실행(--item 등으로 품목·사이트를 줄인 실행)과 dry-run 에서는 하지 않는다. 번역이 실패해도 해외 확인 결과에는 영향이 없다.
  if (db && !opts.dryRun && !opts.sample && !opts.itemNos?.length) {
    log("");
    try {
      await translateOverseasTitles({ db, dryRun: false, log });
    } catch (e) {
      log(`제목 번역을 하지 못했습니다: ${errText(e)}`);
    }
  }
  return { runs, seconds, startedAt };
}

/** 시행일을 줄 수 있는 사이트(나머지 오스트리아·스웨덴·베트남·중국 2곳은 사이트가 시행일을 주지 않아 비워 둔다) */
export const EFFECTIVE_SOURCES: readonly OverseasSource[] = ["jp-egov", "us-fr", "uk-leg", "au-frl"];

export type BackfillResult = {
  source: OverseasSource;
  siteKo: string;
  target: number; // 시행일이 빈 줄 수
  filled: number; // 시행일을 찾은 줄 수
  noDate: number; // 사이트가 시행일을 주지 않은 줄 수(null 로 둠)
  failed: number;
  calls: number;
  seconds: number;
  samples: string[]; // 찾은 예 몇 개 "문서 번호 → 시행일"
};

/**
 * 이미 저장한 줄의 시행일 채우기(run-overseas-check.mjs --backfill-effective). 시행일이 빈(null) 줄만, 시행일을 줄 수 있는 사이트만.
 * 사이트는 하나씩 차례로(동시 요청 없음), 사이트 안에서는 그 사이트 간격(일본·미국 1초, 영국 5초, 호주 10초)으로 문서마다 한 번 묻는다.
 * dryRun 이면 묻기만 하고 표에 쓰지 않는다. 쓰면 effective_on 만 고친다(다른 칸·last_seen_at 은 그대로).
 */
export async function backfillEffective(opts: {
  db: SupabaseClient;
  dryRun: boolean;
  sources?: OverseasSource[];
  log: (line: string) => void;
}): Promise<BackfillResult[]> {
  const { db, dryRun, log } = opts;
  const targets = EFFECTIVE_SOURCES.filter((s) => !opts.sources?.length || opts.sources.includes(s));
  const out: BackfillResult[] = [];
  for (const source of targets) {
    const site = SITES.find((x) => x.source === source)!;
    const adapter = getOverseasAdapter(source, false);
    const client = new PoliteClient(site);
    const { data, error } = await db.from(OVERSEAS_TABLE).select("id, doc_key, url").eq("source", source).is("effective_on", null).order("id");
    if (error) throw new Error(`표 읽기 실패: ${error.message}`);
    const rows = data ?? [];
    const r: BackfillResult = { source, siteKo: site.siteKo, target: rows.length, filled: 0, noDate: 0, failed: 0, calls: 0, seconds: 0, samples: [] };
    for (const row of rows) {
      if (client.capReached) {
        log(`  ${site.siteKo}: 요청 상한 ${site.maxRequests}번에 닿아 멈춤(남은 ${rows.length - r.filled - r.noDate - r.failed}줄)`);
        break;
      }
      try {
        const eff = await adapter.fetchEffective!(client, { docKey: String(row.doc_key), url: String(row.url) });
        if (!eff) {
          r.noDate += 1;
          continue;
        }
        r.filled += 1;
        if (r.samples.length < 3) r.samples.push(`${row.doc_key} → ${eff}`);
        if (!dryRun) {
          const { error: e2 } = await db.from(OVERSEAS_TABLE).update({ effective_on: eff }).eq("id", row.id);
          if (e2) throw new Error(`시행일 저장 실패: ${e2.message}`);
        }
      } catch (e) {
        r.failed += 1;
        log(`  ${site.siteKo} ${row.doc_key}: ${errText(e)}`);
      }
    }
    r.calls = client.calls;
    r.seconds = client.seconds();
    out.push(r);
    log(`${site.siteKo} [${source}] 빈 줄 ${r.target}건 → 시행일 찾음 ${r.filled}건, 사이트에 시행일 없음 ${r.noDate}건, 실패 ${r.failed}건 / 호출 ${r.calls}번, ${r.seconds}초${r.samples.length ? ` / 예: ${r.samples.join(", ")}` : ""}`);
  }
  return out;
}

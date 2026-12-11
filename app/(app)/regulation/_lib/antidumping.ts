// 덤핑방지관세(반덤핑) 감시(2026-12-04, 28단계). 서버에서만 쓴다.
//
// 대상(국가법령정보 API, 키 REGULATION_LAW_OC, law-go-kr 어댑터):
//   부령 — 현행법령(시행일) 목록 query=덤핑방지관세: 「○○산 △△에 대한 덤핑방지관세 부과에 관한 규칙」(재정경제부령, 예전 기획재정부령)
//   고시 — 행정규칙 현행 목록 query=잠정덤핑방지관세: 이름에 "잠정덤핑방지관세 부과"가 든 고시만(미부과 결정·공고는 뺀다)
// 매일: 목록 2번 + 새로 보이거나 판(일련번호)이 바뀐 규칙만 본문 1번씩.
// 본문에서 읽는 것(원문 값 그대로, 못 읽으면 비워 두고 화면에 "원문 확인"):
//   부령 — 물품: 이름 "○○산 △△에 대한", HS: 제2조·별표의 품목번호(1234.56.7890), 공급국: 이름, 관세율: 별표 표의 % 값들,
//          기간: 조문·부칙의 "…부터 N년간" 문장(최근 규칙은 없음)
//   고시 — 조문내용 "부과 대상 공급국 :", "부과 대상 물품 :", "HSK :", "부과기간 : YYYY. M. D. ～ YYYY. M. D." (관세율 표는 그림이라 못 읽음)
// 우리 품목과 맞추기(matchAdItems): HS 앞 6자리가 같으면 HS 걸림, 규칙 이름·물품 글자의 단어가 품목 이름과 같으면 이름 걸림.
//   둘 다 → 걸림, 하나만 → 확인 필요. 품목 이름 = items.ts 이름 + 그 품목 HS 10자리 공식 한글 품명의 5글자 이상 조각 + 감시 고시 PDF 이름(law-items.ts).
//   4글자 이하 조각(예: "마그네슘")은 다른 물질에도 걸려서 뺀다.
// 변경 내역: 처음 저장(표가 비어 있음)은 기준만. 그 뒤 우리 품목에 걸린 규칙의 신설·개정·종료(목록에서 빠짐)만 regulation_changes(source 'law')에 넣는다.
//   걸리지 않은 규칙은 표에만 남긴다. 고시의 부과 기간이 끝난 것은 변경 내역이 아니라 화면에서 "끝남"으로만 본다(antidumping-view.ts adEnded).

import { withChangeItems } from "./change-items";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BodyText, LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import { loadHsList } from "./hs-codes";
import { loadItemList } from "./item-list";
import { activeCodes, loadItemSettings } from "./item-settings";
import { ruleItemNames } from "./law-items";
import { versionText } from "./law-check";
import type { LawWatch } from "./law-watch";
import type { Change } from "./regulation-check";
import { AD_GROUP_NAME, AD_TABLE } from "./antidumping-view";
import { rateRowsFromTables, readHwpxTables } from "./hwpx-lite";
import type { RateRow } from "./hwpx-lite";
import type { AdMatch } from "./antidumping-view";

const GAP_MS = 300; // 지금 법령 감시와 같은 요청 간격

// ---- 읽기(원문 글자 → 값) ----

export type AdParsed = {
  goods: string;
  hsCodes: string[];
  countries: string;
  rateValues: number[];
  periodStart: string | null;
  periodEnd: string | null;
  periodText: string | null;
};

const iso = (y: string, m: string, d: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;

function hsCodes(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?<![\d.])(\d{4})\.(\d{2})(?:\.(\d{2,4}))?(?!\d)/g)) {
    const ch = Number(m[1].slice(0, 2));
    if (ch >= 1 && ch <= 97) out.add(`${m[1]}${m[2]}${m[3] ?? ""}`);
  }
  return [...out];
}

function rateValues(text: string): number[] {
  const vals: number[] = [];
  for (const m of text.matchAll(/│\s*(\d{1,3}(?:\.\d{1,2})?)\s*%?\s*│/g)) vals.push(Number(m[1]));
  for (const m of text.matchAll(/(\d{1,3}(?:\.\d{1,2})?)\s*(?:퍼센트|%)/g)) vals.push(Number(m[1]));
  return [...new Set(vals.filter((v) => v > 0 && v < 300))].sort((a, b) => a - b);
}

/** 이름 "○○산 △△에 대한 (잠정)덤핑방지관세 …" → 공급국·물품 */
function fromName(name: string): { countries: string; goods: string } {
  const m = name.match(/^(.*?)산\s+(.*?)에\s*대한\s*(?:잠정)?덤핑방지관세/);
  return { countries: m?.[1]?.trim() ?? "", goods: m?.[2]?.trim() ?? "" };
}

export function parseAdBody(kind: "부령" | "고시", name: string, body: BodyText): AdParsed {
  const n = fromName(name);
  if (kind === "부령") {
    // "이 규칙은 공포한 날부터 5년간 효력을 가진다"는 처음 제정한 규칙의 부칙에 있다. 개정된 규칙의 지금 시행일로 세면 틀리므로
    // 그 문장이 든 부칙의 머리 "부칙 <제1149호,2025.12.17>" 날짜를 시작일로 둔다(2026-12-04 확인: 일부개정·타법개정 3건).
    const m = body.addenda.match(/[^.。\n]*\d+\s*년간[^.。\n]*/) ?? body.articles.match(/[^.。\n]*\d+\s*년간[^.。\n]*/);
    const sentence = m?.[0]?.trim() ?? null;
    let start: string | null = null;
    if (m && m.input === body.addenda && m.index != null) {
      const heads = [...body.addenda.slice(0, m.index + m[0].length).matchAll(/부칙\s*<[^,>]*,\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?\s*>/g)];
      const h = heads.at(-1);
      if (h) start = iso(h[1], h[2], h[3]);
    }
    return {
      goods: n.goods,
      hsCodes: hsCodes(`${body.articles}\n${body.tables}`),
      countries: n.countries,
      rateValues: rateValues(`${body.tables}\n${body.articles}`),
      periodStart: start, // "N년간" 문장이 든 부칙의 날짜(없으면 null → 화면은 시행일로 계산)
      periodEnd: null,
      periodText: sentence,
    };
  }
  const t = body.articles;
  const range = t.match(/부과\s*기간[^:：]*[:：]\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?\s*[～~∼-]\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/);
  return {
    goods: t.match(/부과\s*대상\s*물품\s*[:：]\s*(.+?)(?=ㅇ|다\.|\n|$)/)?.[1]?.trim() || n.goods,
    hsCodes: hsCodes(t),
    countries: t.match(/공급국(?:\/관세영역)?\s*[:：]\s*(.+?)(?=나\.|\n|$)/)?.[1]?.trim() || n.countries,
    rateValues: rateValues(t),
    periodStart: range ? iso(range[1], range[2], range[3]) : null,
    periodEnd: range ? iso(range[4], range[5], range[6]) : null,
    periodText: range ? range[0].trim() : null,
  };
}

// ---- 잠정 고시 관세율(첨부 HWPX, 2026-12-04 31단계) ----

/**
 * 고시 첨부 중 HWPX 를 차례로 받아 머리줄에 "덤핑방지관세율"이 있는 표를 찾는다(첫 HWPX 가 "조문별 제개정이유서"인 고시가 있다).
 * 찾으면 공급국·공급자·관세율 줄(원문 그대로), HWPX 가 없거나(옛 HWP 만) 표가 없으면 null("원문 확인"). 요청: 본문 조회 1번 + HWPX 받기 1~2번.
 */
export async function readAdRates(adapter: LawAdapter, serialNo: string): Promise<{ rows: RateRow[] | null; files: string[] }> {
  const detail = await adapter.getAdmrulDetail(serialNo);
  const hwpx = detail.attachments.filter((a) => /\.hwpx$/i.test(a.name));
  for (const f of hwpx) {
    await new Promise((r) => setTimeout(r, GAP_MS));
    const file = await adapter.downloadFile(f.url);
    const rows = rateRowsFromTables(readHwpxTables(Buffer.from(file.bytes)));
    if (rows) return { rows, files: detail.attachments.map((a) => a.name) };
  }
  return { rows: null, files: detail.attachments.map((a) => a.name) };
}

/** 관세율 줄의 값들(숫자) */
export const rateValuesOf = (rows: RateRow[]) => [...new Set(rows.map((r) => Number(r.rate)).filter((v) => v > 0))].sort((a, b) => a - b);

// ---- 우리 품목과 맞추기 ----

export type AdItemIndex = { no: number; nameKo: string; hs6: Set<string>; names: string[] }[];

export async function loadAdItemIndex(db: SupabaseClient): Promise<AdItemIndex> {
  const [items, settings] = await Promise.all([loadItemList(db), loadItemSettings(db)]);
  const hsName = new Map((await loadHsList(db, items)).rows.map((x) => [x.code, x.nameKo])); // 76단계: DB 지금 판(없으면 JSON)
  const fromRules = ruleItemNames();
  return items.map((it) => {
    const codes = activeCodes(it, settings.get(it.no));
    const names = new Set([it.nameKo, ...(fromRules.get(it.no) ?? [])]);
    for (const c of codes) {
      for (const piece of String(hsName.get(c) ?? "").split(/[()（）,·ㆍ\s]+/)) if (/^[가-힣]{5,}$/.test(piece)) names.add(piece);
    }
    return { no: it.no, nameKo: it.nameKo, hs6: new Set(codes.map((c) => c.slice(0, 6))), names: [...names].filter(Boolean) };
  });
}

const tokens = (s: string) => new Set(s.split(/[^가-힣A-Za-z0-9]+/).filter(Boolean));

export function matchAdItems(index: AdItemIndex, rule: { hsCodes: string[]; text: string }): AdMatch[] {
  const rHs6 = new Set(rule.hsCodes.map((h) => h.slice(0, 6)));
  const words = tokens(rule.text);
  const out: AdMatch[] = [];
  for (const o of index) {
    const hs = [...rHs6].filter((h) => o.hs6.has(h));
    const names = o.names.filter((n) => words.has(n));
    if (hs.length || names.length) out.push({ no: o.no, level: hs.length && names.length ? "걸림" : "확인 필요", hs, names });
  }
  return out;
}

/** 입법·행정예고 맞추기(law-notices.ts planNotices 의 extra): 예고명에 "덤핑방지관세"가 있고 품목 이름이 단어로 나오면 덤핑방지관세 묶음에 붙인다. */
export const AD_WATCH: LawWatch = {
  kind: "law",
  name: AD_GROUP_NAME,
  query: "덤핑방지관세",
  applies: "확인 필요",
  appliesNote: null,
  why: "우리 품목에 덤핑방지관세(반덤핑)가 붙는지",
};

export function adNoticeMatcher(index: AdItemIndex) {
  return (n: { title: string }): LawWatch | null =>
    /덤핑방지관세/.test(n.title) && matchAdItems(index, { hsCodes: [], text: n.title }).length > 0 ? AD_WATCH : null;
}

// ---- 목록 ----

export type AdFound = { kind: "부령" | "고시"; version: LawVersion };

export function isAdLaw(v: LawVersion): boolean {
  return /덤핑방지관세/.test(v.name) && /부과에\s*관한\s*규칙/.test(v.name);
}

export function isAdNotice(v: LawVersion): boolean {
  return /잠정덤핑방지관세\s*부과/.test(v.name) && !/미부과/.test(v.name) && /고시/.test(v.lawType);
}

/** 목록 2번. 같은 법령ID가 여러 줄(시행일만 다른 줄)로 오면 가장 최근 공포(발령) 판 하나. */
export async function fetchAdList(adapter: LawAdapter): Promise<AdFound[]> {
  const laws = await adapter.searchCurrent("law", "덤핑방지관세");
  await new Promise((r) => setTimeout(r, GAP_MS));
  const notices = await adapter.searchCurrent("admrul", "잠정덤핑방지관세");
  const latest = new Map<string, AdFound>();
  const put = (kind: "부령" | "고시", v: LawVersion) => {
    const k = `${kind}|${v.lawKey}`;
    const had = latest.get(k);
    if (!had || (v.promulgatedOn ?? "") > (had.version.promulgatedOn ?? "") || ((v.promulgatedOn ?? "") === (had.version.promulgatedOn ?? "") && v.versionKey > had.version.versionKey)) {
      latest.set(k, { kind, version: v });
    }
  };
  for (const v of laws) if (isAdLaw(v)) put("부령", v);
  for (const v of notices) if (isAdNotice(v)) put("고시", v);
  return [...latest.values()];
}

// ---- 계획 ----

type DbAdRow = {
  id: number;
  kind: "부령" | "고시";
  law_key: string;
  version_key: string;
  name: string;
  promulgated_on: string | null;
  promulgation_no: string;
  revision_type: string;
  effective_on: string | null;
  goods: string;
  hs_codes: string[];
  matched_items: AdMatch[];
  is_active: boolean;
  body_read_at: string | null;
};

export type AdPlanLine = {
  found: AdFound;
  action: "새로" | "개정" | "그대로";
  id: number | null;
  parsed: AdParsed | null; // 본문을 읽은 경우
  matched: AdMatch[];
  /** 고시 첨부에서 읽은 관세율 줄(본문을 읽은 고시만, 2026-12-04). undefined = 읽지 않음, null = 읽었지만 표 없음(원문 확인) */
  rates?: RateRow[] | null;
};

export type AdPlan = {
  firstRun: boolean;
  lines: AdPlanLine[];
  gone: DbAdRow[]; // 목록에서 빠진 규칙(부과 기간 끝·폐지)
  changes: Change[];
  bodyReads: number;
  bodyFailures: string[];
};

export async function loadAdRows(db: SupabaseClient): Promise<DbAdRow[] | null> {
  const { data, error } = await db
    .from(AD_TABLE)
    .select("id, kind, law_key, version_key, name, promulgated_on, promulgation_no, revision_type, effective_on, goods, hs_codes, matched_items, is_active, body_read_at");
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return null;
    throw new Error(`${AD_TABLE} 읽기 실패: ${error.message}`);
  }
  return (data ?? []).map((r) => ({
    ...r,
    promulgated_on: r.promulgated_on == null ? null : String(r.promulgated_on).slice(0, 10),
    effective_on: r.effective_on == null ? null : String(r.effective_on).slice(0, 10),
    matched_items: (r.matched_items ?? []) as AdMatch[],
  })) as DbAdRow[];
}

const vText = (kind: "부령" | "고시", v: { promulgatedOn: string | null; promulgationNo: string; revisionType: string; effectiveOn: string | null }, today: string) =>
  versionText({ kind: kind === "부령" ? "law" : "admrul", ...v }, today);

/**
 * 계획(본문 읽기 포함, 쓰기 없음). readBody 는 시험에서 바꿔 끼울 수 있다(메모리 안에서 가짜 규칙을 더해 볼 때).
 * 처음 저장이면 모든 규칙의 본문을 읽고 변경 내역은 만들지 않는다.
 */
export async function planAntidumping(opts: {
  existing: DbAdRow[];
  found: AdFound[];
  index: AdItemIndex;
  today: string;
  readBody: (f: AdFound) => Promise<BodyText>;
  /** 고시 관세율(첨부 HWPX). 판이 바뀐(본문을 다시 읽는) 고시만 부른다. 없으면 읽지 않는다 */
  readRates?: (f: AdFound) => Promise<RateRow[] | null>;
  progress?: (text: string) => void;
}): Promise<AdPlan> {
  const { existing, found, index, today } = opts;
  const firstRun = existing.length === 0;
  const byKey = new Map(existing.map((r) => [`${r.kind}|${r.law_key}`, r]));
  const plan: AdPlan = { firstRun, lines: [], gone: [], changes: [], bodyReads: 0, bodyFailures: [] };
  const seen = new Set<string>();
  for (const [i, f] of found.entries()) {
    const k = `${f.kind}|${f.version.lawKey}`;
    seen.add(k);
    const old = byKey.get(k);
    const action: AdPlanLine["action"] = !old ? "새로" : old.version_key !== f.version.versionKey ? "개정" : "그대로";
    let parsed: AdParsed | null = null;
    if (action !== "그대로" || !old?.body_read_at) {
      if (plan.bodyReads > 0) await new Promise((r) => setTimeout(r, GAP_MS));
      opts.progress?.(`덤핑방지관세 본문 ${i + 1}/${found.length}`);
      try {
        parsed = parseAdBody(f.kind, f.version.name, await opts.readBody(f));
        plan.bodyReads++;
      } catch (e) {
        plan.bodyFailures.push(`${f.version.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // 맞추기는 매일 다시 한다(품목 목록이 바뀔 수 있음, 요청 없음). 본문을 안 읽었으면 표의 물품·HS 로.
    const goods = parsed?.goods ?? old?.goods ?? "";
    const hs = parsed?.hsCodes ?? old?.hs_codes ?? [];
    const matched = matchAdItems(index, { hsCodes: hs, text: `${goods} ${f.version.name}` });
    let rates: RateRow[] | null | undefined;
    if (parsed && f.kind === "고시" && opts.readRates) {
      try {
        rates = await opts.readRates(f);
      } catch (e) {
        plan.bodyFailures.push(`${f.version.name} 관세율 첨부: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    plan.lines.push({ found: f, action, id: old?.id ?? null, parsed, matched, rates });
    if (firstRun || matched.length === 0 || action === "그대로") continue;
    plan.changes.push(
      // 111단계: 걸린 품목 전체(메일 알림 거르기, change-items.ts)
      withChangeItems({
      source: "law",
      change_type: action === "새로" ? "추가" : "값 변경",
      item_no: matched[0].no, // 표에는 첫 품목
      name_ko: f.version.name,
      key: f.version.lawKey,
      field: action === "새로" ? "덤핑방지관세 신설" : "덤핑방지관세 개정",
      before_value: old ? vText(old.kind, { promulgatedOn: old.promulgated_on, promulgationNo: old.promulgation_no, revisionType: old.revision_type, effectiveOn: old.effective_on }, today) : null,
      after_value: vText(f.kind, f.version, today),
      applies: "확인 필요",
      revised_on: f.version.promulgatedOn,
      effective_on: f.version.effectiveOn,
    }, matched.map((m) => m.no)),
    );
  }
  for (const r of existing) {
    if (!r.is_active || seen.has(`${r.kind}|${r.law_key}`)) continue;
    plan.gone.push(r);
    const matched = matchAdItems(index, { hsCodes: r.hs_codes, text: `${r.goods} ${r.name}` });
    if (firstRun || matched.length === 0) continue;
    plan.changes.push(
      // 111단계: 걸린 품목 전체(메일 알림 거르기, change-items.ts)
      withChangeItems({
      source: "law",
      change_type: "삭제",
      item_no: matched[0].no, // 표에는 첫 품목
      name_ko: r.name,
      key: r.law_key,
      field: "덤핑방지관세 종료",
      before_value: vText(r.kind, { promulgatedOn: r.promulgated_on, promulgationNo: r.promulgation_no, revisionType: r.revision_type, effectiveOn: r.effective_on }, today),
      after_value: null,
      applies: "확인 필요",
      revised_on: null,
      effective_on: null,
    }, matched.map((m) => m.no)),
    );
  }
  return plan;
}

// ---- 저장 ----

export async function applyAntidumping(db: SupabaseClient, plan: AdPlan, now: Date): Promise<void> {
  const ts = now.toISOString();
  for (const l of plan.lines) {
    const v = l.found.version;
    const base = {
      kind: l.found.kind,
      law_key: v.lawKey,
      version_key: v.versionKey,
      name: v.name,
      law_type: v.lawType,
      promulgated_on: v.promulgatedOn,
      promulgation_no: v.promulgationNo,
      effective_on: v.effectiveOn,
      revision_type: v.revisionType,
      matched_items: l.matched,
      is_active: true,
      last_seen_at: ts,
    };
    const body = l.parsed
      ? {
          goods: l.parsed.goods,
          hs_codes: l.parsed.hsCodes,
          countries: l.parsed.countries,
          rate_values: l.parsed.rateValues,
          period_start: l.parsed.periodStart,
          period_end: l.parsed.periodEnd,
          period_text: l.parsed.periodText,
          body_read_at: ts,
        }
      : {};
    // 고시 관세율(첨부 HWPX): 읽었으면 rate_rows·rate_values 를 그 값으로(표가 없으면 비움 = "원문 확인")
    const rateCols = l.rates !== undefined ? { rate_rows: l.rates ?? [], rate_values: l.rates ? rateValuesOf(l.rates) : [] } : {};
    const res =
      l.id == null
        ? await db.from(AD_TABLE).insert({ ...base, ...body, ...rateCols, first_seen_at: ts })
        : await db.from(AD_TABLE).update({ ...base, ...body, ...rateCols }).eq("id", l.id);
    if (res.error) throw new Error(`${AD_TABLE} 저장 실패(${v.name}): ${res.error.message}`);
  }
  if (plan.gone.length > 0) {
    const { error } = await db.from(AD_TABLE).update({ is_active: false }).in("id", plan.gone.map((r) => r.id));
    if (error) throw new Error(`${AD_TABLE} 끄기 실패: ${error.message}`);
  }
  if (plan.changes.length > 0) {
    const { error } = await db.from("regulation_changes").insert(plan.changes.map((c) => ({ ...c, detected_at: ts })));
    if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  }
}

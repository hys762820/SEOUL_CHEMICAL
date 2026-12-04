// 관리 품목 추가·빼기(화면 "품목별 현재 규제" 탭). 서버에서만 쓴다. 부르는 쪽(item-actions.ts)이 로그인·허용 목록을 먼저 확인한다.
// - 미리보기(previewNewItem): DB 쓰기 없음. CAS 형식·체크숫자·중복, HS 10자리(UNI-PASS, 안 되면 HS부호 파일),
//   세관장확인 요건(코드 바꾸기 미리보기와 같은 방법), A·B·C(지금 기준 만들기와 같은 방법) 요약, 감시 목록에 없는 법령.
// - 저장(saveNewItem): 다시 같은 확인을 하고, 조회가 하나라도 실패하면 아무것도 저장하지 않는다(일부만 저장하면 다음 매일 확인에서
//   빠진 줄이 "신설"로 잡히므로). 품목 저장 → 그 품목의 세관장확인·A·B·C 지금 기준을 바로 넣는다(코드 바꾸기의 "기준 다시 저장"과 같은 규칙,
//   regulation_changes에는 넣지 않음) → 기록 "품목 추가". 같은 CAS의 뺀 품목이 있으면 새 번호를 만들지 않고 되살린다.
// - 빼기(removeItem): 추가 품목만. is_active=false, 그 품목의 지금 기준 줄도 is_active=false(다른 품목이 쓰는 HS 코드 줄은 그대로),
//   변경 내역은 지우지 않는다. 기록 "품목 빼기".
// 적용 여부는 지금 규칙 그대로: 세관장확인 줄은 applicability.ts customsApplies, A·B·C는 항상.
// - 해외 검색 이름(2026-12-04, 23단계): 미리보기에서 CAS 로 Wikidata 이름표를 찾아 언어별로 보여 주고(overseas-name-lookup.ts),
//   저장 때 품목과 같이 저장한다. 찾기가 실패해도 저장은 막지 않는다(상태 "조회 실패" → 해외 매일 확인 때 다시 찾음).
//   같은 CAS 로 되살리는 품목은 이름이 이미 있으면(찾음·항목 여러 개·못 찾음) 그대로 두고, 없으면 다시 찾는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { getCustomsRequirementsAdapter } from "../_adapters/customs-requirements";
import type { CustomsRequirement } from "../_adapters/customs-requirements";
import { collectRetries } from "../_adapters/data-go-kr/common";
import { getKecoChemicalsAdapter } from "../_adapters/keco-chemicals";
import { getKoshaMsdsAdapter } from "../_adapters/kosha-msds";
import { getNfaHazmatAdapter } from "../_adapters/nfa-hazmat";
import { getUnipassHsAdapter } from "../_adapters/unipass-hs";
import { customsApplies } from "./applicability";
import type { Applies } from "./applicability";
import { buildChemBaseline } from "./chem-baseline";
import { CHEM_SOURCES_SHORT, SOURCE_INFO } from "./change-words";
import { codesUnder, hsIndex } from "./hs-codes";
import { activeCodes, loadItemSettings, writeLog } from "./item-settings";
import { CUSTOM_ITEMS_TABLE, loadCustomItems, loadItemList } from "./item-list";
import type { ListItem } from "./item-list";
import type { RegulationItem } from "./items";
import { unwatchedLawNames } from "./law-items";
import { buildCasLookup, factsFromChem } from "./regulation-check";
import { getWikidataAdapter } from "../_adapters/wikidata";
import { RETRY_STATUSES, lookupOverseasNames, type FoundOverseasNames } from "./overseas-name-lookup";
import { namesToColumns } from "./custom-item-names";

export const ITEM_USES: RegulationItem["use"][] = ["미확인", "공업", "식품", "의약", "사료"];

export type NewItemInput = {
  nameKo: string;
  cas: string;
  codes: { code: string; label: string }[];
  use: RegulationItem["use"];
  note: string;
};

export type RequirementLine = { lawName: string; agencyName: string; documentName: string; startDate: string; applies: Applies };

export type CodeCheck = {
  code: string;
  label: string;
  exists: boolean | null; // null: 확인하지 못함
  checkedBy: "UNI-PASS" | "파일" | "확인 못 함";
  hsName: string; // 한글 품명
  note: string; // 안내(예: 조회 실패로 파일로 확인함)
  requirements: RequirementLine[];
  requirementsError: string; // 세관장확인 조회 실패
};

export type NewItemPreview = {
  canSave: boolean;
  errors: string[]; // 막는 이유
  input: NewItemInput; // 다듬은 입력
  hs6: string;
  revive: { itemNo: number; nameKo: string } | null; // 같은 CAS로 뺀 품목이 있으면 되살린다
  codes: CodeCheck[];
  candidates: { code: string; nameKo: string }[]; // 같은 6자리 안 다른 10자리(HS부호 파일 기준)
  chem: { A: string; B: string; C: string; failures: string[] };
  unwatchedLaws: string[];
  /**
   * 해외 검색 이름(외국어 품목 이름). null = 아직 찾지 않음(입력 오류로 멈춤).
   * kept = 되살리는 품목이라 예전에 찾은 이름을 그대로 쓴다(다시 찾지 않음).
   */
  overseasNames: (FoundOverseasNames & { kept: boolean }) | null;
};

export type SaveNewItemResult =
  | { ok: true; message: string; itemNo: number; customsRows: number; chemRows: number; unwatchedLaws: string[] }
  | { ok: false; error: string; failedSources?: string[] };

const SOURCE_NAME = { A: SOURCE_INFO.A.short, B: SOURCE_INFO.B.short, C: SOURCE_INFO.C.short } as const;

/** CAS 번호 형식(2~7자리-2자리-1자리)과 체크숫자. 맞으면 null, 틀리면 이유. */
export function casProblem(cas: string): string | null {
  if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) return "CAS 번호 형식이 아닙니다(예: 7664-93-9).";
  const digits = cas.replace(/-/g, "");
  const body = digits.slice(0, -1);
  const check = Number(digits.at(-1));
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i + 1);
  return sum % 10 === check ? null : "CAS 번호의 체크숫자가 맞지 않습니다. 번호를 다시 확인해 주세요.";
}

/** 입력 다듬기와 형식 오류. */
function normalize(raw: NewItemInput): { input: NewItemInput; errors: string[] } {
  const errors: string[] = [];
  const nameKo = String(raw.nameKo ?? "").trim().slice(0, 100);
  const cas = String(raw.cas ?? "").trim();
  const use = ITEM_USES.includes(raw.use) ? raw.use : "미확인";
  const note = String(raw.note ?? "").trim().slice(0, 300);
  const seen = new Set<string>();
  const codes: { code: string; label: string }[] = [];
  for (const c of raw.codes ?? []) {
    const code = String(c.code ?? "").replace(/[.\s-]/g, "");
    if (!code) continue;
    if (seen.has(code)) continue;
    seen.add(code);
    codes.push({ code, label: String(c.label ?? "").trim().slice(0, 60) });
  }
  if (!nameKo) errors.push("한글 품명을 적어 주세요.");
  const casErr = casProblem(cas);
  if (casErr) errors.push(casErr);
  if (codes.length === 0) errors.push("HS 10자리를 하나 이상 적어 주세요.");
  for (const c of codes) if (!/^\d{10}$/.test(c.code)) errors.push(`HS 10자리 숫자가 아닙니다: ${c.code}`);
  if (codes.length > 0 && new Set(codes.map((c) => c.code.slice(0, 6))).size > 1) {
    errors.push("한 품목의 HS 10자리는 앞 6자리가 같아야 합니다.");
  }
  if (codes.length > 10) errors.push("HS 10자리는 10개까지 적을 수 있습니다.");
  return { input: { nameKo, cas, codes, use, note }, errors };
}

function requirementLines(code: string, reqs: CustomsRequirement[]): RequirementLine[] {
  return reqs.map((r) => ({
    lawName: r.lawName,
    agencyName: r.agencyName,
    documentName: r.documentName,
    startDate: r.startDate,
    applies: customsApplies(code, r.lawName),
  }));
}

/** 미리보기(DB 쓰기 없음). saveNewItem도 이것으로 다시 확인한다. */
export async function previewNewItem(db: SupabaseClient, raw: NewItemInput): Promise<NewItemPreview & { _reqs: Map<string, CustomsRequirement[]> }> {
  const { input, errors } = normalize(raw);
  const out: NewItemPreview & { _reqs: Map<string, CustomsRequirement[]> } = {
    canSave: false,
    errors,
    input,
    hs6: input.codes[0]?.code.slice(0, 6) ?? "",
    revive: null,
    codes: [],
    candidates: [],
    chem: { A: "", B: "", C: "", failures: [] },
    unwatchedLaws: [],
    overseasNames: null,
    _reqs: new Map(),
  };
  let reviveNames: FoundOverseasNames | null = null; // 되살리는 품목의 예전 이름(다시 찾지 않을 때)

  // CAS 중복: 지금 품목 목록(켜진 것). 뺀 추가 품목과 같으면 되살린다.
  if (!casProblem(input.cas)) {
    const list = await loadItemList(db);
    const dup = list.find((it) => it.cas === input.cas);
    if (dup) errors.push(`이미 있는 품목입니다: ${dup.no}. ${dup.nameKo} (CAS ${dup.cas})`);
    else {
      const removed = (await loadCustomItems(db, { includeInactive: true })).find((r) => !r.isActive && r.cas === input.cas);
      if (removed) out.revive = { itemNo: removed.itemNo, nameKo: removed.nameKo };
      const old = removed?.overseasNames;
      if (old && !RETRY_STATUSES.includes(old.status)) {
        reviveNames = { ...old, checkedAt: old.checkedAt ?? "", error: "" };
      }
    }
  }
  if (errors.length > 0) return out;

  // HS 10자리: UNI-PASS(koenTp=1) → 안 되면 HS부호 파일
  const unipass = getUnipassHsAdapter();
  const file = hsIndex();
  const customs = getCustomsRequirementsAdapter();
  for (const [i, c] of input.codes.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 300));
    const check: CodeCheck = { ...c, exists: null, checkedBy: "확인 못 함", hsName: "", note: "", requirements: [], requirementsError: "" };
    let apiDone = false;
    if (unipass.source === "real") {
      try {
        const { result } = await collectRetries(() => unipass.searchByCode(c.code, "1"));
        if (!result.notice) {
          const row = result.rows.find((r) => r.hsSgn === c.code);
          check.exists = Boolean(row);
          check.hsName = row?.korePrnm ?? "";
          check.checkedBy = "UNI-PASS";
          apiDone = true;
        } else {
          check.note = `관세청 조회 안내: ${result.notice}`;
        }
      } catch {
        check.note = "관세청 HS부호 조회에 실패했습니다.";
      }
    }
    if (!apiDone) {
      const f = file.get(c.code);
      if (f) {
        check.exists = true;
        check.hsName = f.nameKo;
        check.checkedBy = "파일";
        check.note = check.note ? `${check.note} 파일로 확인함.` : "파일로 확인함.";
      } else {
        check.note = `${check.note} HS부호 파일에도 없어 확인하지 못했습니다.`.trim();
      }
    }
    if (check.exists === false) errors.push(`없는 HS 번호입니다: ${c.code}`);
    if (check.exists === null) errors.push(`HS 번호를 확인하지 못했습니다: ${c.code}`);
    // 세관장확인 요건(코드 바꾸기 미리보기와 같은 방법)
    if (check.exists) {
      try {
        const reqs = await customs.getRequirements(c.code);
        out._reqs.set(c.code, reqs);
        check.requirements = requirementLines(c.code, reqs);
      } catch (e) {
        check.requirementsError = `세관장확인 조회에 실패했습니다: ${e instanceof Error ? e.message : e}`.slice(0, 200);
        errors.push(`세관장확인 조회 실패: ${c.code}`);
      }
    }
    out.codes.push(check);
  }
  out.candidates = codesUnder(out.hs6)
    .filter((r) => !input.codes.some((c) => c.code === r.code))
    .slice(0, 8)
    .map((r) => ({ code: r.code, nameKo: r.nameKo }));

  // A·B·C: 지금 기준 만들기와 같은 방법(chem-baseline.ts)
  const temp: RegulationItem = {
    no: 0,
    nameKo: input.nameKo,
    cas: input.cas,
    hs6: out.hs6,
    hsk10: input.codes,
    sharedCode: "아니오",
    use: input.use,
    note: input.note,
  };
  const { result: chem } = await collectRetries(() =>
    buildChemBaseline({ adapters: { A: getKecoChemicalsAdapter(), B: getKoshaMsdsAdapter(), C: getNfaHazmatAdapter() }, items: [temp] }),
  );
  const s = chem.summaries[0];
  out.chem = {
    A: s?.A ?? "",
    B: s?.B ?? "",
    C: s?.C ?? "",
    failures: chem.failures.map((f) => SOURCE_NAME[f.source]),
  };
  if (chem.failures.length) errors.push(`조회 실패: ${out.chem.failures.join(", ")}`);
  (out as { _chem?: typeof chem })._chem = chem;

  out.unwatchedLaws = unwatchedLawNames([...out._reqs.values()].flat().map((r) => r.lawName));

  // 해외 검색 이름: 되살리는 품목은 예전 이름 그대로, 아니면 Wikidata 에서 찾기(검색 1번 + 이름표 1번). 실패해도 저장은 막지 않는다
  out.overseasNames = reviveNames
    ? { ...reviveNames, kept: true }
    : { ...(await lookupOverseasNames(getWikidataAdapter(), input.cas, s?.engNames ?? [])), kept: false };

  out.canSave = errors.length === 0;
  return out;
}

/** 해외 검색 이름 칸이 아직 없을 때(표 파일 반영 전)의 오류: 이름 없이 다시 저장한다 */
function isMissingColumn(error: { code?: string; message: string }): boolean {
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(error.message);
}

/** 저장: 다시 확인하고 품목 + 지금 기준 + 기록. */
export async function saveNewItem(db: SupabaseClient, raw: NewItemInput, user: string): Promise<SaveNewItemResult> {
  const p = await previewNewItem(db, raw);
  if (!p.canSave) {
    const failedSources = [...p.chem.failures, ...p.codes.filter((c) => c.requirementsError).map((c) => `세관장확인 ${c.code}`)];
    return { ok: false, error: `저장하지 않았습니다: ${p.errors.join(" / ")}`, ...(failedSources.length ? { failedSources } : {}) };
  }
  const chem = (p as { _chem?: Awaited<ReturnType<typeof buildChemBaseline>> })._chem!;
  const now = new Date().toISOString();
  const row = {
    name_ko: p.input.nameKo,
    cas: p.input.cas,
    hs6: p.hs6,
    hsk10: p.input.codes,
    use: p.input.use,
    note: p.input.note,
    is_active: true,
    updated_at: now,
  };

  // 해외 검색 이름 칸(되살리는 품목이 예전 이름을 그대로 쓰면 고치지 않는다). 칸이 아직 없으면(표 파일 반영 전) 이름 없이 저장
  const names = p.overseasNames && !p.overseasNames.kept ? namesToColumns(p.overseasNames) : {};

  // 1) 품목 저장(같은 CAS의 뺀 품목이면 되살림, 번호 그대로)
  let itemNo: number;
  if (p.revive) {
    let { error } = await db.from(CUSTOM_ITEMS_TABLE).update({ ...row, ...names }).eq("item_no", p.revive.itemNo).eq("is_active", false);
    if (error && isMissingColumn(error)) ({ error } = await db.from(CUSTOM_ITEMS_TABLE).update(row).eq("item_no", p.revive.itemNo).eq("is_active", false));
    if (error) return { ok: false, error: `품목 저장 실패: ${error.message}` };
    itemNo = p.revive.itemNo;
  } else {
    const insert = (cols: Record<string, unknown>) => db.from(CUSTOM_ITEMS_TABLE).insert({ ...row, ...cols, created_by: user }).select("item_no").single();
    let { data, error } = await insert(names);
    if (error && isMissingColumn(error)) ({ data, error } = await insert({}));
    if (error || !data) return { ok: false, error: `품목 저장 실패: ${error?.message ?? "번호를 받지 못했습니다"}` };
    itemNo = Number(data.item_no);
  }

  // 2) 지금 기준: 세관장확인(코드 바꾸기의 "기준 다시 저장"과 같은 upsert), A·B·C(매일 비교와 같은 줄 모양)
  const customsRows = [...p._reqs.entries()].flatMap(([code, reqs]) =>
    reqs.map((r) => ({
      hs_code: code,
      law_code: r.lawCode,
      law_name: r.lawName,
      agency_code: r.agencyCode,
      agency_name: r.agencyName,
      document_name: r.documentName,
      start_date: r.startDate,
      last_seen_at: now,
      is_active: true,
    })),
  );
  if (customsRows.length > 0) {
    const { error } = await db
      .from("regulation_customs_requirements")
      .upsert(customsRows, { onConflict: "hs_code,law_code,agency_code,document_name" });
    if (error) return { ok: false, error: `품목은 저장했지만 세관장확인 기준 저장에 실패했습니다: ${error.message}` };
  }
  const facts = factsFromChem(chem, buildCasLookup([{ no: itemNo, nameKo: p.input.nameKo, cas: p.input.cas }]));
  const chemRows = facts.map((f) => ({ ...f.row, last_seen_at: now, is_active: true }));
  if (chemRows.length > 0) {
    const { error } = await db.from("regulation_chem_facts").upsert(chemRows, { onConflict: "cas,source,category" });
    if (error) return { ok: false, error: `품목은 저장했지만 ${CHEM_SOURCES_SHORT} 기준 저장에 실패했습니다: ${error.message}` };
  }

  // 3) 기록
  await writeLog(
    { db, user },
    itemNo,
    "품목 추가",
    p.revive ? "뺀 품목" : "",
    `${p.input.nameKo} (CAS ${p.input.cas}, HS ${p.input.codes.map((c) => c.code).join(", ")})`,
  );
  return {
    ok: true,
    itemNo,
    customsRows: customsRows.length,
    chemRows: chemRows.length,
    unwatchedLaws: p.unwatchedLaws,
    message: `${p.revive ? "되살렸습니다" : "추가했습니다"}: ${itemNo}. ${p.input.nameKo} — 세관장확인 요건 ${customsRows.length}줄, ${CHEM_SOURCES_SHORT} ${chemRows.length}줄을 지금 기준으로 넣었습니다.`,
  };
}

/** 빼기(추가 품목만). */
export async function removeItem(db: SupabaseClient, itemNo: number, user: string): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const custom = (await loadCustomItems(db)).find((r) => r.itemNo === itemNo);
  if (!custom) return { ok: false, error: "뺄 수 있는 품목이 아닙니다(기본 품목이거나 이미 뺐습니다)." };
  const [list, settings] = await Promise.all([loadItemList(db), loadItemSettings(db)]);
  const me = list.find((it) => it.no === itemNo) as ListItem;
  const myCodes = activeCodes(me, settings.get(itemNo));
  const otherCodes = new Set(list.filter((it) => it.no !== itemNo).flatMap((it) => activeCodes(it, settings.get(it.no))));
  const otherCas = new Set(list.filter((it) => it.no !== itemNo).map((it) => it.cas));

  const { error } = await db
    .from(CUSTOM_ITEMS_TABLE)
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("item_no", itemNo);
  if (error) return { ok: false, error: `빼기 실패: ${error.message}` };

  // 지금 기준 줄 끄기(다른 품목이 쓰는 코드·CAS는 그대로). 변경 내역은 지우지 않는다.
  const codesOff = myCodes.filter((c) => !otherCodes.has(c));
  if (codesOff.length > 0) {
    const { error: e1 } = await db.from("regulation_customs_requirements").update({ is_active: false }).in("hs_code", codesOff).eq("is_active", true);
    if (e1) return { ok: false, error: `품목은 뺐지만 세관장확인 기준 정리에 실패했습니다: ${e1.message}` };
  }
  if (!otherCas.has(me.cas)) {
    const { error: e2 } = await db.from("regulation_chem_facts").update({ is_active: false }).eq("cas", me.cas).eq("is_active", true);
    if (e2) return { ok: false, error: `품목은 뺐지만 ${CHEM_SOURCES_SHORT} 기준 정리에 실패했습니다: ${e2.message}` };
  }
  await writeLog({ db, user }, itemNo, "품목 빼기", `${me.nameKo} (CAS ${me.cas})`, "뺌");
  return { ok: true, message: `뺐습니다: ${itemNo}. ${me.nameKo}. 변경 내역 기록은 그대로 남습니다.` };
}

// ---- 품목 추가: 이름으로 찾기 (DB 쓰기 없음) ----

export type ItemCandidates = {
  query: string;
  cas: { searched: boolean; source: string; note: string; items: { nameKo: string; nameEn: string; cas: string }[] }; // 최대 20
  hs: { searched: boolean; note: string; items: { code: string; nameKo: string }[] }; // HS 10자리별로 묶음, 최대 30
};

export type HsCandidates = {
  hs6: string;
  note: string;
  items: { code: string; nameKo: string; parent: string; checkedBy: "UNI-PASS" | "파일" }[]; // 최대 30
};

const HAS_HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;

/**
 * 물질 이름으로 CAS 후보와 HS 후보를 찾는다.
 * - CAS: 이름에 한글이 있으면 안전보건공단 MSDS API 국문명 검색(searchCnd=0), 아니면 한국환경공단 화학물질 정보 API 영문명 검색
 *   (공식 명세상 영문명·CAS·고유번호만, 대소문자에 따라 결과가 달라 입력 그대로와 첫 글자 대문자로 두 번 찾아 합친다).
 *   둘 다 이름이 정확히 같은 것을 맨 위에, 그다음 이름이 그 말로 시작하는 것, 짧은 이름 순. 최대 20개.
 * - HS: 관세청 UNI-PASS HS부호 물품명 검색(prnm, koenTp=1). 세종부호별로 여러 줄 오므로 HS 10자리별로 묶는다.
 */
export async function searchItemCandidates(raw: string): Promise<ItemCandidates> {
  const name = raw.trim().slice(0, 50);
  const out: ItemCandidates = {
    query: name,
    cas: { searched: false, source: "", note: "", items: [] },
    hs: { searched: false, note: "", items: [] },
  };
  if (!name) {
    out.cas.note = out.hs.note = "찾을 이름을 적어 주세요.";
    return out;
  }

  // CAS 후보
  const keco = getKecoChemicalsAdapter();
  const msds = getKoshaMsdsAdapter();
  if (HAS_HANGUL.test(name)) {
    out.cas.source = "MSDS";
    if (msds.source !== "real") {
      out.cas.note = "MSDS 조회 설정이 없어 찾지 않았습니다.";
    } else {
      try {
        const { result } = await collectRetries(() => msds.searchByKoreanName(name));
        const byCas = new Map<string, { nameKo: string; nameEn: string; cas: string }>();
        for (const h of result) if (!byCas.has(h.cas)) byCas.set(h.cas, { nameKo: h.nameKo, nameEn: "", cas: h.cas });
        const q = name.replace(/\s+/g, "");
        const key = (x: { nameKo: string }) => x.nameKo.replace(/\s+/g, "");
        const rank = (x: { nameKo: string }) => (key(x) === q ? 0 : key(x).startsWith(q) ? 1 : 2);
        out.cas.items = [...byCas.values()].sort((a, b) => rank(a) - rank(b) || a.nameKo.length - b.nameKo.length).slice(0, 20);
        out.cas.searched = true;
      } catch {
        out.cas.note = "MSDS 조회에 실패했습니다. 잠시 뒤 다시 찾거나 CAS를 직접 입력하세요.";
      }
    }
  } else if (keco.source !== "real") {
    out.cas.source = "화학물질 정보";
    out.cas.note = "화학물질 정보 조회 설정이 없어 찾지 않았습니다.";
  } else {
    out.cas.source = "화학물질 정보";
    try {
      const variants = [...new Set([name, name.charAt(0).toUpperCase() + name.slice(1)])];
      const byCas = new Map<string, { nameKo: string; nameEn: string; cas: string }>();
      for (const [i, v] of variants.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, 300));
        const { result } = await collectRetries(() => keco.searchByEnglishName(v));
        for (const h of result) {
          if (!byCas.has(h.cas)) byCas.set(h.cas, { nameKo: [h.nameKo, h.nameKo2].filter(Boolean).join(" / "), nameEn: h.nameEn, cas: h.cas });
        }
      }
      const q = name.toLowerCase();
      const rank = (x: { nameEn: string }) => (x.nameEn.toLowerCase() === q ? 0 : x.nameEn.toLowerCase().startsWith(q) ? 1 : 2);
      out.cas.items = [...byCas.values()].sort((a, b) => rank(a) - rank(b) || a.nameEn.length - b.nameEn.length).slice(0, 20);
      out.cas.searched = true;
    } catch {
      out.cas.note = "화학물질 정보 조회에 실패했습니다. 잠시 뒤 다시 찾거나 CAS를 직접 입력하세요.";
    }
  }

  // HS 후보
  const unipass = getUnipassHsAdapter();
  if (unipass.source !== "real") {
    out.hs.note = "관세청 HS부호 조회 설정이 없어 찾지 않았습니다. HS 6자리로 찾거나 직접 입력하세요.";
  } else {
    try {
      const { result } = await collectRetries(() => unipass.searchByName(name, "1"));
      if (result.notice) out.hs.note = `관세청 조회 안내: ${result.notice}`;
      const byCode = new Map<string, string>();
      for (const r of result.rows) if (/^\d{10}$/.test(r.hsSgn) && !byCode.has(r.hsSgn)) byCode.set(r.hsSgn, r.korePrnm);
      out.hs.items = [...byCode.entries()].slice(0, 30).map(([code, nameKo]) => ({ code, nameKo }));
      out.hs.searched = !result.notice;
    } catch {
      out.hs.note = "관세청 HS부호 조회에 실패했습니다. 잠시 뒤 다시 찾거나 HS 6자리로 찾아 주세요.";
    }
  }
  return out;
}

/**
 * HS 6자리 아래 10자리: HS부호 전체 목록(hs-codes-all.json, update-hs-list.mjs가 공개 파일에서 만든 것)에서 꺼내
 * 하나씩 UNI-PASS로 있는지 확인한다(없는 번호는 뺀다). UNI-PASS를 쓸 수 없으면 파일 목록을 "파일로 확인함"으로 보여 준다.
 */
export async function searchHs6Candidates(raw: string): Promise<HsCandidates> {
  const hs6 = raw.replace(/[.\s-]/g, "").slice(0, 6);
  const out: HsCandidates = { hs6, note: "", items: [] };
  if (!/^\d{6}$/.test(hs6)) {
    out.note = "HS 6자리 숫자를 적어 주세요.";
    return out;
  }
  const { default: all } = await import("./hs-codes-all.json", { with: { type: "json" } });
  const rows = (all.rows as string[][])
    .filter((r) => (r[0] ?? "").startsWith(hs6))
    .slice(0, 30)
    .map((r) => [r[0] ?? "", r[1] ?? "", r[2] ?? ""] as const);
  if (rows.length === 0) {
    out.note = "HS부호 목록에 이 6자리 아래 번호가 없습니다.";
    return out;
  }
  const unipass = getUnipassHsAdapter();
  if (unipass.source !== "real") {
    out.items = rows.map(([code, nameKo, parent]) => ({ code, nameKo, parent, checkedBy: "파일" as const }));
    out.note = "관세청 HS부호 조회 설정이 없어 파일로 확인했습니다.";
    return out;
  }
  let failed = 0;
  for (const [i, [code, nameKo, parent]] of rows.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 300));
    try {
      const { result } = await collectRetries(() => unipass.searchByCode(code, "1"));
      const row = result.rows.find((x) => x.hsSgn === code);
      if (row) out.items.push({ code, nameKo: row.korePrnm || nameKo, parent, checkedBy: "UNI-PASS" });
    } catch {
      failed++;
      out.items.push({ code, nameKo, parent, checkedBy: "파일" });
    }
  }
  if (failed) out.note = `관세청 조회에 실패한 ${failed}개는 파일로 확인했습니다.`;
  if (out.items.length === 0) out.note = "이 6자리 아래에 지금 있는 번호가 없습니다.";
  return out;
}

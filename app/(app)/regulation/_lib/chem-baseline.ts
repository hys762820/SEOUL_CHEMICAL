// CAS 번호로 화학물질 API를 조회해 화학물질 규제 기준표를 만든다.
//   A 한국환경공단_화학물질 정보: 화학물질관리법 등 물질 분류, 함량, 고시
//   B 안전보건공단_MSDS: 15번 법적 규제현황, 2번 유해성·위험성 분류
//   C 소방청_국가 위험물 정보: 위험물안전관리법 품명, UN 번호
//   D 한국환경공단_유독물 GHS(2026-12-05, 42단계): 신호어, 그림문자, M계수, GHS 분류(항목별 등급·유해위험코드)
//   E 해양수산부_위험물정보 IMDG(42단계): 같은 실행의 C UN 번호로 찾은 해상 운송 등급·포장등급·비상조치·적재방법
//     UN 번호가 없는 품목은 부르지 않고 줄도 없다. C 조회가 실패한 품목은 E 도 실패로 둔다(지난 줄을 지우지 않게).
//     (2026-12-07, 49단계) 소방청 자료에 그 CAS 가 없으면(검색 결과 없음) 같은 실행의 B(MSDS 목록) UN 번호로 E 를 찾는다(notice_info "UN 2693 (MSDS)").
//     MSDS 에도 UN 번호가 없으면 E 에 "UN 번호 = 해당 없음"(notice_info "MSDS") 한 줄을 남겨 해상 운송 위험물이 아님을 판단할 수 있게 한다.
//     B 조회가 실패했으면 E 를 부르지 않고 줄도 없다(모름). MSDS 근거 줄은 처음 한 번 기준 저장만 한다(regulation-check.ts).
// 품목은 items.ts만 쓰고, 조회는 각 어댑터만 쓴다.

import type { KecoChemicalsAdapter, KecoLookup } from "../_adapters/keco-chemicals";
import type { GhsLookup, KecoGhsAdapter } from "../_adapters/keco-ghs";
import type { KoshaMsdsAdapter, MsdsItem, MsdsLookup } from "../_adapters/kosha-msds";
import type { ImdgLookup, MofImdgAdapter } from "../_adapters/mof-imdg";
import type { HazmatLookup, NfaHazmatAdapter } from "../_adapters/nfa-hazmat";
import type { RegulationItem } from "./items";

// F = 식품첨가물공전(60단계): 품목마다 묻지 않고 목록 전체를 일주일에 한 번 받는다(food-additive.ts). 그래서 CHEM_SOURCE_LIST 에는 없다
export type ChemSource = "A" | "B" | "C" | "D" | "E" | "F";
/** 품목마다 묻는 출처(F 식품첨가물공전은 목록 전체를 따로 받는다) */
export type LookupChemSource = Exclude<ChemSource, "F">;
export const CHEM_SOURCE_LIST: readonly LookupChemSource[] = ["A", "B", "C", "D", "E"];

/** D(GHS) 분류 줄의 category 앞부분. 예: "GHS 분류 > 피부 부식성/자극성" */
export const GHS_HAZARD_PREFIX = "GHS 분류 > ";

export const NOT_APPLICABLE = "해당 없음"; // 찾았는데 그 분류에 해당하지 않음
export const NOT_FOUND = "검색 결과 없음"; // 그 CAS가 API에 아예 없음
/** 원본 칸이 비어 있음(MSDS 가 쓰는 말과 같음). 빈칸을 "해당 없음"으로 바꾸지 않는다(2026-12-12). 화면 판단은 reg-status.ts */
export const NO_DATA = "자료없음";
/** E 줄의 UN 번호를 MSDS 에서 가져왔다는 표시(49단계): notice_info "MSDS" 또는 "UN 2693 (MSDS)" */
export const MSDS_UN_MARK = "MSDS";
export const MSDS_UN_MARK_PAREN = "(MSDS)";

export type ChemBaselineRow = {
  no: number;
  nameKo: string;
  cas: string;
  source: ChemSource;
  category: string; // 분류 이름
  value: string;
  noticeInfo: string; // 고시 번호·날짜 (있으면)
};

export type ChemBaselineFailure = {
  no: number;
  nameKo: string;
  cas: string;
  source: ChemSource;
  error: string;
};

export type ChemItemSummary = {
  no: number;
  nameKo: string;
  cas: string;
  A: string;
  B: string;
  C: string;
  D: string;
  E: string;
  /** 한국환경공단 영문명(A 조회 응답의 sbstnNmEng, 해외 검색 영어 다른 이름 근거, 2026-12-04). 없으면 빈 목록 */
  engNames: string[];
};

export type ChemBaseline = {
  rows: ChemBaselineRow[];
  failures: ChemBaselineFailure[];
  summaries: ChemItemSummary[];
  lookupCount: number; // 실제로 부른 API 조회 수(E 는 UN 번호가 있는 품목만)
  /** 응답은 왔는데 원본 칸이 비어 있던 자리 "CAS|출처|분류"(2026-12-12). 지난 값을 지키는 데만 쓴다(collect-guard.ts) */
  blanks: Set<string>;
};

export type ChemAdapters = {
  A: KecoChemicalsAdapter;
  B: KoshaMsdsAdapter;
  C: NfaHazmatAdapter;
  D: KecoGhsAdapter;
  E: MofImdgAdapter;
};

type Options = {
  adapters: ChemAdapters;
  items: readonly RegulationItem[];
  delayMs?: number; // 호출 사이 쉬는 시간
  onLookup?: (item: RegulationItem, source: LookupChemSource, index: number, total: number) => void;
};

export async function buildChemBaseline({
  adapters,
  items,
  delayMs = 300,
  onLookup,
}: Options): Promise<ChemBaseline> {
  const rows: ChemBaselineRow[] = [];
  const failures: ChemBaselineFailure[] = [];
  const summaries: ChemItemSummary[] = [];
  const blanks = new Set<string>();
  const total = items.length * CHEM_SOURCE_LIST.length; // 진행 표시용(E 는 건너뛸 수 있다)
  let index = 0;
  let calls = 0;
  const pause = async () => {
    if (calls > 0 && delayMs > 0) await sleep(delayMs);
    calls++;
  };

  for (const item of items) {
    const summary: ChemItemSummary = { no: item.no, nameKo: item.nameKo, cas: item.cas, A: "", B: "", C: "", D: "", E: "", engNames: [] };
    // C 결과의 UN 번호(E 조회용). undefined = C 조회 실패
    let unNo: string | undefined;
    // C 에 그 CAS 가 없음(검색 결과 없음, 49단계)
    let cNotFound = false;
    // B(MSDS 목록)의 UN 번호(49단계, C 에 그 CAS 가 없을 때 E 조회용). undefined = B 조회 실패
    let msdsUn: string | undefined;
    let unFromMsds = false;
    for (const source of CHEM_SOURCE_LIST) {
      const base = { no: item.no, nameKo: item.nameKo, cas: item.cas, source };
      if (source === "E") {
        if (unNo === "" && cNotFound && msdsUn !== undefined) {
          // 소방청에 없는 품목(49단계): MSDS UN 번호로. 없으면 "해당 없음" 줄(해상 운송 위험물 아님)
          if (/^\d{4}$/.test(msdsUn)) {
            unNo = msdsUn;
            unFromMsds = true;
          } else {
            rows.push({ ...base, category: "UN 번호", value: NOT_APPLICABLE, noticeInfo: MSDS_UN_MARK });
            blanks.add(`${item.cas}|E|UN 번호`);
            summary.E = "UN 번호 없음(MSDS)";
            index++;
            continue;
          }
        }
        if (unNo === undefined) {
          failures.push({ ...base, error: "소방청 UN 번호를 확인하지 못해 해상 위험물(IMDG)을 찾지 않았습니다" });
          summary.E = "실패";
          index++;
          continue;
        }
        if (!/^\d{4}$/.test(unNo)) {
          summary.E = "UN 번호 없음";
          index++;
          continue;
        }
      }
      await pause();
      onLookup?.(item, source, index, total);
      index++;
      try {
        let result: { rows: Omit<ChemBaselineRow, keyof typeof base>[]; summary: string; blanks?: string[] };
        if (source === "A") {
          const keco = await adapters.A.lookupByCas(item.cas);
          summary.engNames = [...new Set(keco.substances.map((x) => x.nameEng).filter(Boolean))];
          result = fromKeco(keco);
        } else if (source === "B") {
          const msds = await adapters.B.lookupByCas(item.cas);
          msdsUn = msds.chemicals.map((c) => c.unNo.trim()).find((u) => /^\d{4}$/.test(u)) ?? "";
          result = fromMsds(msds);
        }
        else if (source === "C") {
          const hz = await adapters.C.lookupByCas(item.cas);
          unNo = hz.found && hz.material ? hz.material.unNo.trim() : "";
          cNotFound = !hz.found || !hz.material;
          result = fromHazmat(hz);
        } else if (source === "D") result = fromGhs(await adapters.D.lookupByCas(item.cas));
        else result = fromImdg(await adapters.E.lookupByUn(unNo!), unNo!, unFromMsds);
        rows.push(...result.rows.map((r) => ({ ...base, ...r })));
        for (const c of result.blanks ?? []) blanks.add(`${item.cas}|${source}|${c}`);
        summary[source] = result.summary;
      } catch (e) {
        failures.push({ ...base, error: e instanceof Error ? e.message : String(e) });
        summary[source] = "실패";
      }
    }
    summaries.push(summary);
  }

  return { rows, failures, summaries, lookupCount: calls, blanks };
}

type PartialRow = { category: string; value: string; noticeInfo: string };

const notFound = (): { rows: PartialRow[]; summary: string } => ({
  rows: [{ category: "", value: NOT_FOUND, noticeInfo: "" }],
  summary: NOT_FOUND,
});

// ---- A: 물질 분류 ----
function fromKeco(r: KecoLookup): { rows: PartialRow[]; summary: string } {
  if (!r.found) return notFound();
  const rows: PartialRow[] = [];
  for (const sub of r.substances) {
    for (const c of sub.classifications) {
      rows.push({
        category: c.typeName,
        value: ["해당", c.uniqueNo && `고유번호 ${c.uniqueNo}`, c.content && `함량 ${c.content}`, c.exception && `예외 ${c.exception}`]
          .filter(Boolean)
          .join(" · "),
        noticeInfo: [c.noticeInfo, formatYmd(c.noticeDate)].filter(Boolean).join(" "),
      });
    }
  }
  if (rows.length === 0) {
    return { rows: [{ category: "물질분류", value: NOT_APPLICABLE, noticeInfo: "" }], summary: NOT_APPLICABLE };
  }
  return { rows, summary: unique(rows.map((x) => x.category)).join(", ") };
}

// ---- B: MSDS 15번 법적 규제현황 + 2번 유해성·위험성 분류 ----
const HAZARD_CLASS_CODE = "B02"; // 2번 중 "유해성·위험성 분류"

function fromMsds(r: MsdsLookup): { rows: PartialRow[]; summary: string; blanks?: string[] } {
  if (!r.found) return notFound();
  const rows: PartialRow[] = [];
  const blanks: string[] = [];
  const regulatedLaws: string[] = [];

  for (const chem of r.chemicals) {
    const byCode = new Map(chem.regulations.map((it) => [it.code, it]));
    const regRows = chem.regulations
      .filter((it) => it.detail !== "")
      .map((it) => ({
        category: categoryPath(it, byCode),
        value: msdsValue(it.detail),
        noticeInfo: "",
      }));
    if (regRows.length === 0) {
      regRows.push({ category: "법적 규제현황", value: NOT_APPLICABLE, noticeInfo: "" });
    }
    rows.push(...regRows);
    blanks.push(...chem.regulations.filter((it) => it.detail === "").map((it) => categoryPath(it, byCode)));
    for (const it of chem.regulations) {
      if (it.level === 1 && it.detail !== "" && msdsValue(it.detail) !== NOT_APPLICABLE) {
        regulatedLaws.push(shortLaw(it.name));
      }
    }

    const hazard = chem.hazards.find((it) => it.code === HAZARD_CLASS_CODE);
    rows.push({
      category: "유해성·위험성 분류",
      value: hazard && hazard.detail ? msdsValue(hazard.detail) : NO_DATA,
      noticeInfo: "",
    });
    if (!hazard?.detail) blanks.push("유해성·위험성 분류");
  }
  const laws = unique(regulatedLaws);
  return { rows, summary: laws.length ? laws.join(", ") : `규제 ${NOT_APPLICABLE}`, blanks };
}

function categoryPath(it: MsdsItem, byCode: Map<string, MsdsItem>): string {
  const names = [it.name];
  let parent = byCode.get(it.upCode);
  while (parent) {
    names.unshift(parent.name);
    parent = byCode.get(parent.upCode);
  }
  return names.join(" > ");
}

function msdsValue(detail: string): string {
  const v = detail.split("|").map((x) => x.trim()).filter(Boolean).join(", ");
  // "해당없음", "해당없음(비위험물) (？)"처럼 "해당없음"으로 시작하면 해당 없음으로 본다.
  if (v === "") return NO_DATA;
  return v.replace(/\s/g, "").startsWith("해당없음") ? NOT_APPLICABLE : v;
}

function shortLaw(name: string): string {
  return name.replace(/에 의한 규제$/, "").replace(/ 규제$/, "");
}

// ---- C: 위험물안전관리법 품명, UN 번호 ----
function fromHazmat(r: HazmatLookup): { rows: PartialRow[]; summary: string; blanks?: string[] } {
  if (!r.found || !r.material) return notFound();
  const m = r.material;
  // "비위험물 비위험물"처럼 오면 위험물이 아니다.
  const isHazmat = m.hazardClass !== "" && !m.hazardClass.startsWith("비위험물");
  // 품명 칸이 비었으면 위험물인지 모른다("비위험물"이라고 적힌 것과 다름, 2026-12-12)
  const hazardValue = isHazmat ? m.hazardClass : m.hazardClass === "" ? NO_DATA : NOT_APPLICABLE;
  // 빈칸인데 "해당 없음"으로 저장한다(예전 줄과 같게 두어야 가짜 변경이 생기지 않음). 화면은 정보 없음으로 본다(reg-status.ts seaStatus)
  const unValue = m.unNo || NOT_APPLICABLE;
  return {
    rows: [
      { category: "위험물안전관리법 품명", value: hazardValue, noticeInfo: "" },
      { category: "UN 번호", value: unValue, noticeInfo: "" },
    ],
    blanks: [...(m.hazardClass === "" ? ["위험물안전관리법 품명"] : []), ...(m.unNo ? [] : ["UN 번호"])],
    summary: isHazmat ? `${m.hazardClass}${m.unNo ? ` (UN ${m.unNo})` : ""}` : `비위험물${m.unNo ? ` (UN ${m.unNo})` : ""}`,
  };
}

// ---- D: 유독물 GHS(환경부 고시 분류) ----
// 분류가 없는 물질도 1줄 오므로, 신호어·그림문자·M계수·분류가 모두 없으면 "GHS 분류: 해당 없음" 한 줄.
// 한 CAS 에 물질이 여럿이면 같은 칸 값을 " / " 로 잇는다. API 물질 이름은 남기지 않는다(화면은 우리 품목 이름).
function fromGhs(r: GhsLookup): { rows: PartialRow[]; summary: string } {
  if (!r.found) return notFound();
  const subs = r.substances;
  const signal = unique(subs.map((s) => s.signalWord).filter(Boolean));
  const pictos = unique(subs.flatMap((s) => s.pictograms));
  const mFactor = unique(subs.map((s) => s.mFactor).filter(Boolean));
  const hazards = new Map<string, string[]>();
  for (const h of subs.flatMap((s) => s.hazards)) {
    const v = `구분 ${h.grade || "-"}${h.hCode ? ` (${h.hCode})` : ""}`;
    hazards.set(h.item, unique([...(hazards.get(h.item) ?? []), v]));
  }
  if (signal.length === 0 && pictos.length === 0 && mFactor.length === 0 && hazards.size === 0) {
    return { rows: [{ category: "GHS 분류", value: NOT_APPLICABLE, noticeInfo: "" }], summary: NOT_APPLICABLE };
  }
  const rows: PartialRow[] = [];
  if (signal.length) rows.push({ category: "신호어", value: signal.join(" / "), noticeInfo: "" });
  if (pictos.length) rows.push({ category: "그림문자", value: pictos.join(", "), noticeInfo: "" });
  if (mFactor.length) rows.push({ category: "M계수", value: mFactor.join(" / "), noticeInfo: "" });
  for (const [item, values] of hazards) rows.push({ category: `${GHS_HAZARD_PREFIX}${item}`, value: values.join(" / "), noticeInfo: "" });
  return { rows, summary: `${signal.join("/") || "신호어 없음"} · 분류 ${hazards.size}개` };
}

// ---- E: 해상 위험물(IMDG) ----
// 포장등급별 여러 줄은 칸마다 서로 다른 값만 모아 잇는다. notice_info 에 찾은 UN 번호를 둔다(UN 이 바뀌면 그것도 바뀜으로 잡힌다).
function fromImdg(r: ImdgLookup, unNo: string, fromMsds = false): { rows: PartialRow[]; summary: string } {
  const noticeInfo = `UN ${unNo}${fromMsds ? ` ${MSDS_UN_MARK_PAREN}` : ""}`;
  if (!r.found) return { rows: [{ category: "", value: NOT_FOUND, noticeInfo }], summary: NOT_FOUND };
  const pick = (f: (x: ImdgLookup["rows"][number]) => string) => unique(r.rows.map(f).filter(Boolean));
  const fields: [string, string[], string][] = [
    // 등급은 imdgGradCd(예 "5.1"), 종류는 kndNm(5.1 도 "5 - 산화성 물질 및 유기과산화물(…)"처럼 묶음 이름으로 온다)
    ["IMDG 등급", pick((x) => x.classCode), ", "],
    ["종류", pick((x) => x.className.replace(/\s+/g, " ")), " / "],
    ["부위험성", pick((x) => x.subsidiary), ", "],
    ["포장등급", pick((x) => x.packingGroup), ", "],
    ["비상조치(EmS)", pick((x) => x.ems), " / "],
    ["적재방법", pick((x) => x.stowage), " / "],
    ["특별규정", pick((x) => x.specialProvisions), " / "],
    ["격리", pick((x) => x.segregation), " / "],
  ];
  const rows = fields.filter(([, v]) => v.length > 0).map(([category, v, sep]) => ({ category, value: v.join(sep), noticeInfo }));
  return { rows, summary: `${pick((x) => x.classCode).join("/")}등급 · 포장등급 ${pick((x) => x.packingGroup).join(", ") || "-"}` };
}

// ---- 공통 ----
function formatYmd(ymd: string): string {
  const v = ymd.trim();
  return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : v;
}

function unique(list: string[]): string[] {
  return [...new Set(list)];
}

const CSV_COLUMNS: (keyof ChemBaselineRow)[] = ["no", "nameKo", "cas", "source", "category", "value", "noticeInfo"];

/** 기준표를 CSV 글자로 만든다. 엑셀에서 한글이 깨지지 않게 맨 앞에 UTF-8 BOM을 붙인다. */
export function toChemCsv(rows: ChemBaselineRow[]): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(CSV_COLUMNS.map((c) => csvCell(String(row[c]))).join(","));
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

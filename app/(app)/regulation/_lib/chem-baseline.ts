// CAS 번호로 A·B·C 세 API를 조회해 화학물질 규제 기준표를 만든다.
//   A 한국환경공단_화학물질 정보: 화학물질관리법 등 물질 분류, 함량, 고시
//   B 안전보건공단_MSDS: 15번 법적 규제현황, 2번 유해성·위험성 분류
//   C 소방청_국가 위험물 정보: 위험물안전관리법 품명, UN 번호
// 품목은 items.ts만 쓰고, 조회는 각 어댑터만 쓴다.

import type { KecoChemicalsAdapter, KecoLookup } from "../_adapters/keco-chemicals";
import type { KoshaMsdsAdapter, MsdsItem, MsdsLookup } from "../_adapters/kosha-msds";
import type { HazmatLookup, NfaHazmatAdapter } from "../_adapters/nfa-hazmat";
import type { RegulationItem } from "./items";

export type ChemSource = "A" | "B" | "C";

export const NOT_APPLICABLE = "해당 없음"; // 찾았는데 그 분류에 해당하지 않음
export const NOT_FOUND = "검색 결과 없음"; // 그 CAS가 API에 아예 없음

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
  /** 한국환경공단 영문명(A 조회 응답의 sbstnNmEng, 해외 검색 영어 다른 이름 근거, 2026-12-04). 없으면 빈 목록 */
  engNames: string[];
};

export type ChemBaseline = {
  rows: ChemBaselineRow[];
  failures: ChemBaselineFailure[];
  summaries: ChemItemSummary[];
  lookupCount: number; // 품목 × API 조회 수
};

export type ChemAdapters = {
  A: KecoChemicalsAdapter;
  B: KoshaMsdsAdapter;
  C: NfaHazmatAdapter;
};

type Options = {
  adapters: ChemAdapters;
  items: readonly RegulationItem[];
  delayMs?: number; // 호출 사이 쉬는 시간
  onLookup?: (item: RegulationItem, source: ChemSource, index: number, total: number) => void;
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
  const sources: ChemSource[] = ["A", "B", "C"];
  const total = items.length * sources.length;
  let index = 0;

  for (const item of items) {
    const summary: ChemItemSummary = { no: item.no, nameKo: item.nameKo, cas: item.cas, A: "", B: "", C: "", engNames: [] };
    for (const source of sources) {
      if (index > 0 && delayMs > 0) await sleep(delayMs);
      onLookup?.(item, source, index, total);
      index++;
      const base = { no: item.no, nameKo: item.nameKo, cas: item.cas, source };
      try {
        let result: { rows: Omit<ChemBaselineRow, keyof typeof base>[]; summary: string };
        if (source === "A") {
          const keco = await adapters.A.lookupByCas(item.cas);
          summary.engNames = [...new Set(keco.substances.map((x) => x.nameEng).filter(Boolean))];
          result = fromKeco(keco);
        }
        else if (source === "B") result = fromMsds(await adapters.B.lookupByCas(item.cas));
        else result = fromHazmat(await adapters.C.lookupByCas(item.cas));
        rows.push(...result.rows.map((r) => ({ ...base, ...r })));
        summary[source] = result.summary;
      } catch (e) {
        failures.push({ ...base, error: e instanceof Error ? e.message : String(e) });
        summary[source] = "실패";
      }
    }
    summaries.push(summary);
  }

  return { rows, failures, summaries, lookupCount: total };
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

function fromMsds(r: MsdsLookup): { rows: PartialRow[]; summary: string } {
  if (!r.found) return notFound();
  const rows: PartialRow[] = [];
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
    for (const it of chem.regulations) {
      if (it.level === 1 && it.detail !== "" && msdsValue(it.detail) !== NOT_APPLICABLE) {
        regulatedLaws.push(shortLaw(it.name));
      }
    }

    const hazard = chem.hazards.find((it) => it.code === HAZARD_CLASS_CODE);
    rows.push({
      category: "유해성·위험성 분류",
      value: hazard && hazard.detail ? msdsValue(hazard.detail) : NOT_APPLICABLE,
      noticeInfo: "",
    });
  }
  const laws = unique(regulatedLaws);
  return { rows, summary: laws.length ? laws.join(", ") : `규제 ${NOT_APPLICABLE}` };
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
  return v === "" || v.replace(/\s/g, "").startsWith("해당없음") ? NOT_APPLICABLE : v;
}

function shortLaw(name: string): string {
  return name.replace(/에 의한 규제$/, "").replace(/ 규제$/, "");
}

// ---- C: 위험물안전관리법 품명, UN 번호 ----
function fromHazmat(r: HazmatLookup): { rows: PartialRow[]; summary: string } {
  if (!r.found || !r.material) return notFound();
  const m = r.material;
  // "비위험물 비위험물"처럼 오면 위험물이 아니다.
  const isHazmat = m.hazardClass !== "" && !m.hazardClass.startsWith("비위험물");
  const hazardValue = isHazmat ? m.hazardClass : NOT_APPLICABLE;
  const unValue = m.unNo || NOT_APPLICABLE;
  return {
    rows: [
      { category: "위험물안전관리법 품명", value: hazardValue, noticeInfo: "" },
      { category: "UN 번호", value: unValue, noticeInfo: "" },
    ],
    summary: isHazmat ? `${m.hazardClass}${m.unNo ? ` (UN ${m.unNo})` : ""}` : `비위험물${m.unNo ? ` (UN ${m.unNo})` : ""}`,
  };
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

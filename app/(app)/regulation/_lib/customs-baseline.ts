// 현재 수입요건 기준표 만들기: 관리 품목의 HSK 10자리를 세관장확인 API로 조회한다.
// 품목은 items.ts만, 조회는 customs-requirements 어댑터만 쓴다.
//
// 페이지 처리: 세관장확인 API 응답에는 totalCount·pageNo·numOfRows 같은 값이 없고,
// numOfRows·pageNo를 보내도 무시하고 전체를 한 번에 준다(2026-11-30 실제 응답으로 확인).
// 그래서 코드 하나당 한 번만 부른다.

import type { CustomsRequirementsAdapter, CustomsRequirementsSource } from "../_adapters/customs-requirements";
import type { RegulationItem } from "./items";

export type CustomsBaselineRow = {
  no: number;
  nameKo: string;
  cas: string;
  hsCode: string;
  hsLabel: string;
  lawCode: string; // 세관장확인 법령 코드. 요건이 없으면 빈 글자
  lawName: string; // 요건이 없으면 "없음"
  agencyCode: string; // 요건승인기관 코드. 요건이 없으면 빈 글자
  agencyName: string;
  documentName: string;
  startDate: string;
  sharedCode: RegulationItem["sharedCode"];
  use: RegulationItem["use"];
};

export type CustomsBaselineFailure = {
  hsCode: string;
  items: { no: number; nameKo: string }[];
  error: string;
};

export type CustomsCodeSummary = {
  no: number;
  nameKo: string;
  hsCode: string;
  count: number;
  lawNames: string[];
};

export type CustomsBaseline = {
  source: CustomsRequirementsSource;
  rows: CustomsBaselineRow[];
  failures: CustomsBaselineFailure[];
  codeSummaries: CustomsCodeSummary[];
  queriedCodeCount: number;
  codesWithRequirements: number;
};

export const NO_REQUIREMENT = "없음";

type Options = {
  adapter: CustomsRequirementsAdapter;
  items: readonly RegulationItem[];
  delayMs?: number; // 호출 사이 쉬는 시간
  onCode?: (hsCode: string, index: number, total: number) => void;
};

export async function buildCustomsBaseline({
  adapter,
  items,
  delayMs = 300,
  onCode,
}: Options): Promise<CustomsBaseline> {
  // 같은 코드는 한 번만 부르도록 코드별로 어떤 품목·설명이 쓰는지 모은다.
  const byCode = new Map<string, { item: RegulationItem; label: string }[]>();
  for (const item of items) {
    for (const { code, label } of item.hsk10) {
      const users = byCode.get(code) ?? [];
      users.push({ item, label });
      byCode.set(code, users);
    }
  }

  const rows: CustomsBaselineRow[] = [];
  const failures: CustomsBaselineFailure[] = [];
  const codeSummaries: CustomsCodeSummary[] = [];
  let codesWithRequirements = 0;

  const codes = [...byCode.keys()];
  for (const [i, hsCode] of codes.entries()) {
    if (i > 0 && delayMs > 0) await sleep(delayMs);
    onCode?.(hsCode, i, codes.length);
    const users = byCode.get(hsCode)!;

    let requirements;
    try {
      requirements = await adapter.getRequirements(hsCode);
    } catch (e) {
      failures.push({
        hsCode,
        items: users.map(({ item }) => ({ no: item.no, nameKo: item.nameKo })),
        error: e instanceof Error ? e.message : String(e),
      });
      continue;
    }
    if (requirements.length > 0) codesWithRequirements++;

    for (const { item, label } of users) {
      const base = {
        no: item.no,
        nameKo: item.nameKo,
        cas: item.cas,
        hsCode,
        hsLabel: label,
        sharedCode: item.sharedCode,
        use: item.use,
      };
      if (requirements.length === 0) {
        rows.push({
          ...base,
          lawCode: "",
          lawName: NO_REQUIREMENT,
          agencyCode: "",
          agencyName: "",
          documentName: "",
          startDate: "",
        });
      } else {
        for (const r of requirements) {
          rows.push({
            ...base,
            lawCode: r.lawCode,
            lawName: r.lawName,
            agencyCode: r.agencyCode,
            agencyName: r.agencyName,
            documentName: r.documentName,
            startDate: r.startDate,
          });
        }
      }
      codeSummaries.push({
        no: item.no,
        nameKo: item.nameKo,
        hsCode,
        count: requirements.length,
        lawNames: requirements.map((r) => r.lawName),
      });
    }
  }

  const byNoThenCode = (a: { no: number; hsCode: string }, b: { no: number; hsCode: string }) =>
    a.no - b.no || a.hsCode.localeCompare(b.hsCode);
  rows.sort(byNoThenCode);
  codeSummaries.sort(byNoThenCode);

  return {
    source: adapter.source,
    rows,
    failures,
    codeSummaries,
    queriedCodeCount: codes.length,
    codesWithRequirements,
  };
}

const CSV_COLUMNS: (keyof CustomsBaselineRow)[] = [
  "no", "nameKo", "cas", "hsCode", "hsLabel", "lawCode", "lawName",
  "agencyCode", "agencyName", "documentName", "startDate", "sharedCode", "use",
];

/** 기준표를 CSV 글자로 만든다. 엑셀에서 한글이 깨지지 않게 맨 앞에 UTF-8 BOM을 붙인다. */
export function toCsv(rows: CustomsBaselineRow[]): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(CSV_COLUMNS.map((c) => csvCell(String(row[c]))).join(","));
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

function csvCell(value: string): string {
  // 코드가 숫자로 바뀌어 앞뒤 0이 사라지지 않도록, 엑셀이 글자로 읽게 한다.
  if (/^\d{6,}$/.test(value)) return `="${value}"`;
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

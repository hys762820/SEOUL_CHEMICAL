// HS부호·표준품명 원본 파일 읽기(2026-12-09, 76단계). 서버·실행 파일에서만 쓴다(xlsx 는 node 내장 zlib).
// 처음 1회 넣기(seed-hs-list.mjs)와 76-2b 화면 올리기가 같이 쓴다.
// - 파일: 공공데이터포털 "관세청_HS부호"(15049722)·"관세청_표준품명"(15049721). xlsx 그대로, 또는 엑셀에서 CSV 로 저장한 것.
// - CSV 글자: UTF-8(BOM 포함)로 읽고, 깨지거나 머리줄이 안 맞으면 EUC-KR(엑셀 기본 "CSV")로 다시 읽는다. 그래도 안 맞으면 멈춘다.
// - 적용종료일·만료일로 거르지 않는다(새 파일이 1월 말에 나와도 지난 판을 그대로 써야 한다). 날짜는 원본 그대로 남긴다.

import { readFirstSheet } from "./xlsx-lite";

export type HsListKind = "hs_codes" | "std_names";
export type HsCodeEntry = { hs10: string; nameKo: string; parent: string; nameEn: string; startsOn: string | null; endsOn: string | null };
export type HsStdEntry = { hs10: string; nameKo: string; nameEn: string; startsOn: string | null; endsOn: string | null };

/** 사람에게 보여 줄 수 있는 읽기 오류(쉬운 말) */
export class HsFileError extends Error {}

/** 종류마다 꼭 있어야 하는 열 */
export const HS_REQUIRED: Record<HsListKind, readonly string[]> = {
  hs_codes: ["HS부호", "한글품목명", "적용시작일자", "적용종료일자"],
  std_names: ["HS부호", "표준품명_한글", "표준품명_영문"],
};

/** CSV 글자 → 행(따옴표 안 쉼표·줄바꿈, "" 처리) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** 머리줄로 종류 알아보기. 모르면 null */
export function detectKind(header: readonly string[]): HsListKind | null {
  const h = new Set(header.map((x) => x.trim()));
  if (HS_REQUIRED.std_names.every((c) => h.has(c))) return "std_names";
  if (HS_REQUIRED.hs_codes.every((c) => h.has(c))) return "hs_codes";
  return null;
}

/**
 * 파일 → 표(첫 줄이 머리줄). xlsx(zip, "PK")면 첫 시트, 아니면 CSV(UTF-8 → EUC-KR).
 * 머리줄로 종류를 알아보지 못하면 HsFileError.
 */
export function readHsTable(buf: Buffer): { rows: string[][]; kind: HsListKind; format: "xlsx" | "csv-utf8" | "csv-euckr" } {
  if (buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b) {
    const rows = readFirstSheet(buf).filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
    const kind = detectKind(rows[0] ?? []);
    if (!kind) throw new HsFileError(`엑셀 첫 시트의 머리줄에서 필요한 열을 찾지 못했습니다(HS부호 파일: ${HS_REQUIRED.hs_codes.join("·")}, 표준품명 파일: ${HS_REQUIRED.std_names.join("·")}).`);
    return { rows, kind, format: "xlsx" };
  }
  // UTF-8 은 엄격하게(한 글자라도 깨지면 EUC-KR 로). EUC-KR 은 엑셀 "CSV" 저장이 표에 없는 글자(예: 일부 기호)를 섞을 수 있어
  // 느슨하게 읽고, 머리줄이 맞고 못 읽은 글자가 아주 적을 때(1,000글자에 1개 미만)만 받는다.
  let utf8: string | null = null;
  try {
    utf8 = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    utf8 = null;
  }
  if (utf8 != null) {
    const rows = parseCsv(utf8.replace(/^﻿/, ""));
    const kind = detectKind(rows[0] ?? []);
    if (kind) return { rows, kind, format: "csv-utf8" };
  }
  const euc = new TextDecoder("euc-kr").decode(buf);
  const broken = (euc.match(/�/g) ?? []).length;
  const rowsEuc = parseCsv(euc);
  const kindEuc = detectKind(rowsEuc[0] ?? []);
  if (kindEuc && broken * 1000 < euc.length) return { rows: rowsEuc, kind: kindEuc, format: "csv-euckr" };
  throw new HsFileError("파일의 머리줄을 읽지 못했습니다. 엑셀에서 'CSV UTF-8(쉼표로 분리)'로 저장하거나 받은 xlsx 그대로 올려 주세요.");
}

const day = (v: string | undefined) => {
  const s = (v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
};
const colOf = (header: readonly string[], name: string, need = true) => {
  const i = header.findIndex((h) => h.trim() === name);
  if (i < 0 && need) throw new HsFileError(`"${name}" 열이 없습니다.`);
  return i;
};

/**
 * HS부호 표 → 10자리 목록(번호 순). update-hs-list.mjs 와 같은 규칙: 10자리만, 같은 번호가 여러 줄이면 적용 시작이 가장 늦은 줄,
 * 상위 이름 = 같은 앞 8자리 줄의 한글품목명. 종료일로 거르지 않는다.
 */
export function parseHsCodes(rows: readonly string[][]): HsCodeEntry[] {
  const [h, ...body] = rows;
  const cCode = colOf(h, "HS부호");
  const cKo = colOf(h, "한글품목명");
  const cEn = colOf(h, "영문품목명", false);
  const cStart = colOf(h, "적용시작일자");
  const cEnd = colOf(h, "적용종료일자");
  const name8 = new Map<string, string>();
  const all = new Map<string, HsCodeEntry>();
  for (const r of body) {
    const code = (r[cCode] ?? "").trim();
    if (/^\d{8}$/.test(code)) name8.set(code, (r[cKo] ?? "").trim());
    if (!/^\d{10}$/.test(code)) continue;
    const e: HsCodeEntry = {
      hs10: code,
      nameKo: (r[cKo] ?? "").trim(),
      parent: "",
      nameEn: cEn >= 0 ? (r[cEn] ?? "").trim() : "",
      startsOn: day(r[cStart]),
      endsOn: day(r[cEnd]),
    };
    const prev = all.get(code);
    if (!prev || (e.startsOn ?? "") > (prev.startsOn ?? "")) all.set(code, e);
  }
  return [...all.values()].map((e) => ({ ...e, parent: name8.get(e.hs10.slice(0, 8)) ?? "" })).sort((a, b) => a.hs10.localeCompare(b.hs10));
}

/** 표준품명 표 → 목록(번호·이름 순). 10자리 미만 번호는 앞에 0을 채우고, 같은 번호·같은 이름은 한 줄. 만료일로 거르지 않는다 */
export function parseStdNames(rows: readonly string[][]): { entries: HsStdEntry[]; badCodes: string[] } {
  const [h, ...body] = rows;
  const cCode = colOf(h, "HS부호");
  const cKo = colOf(h, "표준품명_한글");
  const cEn = colOf(h, "표준품명_영문");
  const cStart = colOf(h, "시작일자", false);
  const cEnd = colOf(h, "만료일자", false);
  const seen = new Set<string>();
  const entries: HsStdEntry[] = [];
  const badCodes: string[] = [];
  for (const r of body) {
    let code = (r[cCode] ?? "").replace(/\D/g, "");
    if (code.length > 0 && code.length < 10) code = code.padStart(10, "0");
    if (code.length !== 10) {
      badCodes.push((r[cCode] ?? "").trim());
      continue;
    }
    const nameKo = (r[cKo] ?? "").trim();
    const nameEn = (r[cEn] ?? "").trim();
    const key = `${code}|${nameKo}|${nameEn}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ hs10: code, nameKo, nameEn, startsOn: cStart >= 0 ? day(r[cStart]) : null, endsOn: cEnd >= 0 ? day(r[cEnd]) : null });
  }
  entries.sort((a, b) => a.hs10.localeCompare(b.hs10) || a.nameKo.localeCompare(b.nameKo, "ko"));
  return { entries, badCodes };
}

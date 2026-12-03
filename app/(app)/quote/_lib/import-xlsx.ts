// 회사 접수내역 엑셀(.xlsx) 을 칸 글자의 표로 바꾼다. 서버에서만 쓴다(exceljs 는 브라우저로 보내지 않는다).
// 바꾼 표는 CSV 와 같은 parseReceiptTable 로 읽는다.

import ExcelJS from "exceljs";

/** 전화번호 열. 엑셀이 숫자로 바꿔 앞의 0이 빠진 번호를 되살린다. */
const PHONE_COLUMNS = ["핸드폰", "사무실번호", "팩스"];

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  // 날짜 칸은 YYYY-MM-DD 로 읽는다(엑셀 날짜는 세계 표준시 자정으로 들어온다).
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
    if ("text" in value) return String(value.text);
    return "";
  }
  return String(value);
}

/** '견적번호' 머리글이 있는 첫 시트를 표로 바꾼다. 없으면 첫 시트를 쓴다. */
export async function readReceiptXlsx(data: ArrayBuffer): Promise<string[][]> {
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(data);
  } catch {
    throw new Error("엑셀 파일을 읽지 못했습니다. .xlsx 파일인지 확인하세요(.xls 는 엑셀에서 .xlsx 로 다시 저장).");
  }

  const squash = (text: string) => text.replace(/\s/g, "");
  let chosen: string[][] | null = null;
  for (const sheet of book.worksheets) {
    const table: string[][] = [];
    sheet.eachRow({ includeEmpty: true }, (row, number) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, column) => {
        cells[column - 1] = cellText(cell.value);
      });
      table[number - 1] = Array.from(cells, (cell) => cell ?? "");
    });
    const rows = Array.from(table, (row) => row ?? []);
    const head = rows.slice(0, 30).findIndex((row) => row.some((cell) => squash(cell) === "견적번호"));
    if (head < 0) {
      chosen ??= rows;
      continue;
    }

    // 숫자로 저장된 전화번호는 앞의 0을 붙인다(1588 같은 대표번호는 그대로).
    const names = rows[head].map(squash);
    for (const column of PHONE_COLUMNS.map((name) => names.indexOf(name)).filter((index) => index >= 0)) {
      for (const row of rows.slice(head + 1)) {
        const value = row[column]?.trim() ?? "";
        if (/^[1-9]\d{7,9}$/.test(value) && !/^1[5-8]\d{6}$/.test(value)) row[column] = `0${value}`;
      }
    }
    return rows;
  }
  return chosen ?? [];
}

// HWPX(한글 문서, zip 안 XML) 표 읽기(패키지 없이, 2026-12-04 31단계). 잠정 덤핑방지관세 고시 첨부의 관세율 표에 쓴다.
// zip 풀기는 xlsx-lite.ts unzip. Contents/section*.xml 의 <hp:tbl> → <hp:tr> → <hp:tc> → <hp:t> 글자를 칸마다 이어 붙인다(원문 그대로).
// 옛 HWP(이진 형식)는 읽지 않는다.

import { unzip } from "./xlsx-lite";

const dec = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** 문서의 표들(표 → 줄 → 칸 글자). 합친 칸(rowspan)은 그 줄에 칸이 적게 온다 */
export function readHwpxTables(buf: Buffer): string[][][] {
  const files = unzip(buf);
  const xml = [...files.keys()]
    .filter((k) => /Contents\/section\d+\.xml$/.test(k))
    .sort()
    .map((k) => files.get(k)!.toString("utf8"))
    .join("");
  return [...xml.matchAll(/<hp:tbl\b[\s\S]*?<\/hp:tbl>/g)].map((t) =>
    [...t[0].matchAll(/<hp:tr\b[\s\S]*?<\/hp:tr>/g)].map((tr) =>
      [...tr[0].matchAll(/<hp:tc\b[\s\S]*?<\/hp:tc>/g)].map((tc) =>
        dec([...tc[0].matchAll(/<hp:t>([\s\S]*?)<\/hp:t>/g)].map((m) => m[1].replace(/<[^>]+>/g, "")).join("")).replace(/\s+/g, " ").trim(),
      ),
    ),
  );
}

/** 관세율 표 한 줄(원문 값 그대로). country 는 합친 칸이면 위 줄 값을 이어 쓴다 */
export type RateRow = { country: string; supplier: string; rate: string };

/**
 * 머리줄에 "덤핑방지관세율"이 있는 표에서 공급국·공급자·관세율 줄을 읽는다. 없으면 null.
 * 머리줄 다음 줄부터: 칸 3개 = 공급국·공급자·관세율, 칸 2개 = (위 공급국) 공급자·관세율. 관세율은 숫자(소수)인 줄만.
 */
export function rateRowsFromTables(tables: string[][][]): RateRow[] | null {
  for (const t of tables) {
    const head = t[0] ?? [];
    if (!head.some((c) => /덤핑방지관세율/.test(c.replace(/\s+/g, "")))) continue;
    const rows: RateRow[] = [];
    let country = "";
    for (const r of t.slice(1)) {
      const cells = r;
      if (cells.length >= 3) country = cells[0];
      const supplier = cells.length >= 3 ? cells[1] : cells[0];
      const rate = cells[cells.length - 1];
      if (/^\d{1,3}(?:\.\d{1,2})?$/.test(rate ?? "")) rows.push({ country, supplier: supplier ?? "", rate });
    }
    if (rows.length) return rows;
  }
  return null;
}

/** 문서 본문 글자: 문단마다 한 줄(빈 줄 뺌) */
export function readHwpxLines(buf: Buffer): string[] {
  const files = unzip(buf);
  return [...files.keys()]
    .filter((k) => /Contents\/section\d+\.xml$/.test(k))
    .sort()
    .flatMap((k) => files.get(k)!.toString("utf8").split("</hp:p>"))
    .map((p) => dec([...p.matchAll(/<hp:t>([\s\S]*?)<\/hp:t>/g)].map((m) => m[1].replace(/<[^>]+>/g, "")).join("")).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

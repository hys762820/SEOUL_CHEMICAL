// 패키지 없이 xlsx 첫 시트의 셀 값만 읽는다(node 내장 zlib). 서식·수식 계산·병합은 다루지 않는다.
// xlsx = zip: 중앙 디렉터리에서 파일을 찾고, deflate로 묶인 것은 inflateRaw로 푼다.
// 글자 셀은 xl/sharedStrings.xml 의 번호(t="s")이거나 셀 안 글자(t="inlineStr")다.
// 세관장확인 고시 별표(HSK 10자리별 수입요건) 첨부 xlsx를 읽으려고 만들었다(6-1단계 조사 코드를 옮김).

import { inflateRawSync } from "node:zlib";

/** zip 안 파일 이름 → 내용 */
export function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("zip(xlsx) 파일이 아닙니다.");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip 중앙 디렉터리를 읽지 못했습니다.");
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const elen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString("utf8");
    const lnlen = buf.readUInt16LE(local + 26);
    const lelen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lnlen + lelen;
    const data = buf.subarray(start, start + csize);
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    p += 46 + nlen + elen + clen;
  }
  return files;
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

/** "AB" → 27 (0부터) */
function columnIndex(letters: string): number {
  return letters.split("").reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

/** 첫 시트의 줄들. 각 줄은 열 순서의 셀 글자(빈 칸은 ""). */
export function readFirstSheet(buf: Buffer): string[][] {
  const z = unzip(buf);
  const ss = z.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  const strings = [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodeXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
  );
  // 첫 시트: workbook.xml 의 첫 sheet → rels 로 경로를 찾고, 못 찾으면 sheet1.xml
  let sheetPath = "xl/worksheets/sheet1.xml";
  const wb = z.get("xl/workbook.xml")?.toString("utf8");
  const rels = z.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  const rid = wb?.match(/<sheet [^>]*r:id="([^"]+)"/)?.[1];
  const target = rid && rels?.match(new RegExp(`<Relationship [^>]*Id="${rid}"[^>]*Target="([^"]+)"`))?.[1];
  if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  const xml = z.get(sheetPath)?.toString("utf8");
  if (!xml) throw new Error(`시트를 찾지 못했습니다: ${sheetPath}`);

  const rows: string[][] = [];
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = c[1].match(/r="([A-Z]+)\d+"/)?.[1];
      if (!ref) continue;
      const type = c[1].match(/t="(\w+)"/)?.[1];
      const v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const inline = c[2]?.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1];
      const value = type === "s" ? (strings[Number(v)] ?? "") : decodeXml(v ?? inline ?? "");
      cells[columnIndex(ref)] = value;
    }
    rows.push(Array.from(cells, (x) => x ?? ""));
  }
  return rows;
}

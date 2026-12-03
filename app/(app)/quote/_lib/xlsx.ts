// 시트 하나짜리 .xlsx 파일을 만든다. 엑셀과 구글 스프레드시트에서 열 수 있다.
// xlsx 는 XML 파일 몇 개를 묶은 ZIP 이다. 패키지를 더하지 않으려고 압축 없이 묶는다.
// 브라우저와 서버 양쪽에서 쓴다.

/** 칸 모양. 순서는 styles.xml 의 cellXfs 순서와 같다. */
const STYLES = [
  "plain", "title", "bold", "header", "text", "number", "total", "notice", "tempPrice", "date",
  "label", "boxCenter", "boxBold", "underline", "noticeCenter", "boldCenter", "faintCenter", "plainWrap", "boxTop",
] as const;
export type CellStyle = (typeof STYLES)[number];
/** style 이 "date" 인 칸은 "2026-09-01" 같은 글을 받아 엑셀 날짜로 넣는다. */
export type Cell = string | number | null | undefined | { value: string | number | null; style: CellStyle };

/** "2026-09-01" → 엑셀 날짜 번호(1899-12-30 부터 센 날수). 읽지 못하면 null */
function excelDate(value: string): number | null {
  const time = Date.parse(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(time) ? time / 86_400_000 + 25_569 : null;
}

export type Sheet = {
  name: string;
  rows: Cell[][];
  /** 열 너비(글자 수) */
  widths?: number[];
  /** 합칠 범위. 예: "A1:F1" */
  merges?: string[];
  /** 줄 높이(pt). 키는 0부터 센 줄 번호 */
  heights?: Record<number, number>;
  /** 칸 위에 얹는 그림(PNG) */
  images?: SheetImage[];
  /** 글꼴 이름. 없으면 맑은 고딕 */
  fontName?: string;
};

/** 칸 위에 얹는 PNG 그림. col·row 는 0부터 세고, 크기와 칸 안 위치는 화면 픽셀이다. */
export type SheetImage = { png: Uint8Array; width: number; height: number; col?: number; row?: number; offsetX?: number; offsetY?: number };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function escapeXml(value: string): string {
  return value
    .replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

function sheetXml({ rows, widths, merges, heights, images }: Sheet): string {
  const cell = (value: Cell, column: number, row: number) => {
    const styled = typeof value === "object" && value !== null;
    const raw = styled ? value.value : value;
    const content = styled && value.style === "date" && typeof raw === "string" ? (excelDate(raw) ?? raw) : raw;
    const style = styled ? STYLES.indexOf(value.style) : 0;
    const open = `<c r="${columnName(column)}${row}" s="${style}"`;
    if (typeof content === "number" && Number.isFinite(content)) return `${open}><v>${content}</v></c>`;
    if (content === null || content === undefined || content === "") return style ? `${open}/>` : "";
    // 글자는 수식으로 해석되지 않는 inlineStr 로 넣는다.
    return `${open} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(content))}</t></is></c>`;
  };
  const data = rows
    .map((cells, r) => {
      const height = heights?.[r] ? ` ht="${heights[r]}" customHeight="1"` : "";
      return `<row r="${r + 1}"${height}>${cells.map((value, c) => cell(value, c, r + 1)).join("")}</row>`;
    })
    .join("");
  const cols = widths?.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const merged = merges?.length
    ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
    : "";
  return (
    `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${cols}<sheetData>${data}</sheetData>${merged}` +
    '<pageMargins left="0.4" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
    '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>' +
    (images?.length ? '<drawing r:id="rId1"/>' : "") +
    "</worksheet>"
  );
}

/** 그림 위치. 1픽셀은 9525 EMU 다. */
function drawingXml(images: SheetImage[]): string {
  const emu = (px: number) => Math.round(px * 9525);
  const pics = images.map((image, index) => {
    const size = `cx="${emu(image.width)}" cy="${emu(image.height)}"`;
    return (
      `<xdr:oneCellAnchor><xdr:from><xdr:col>${image.col ?? 0}</xdr:col><xdr:colOff>${emu(image.offsetX ?? 0)}</xdr:colOff>` +
      `<xdr:row>${image.row ?? 0}</xdr:row><xdr:rowOff>${emu(image.offsetY ?? 0)}</xdr:rowOff></xdr:from><xdr:ext ${size}/>` +
      `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${index + 2}" name="Picture ${index + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
      `<xdr:blipFill><a:blip r:embed="rId${index + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
      `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`
    );
  });
  return (
    `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ` +
    `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${pics.join("")}</xdr:wsDr>`
  );
}

const STYLE_XML =
  `${XML}<styleSheet xmlns="${MAIN}">` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0&quot; (임의단가)&quot;"/><numFmt numFmtId="165" formatCode="yyyy. m. d."/></numFmts>' +
  '<fonts count="7"><font><sz val="10"/><name val="맑은 고딕"/></font>' +
  '<font><b/><sz val="18"/><name val="맑은 고딕"/></font>' +
  '<font><b/><sz val="10"/><name val="맑은 고딕"/></font>' +
  '<font><b/><sz val="10"/><color rgb="FFB00020"/><name val="맑은 고딕"/></font>' +
  '<font><sz val="9"/><color rgb="FF8A94A6"/><name val="맑은 고딕"/></font>' +
  '<font><b/><sz val="12"/><name val="맑은 고딕"/></font>' +
  '<font><b/><u/><sz val="12"/><name val="맑은 고딕"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF0F8"/></patternFill></fill></fills>' +
  '<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>' +
  '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="19">' +
  '<xf fontId="0" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf fontId="1" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf fontId="2" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
  '<xf fontId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf fontId="0" borderId="1" numFmtId="3" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf fontId="2" fillId="2" borderId="1" numFmtId="3" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf fontId="3" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf fontId="0" borderId="1" numFmtId="164" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf fontId="0" borderId="1" numFmtId="165" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
  // label, boxCenter, boxBold, underline, noticeCenter, boldCenter, faintCenter, plainWrap, boxTop
  '<xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
  '<xf fontId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
  '<xf fontId="5" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf fontId="6" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf fontId="2" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
  '<xf fontId="5" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf fontId="4" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
  '<xf fontId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '<xf fontId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** [이름, 내용] 목록을 압축하지 않은 ZIP 으로 묶는다. */
function zip(files: [string, string | Uint8Array][]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const body: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;

  const record = (size: number, fields: [number, number, 2 | 4][]) => {
    const view = new DataView(new ArrayBuffer(size));
    for (const [at, value, bytes] of fields) {
      if (bytes === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
    }
    return new Uint8Array(view.buffer);
  };

  for (const [name, content] of files) {
    const path = encoder.encode(name);
    const data = typeof content === "string" ? encoder.encode(content) : content;
    const crc = crc32(data);
    // 0x0800: 파일 이름이 UTF-8. 날짜는 1980-01-01 로 둔다.
    const local = record(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, 0x21, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, path.length, 2]]);
    const entry = record(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [14, 0x21, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, path.length, 2], [42, offset, 4]]);
    body.push(local, path, data);
    directory.push(entry, path);
    offset += local.length + path.length + data.length;
  }

  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = record(22, [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, directorySize, 4], [16, offset, 4]]);

  const parts = [...body, ...directory, end];
  const result = new Uint8Array(offset + directorySize + end.length);
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
}

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function buildXlsx(sheet: Sheet): Uint8Array<ArrayBuffer> {
  const name = escapeXml(sheet.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet1");
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const images = sheet.images ?? [];
  const pictures: [string, string | Uint8Array][] = images.length
    ? [
        [
          "xl/worksheets/_rels/sheet1.xml.rels",
          `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
            `<Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`,
        ],
        ["xl/drawings/drawing1.xml", drawingXml(images)],
        [
          "xl/drawings/_rels/drawing1.xml.rels",
          `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
            images.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/image" Target="../media/image${i + 1}.png"/>`).join("") +
            "</Relationships>",
        ],
        ...images.map((image, i): [string, Uint8Array] => [`xl/media/image${i + 1}.png`, image.png]),
      ]
    : [];
  return zip([
    [
      "[Content_Types].xml",
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/>' +
        (images.length ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : "") +
        `<Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    ],
    [
      "_rels/.rels",
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", sheet.fontName ? STYLE_XML.replaceAll("맑은 고딕", escapeXml(sheet.fontName)) : STYLE_XML],
    ["xl/worksheets/sheet1.xml", sheetXml(sheet)],
    ...pictures,
  ]);
}

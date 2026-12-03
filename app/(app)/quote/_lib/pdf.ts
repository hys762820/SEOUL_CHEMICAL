// JPEG 그림 한 장을 A4 한 쪽에 맞춰 넣은 PDF 를 만든다. 패키지를 더하지 않으려고 직접 쓴다.
// 견적서 화면을 그림으로 떠서 넣으므로 글자를 고를 수는 없지만, 화면과 똑같이 나온다.

const A4 = { width: 595.28, height: 841.89 };
/** 바깥 여백 12mm. 그림 가장자리에 흰 여백이 조금 있어 인쇄(15mm)와 비슷해진다. */
const MARGIN = 34.02;
/** 그림을 넣는 자리의 세로/가로 비율. 이 비율로 그리면 종이 아래까지 꽉 찬다. */
export const A4_RATIO = (A4.height - MARGIN * 2) / (A4.width - MARGIN * 2);

export function jpegToPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  const scale = Math.min((A4.width - MARGIN * 2) / width, (A4.height - MARGIN * 2) / height);
  const w = width * scale;
  const h = height * scale;
  const x = (A4.width - w) / 2;
  // 인쇄와 같이 가로는 가운데, 세로는 위 여백부터 둔다(PDF 좌표는 아래가 0).
  const y = A4.height - MARGIN - h;
  const draw = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;

  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (body: (string | Uint8Array)[]) => {
    offsets.push(length);
    push(`${offsets.length} 0 obj\n`);
    body.forEach(push);
    push("\nendobj\n");
  };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  object(["<< /Type /Catalog /Pages 2 0 R >>"]);
  object(["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"]);
  object([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`]);
  object([
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    "\nendstream",
  ]);
  object([`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`]);

  const xref = length;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) push(`${String(offset).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const result = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
}

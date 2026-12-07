/**
 * 공고 첨부파일 받기. AI 요약과 PDF 미리보기가 함께 쓴다.
 * 나라장터 주소만 받고, 다른 주소로 넘겨질 때마다 다시 확인한다.
 */

/** 파일 하나의 크기 한도 */
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECTS = 3;

/** 첨부 주소는 나라장터 것만 받는다. */
function isG2bUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && (url.hostname === "g2b.go.kr" || url.hostname.endsWith(".g2b.go.kr"));
  } catch {
    return false;
  }
}

export async function downloadAttachment(url: string): Promise<Uint8Array> {
  // 다른 주소로 넘겨질 때마다 나라장터 주소인지 다시 확인한다.
  let current = url;
  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isG2bUrl(current)) throw new Error("첨부 주소가 나라장터 주소가 아닙니다.");
    const next = await fetch(current, { signal: AbortSignal.timeout(30_000), cache: "no-store", redirect: "manual" });
    const location = next.status >= 300 && next.status < 400 ? next.headers.get("location") : null;
    if (!location) {
      res = next;
      break;
    }
    current = new URL(location, current).toString();
  }
  if (!res) throw new Error("첨부 주소가 여러 번 다른 주소로 넘어가 받지 않았습니다.");
  if (!res.ok) throw new Error(`첨부파일을 받지 못했습니다(HTTP ${res.status}).`);
  const buffer = new Uint8Array(await res.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new Error("첨부파일이 너무 큽니다(15MB 초과).");
  return buffer;
}

/** PDF 파일인지. 이름이 아니라 내용의 첫머리로 본다. */
export function isPdfBytes(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

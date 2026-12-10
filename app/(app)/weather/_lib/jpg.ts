// 안내문 미리보기를 JPG로 저장 (2026-12-10, 4단계 '아래 저장 바 + 골라 받기' 05안)
// 새 라이브러리 없이 브라우저만으로 만든다:
//   1) 화면 조각을 복사해 SVG(foreignObject) 안에 넣고, 화면 스타일·글꼴(Pretendard)·그림(로고)을 함께 담는다
//   2) 그 SVG를 그림으로 읽어 캔버스에 그리고 JPG로 바꾼다
//   3) 여러 장이면 ZIP 파일 하나로 묶는다(압축 없이 담기만 함 — JPG는 이미 압축된 파일이라 크기 차이가 거의 없다)
// 보내지는 않는다. 내려받기만 한다.

/** 파일 → data: 주소 */
async function dataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return await new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
}

let cssCache: string | null = null;
/** 화면 스타일 전체 (같은 사이트의 스타일만 읽힌다. 글꼴 CDN 스타일은 아래 fontCss 가 따로 만든다) */
function pageCss(): string {
  if (cssCache !== null) return cssCache;
  let css = "";
  for (const sh of [...document.styleSheets]) {
    try {
      for (const r of [...sh.cssRules]) css += r.cssText + "\n";
    } catch {
      /* 다른 곳의 스타일 */
    }
  }
  return (cssCache = css);
}

/* Pretendard 글꼴: 글자 조각(dynamic subset) 파일 중 그 안내문에 쓰인 글자·굵기만 넣는다.
   글꼴 전체(굵기마다 약 1MB)를 매번 넣으면 61장에 2분 넘게 걸려서 (2026-12-10 확인) */
type Face = { w: number; url: string; range: string; spans: [number, number][] };
let facesCache: Promise<Face[]> | null = null;
function pretendardFaces(): Promise<Face[]> {
  facesCache ??= (async () => {
    const link = [...document.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")].find((l) => /pretendard/i.test(l.href));
    if (!link) return [];
    try {
      const base = new URL("pretendard-dynamic-subset.min.css", link.href).href;
      const text = await (await fetch(base)).text();
      const out: Face[] = [];
      for (const face of text.match(/@font-face\s*\{[^}]*\}/g) ?? []) {
        const w = Number(/font-weight:\s*(\d+)/.exec(face)?.[1]);
        const u = /url\(([^)]+)\)\s*format\(['"]?woff2/.exec(face)?.[1];
        const range = /unicode-range:\s*([^;}]+)/.exec(face)?.[1]?.trim();
        if (!w || !u || !range) continue;
        const spans = range.split(",").map((x) => {
          const [a, b] = x.trim().replace(/^U\+/i, "").split("-");
          return [parseInt(a, 16), parseInt(b ?? a, 16)] as [number, number];
        });
        out.push({ w, url: new URL(u.replace(/['"]/g, ""), base).href, range, spans });
      }
      return out;
    } catch {
      return []; // 인터넷이 없으면 맑은 고딕으로 그려진다
    }
  })();
  return facesCache;
}
const fontData = new Map<string, Promise<string>>();
/** 이 화면 조각에서 Pretendard로 그려지는 글자만 골라 @font-face 를 만든다 */
async function fontCss(el: HTMLElement): Promise<string> {
  const faces = await pretendardFaces();
  if (!faces.length) return "";
  const used = new Map<number, Set<number>>(); // 굵기 → 글자 번호
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const p = n.parentElement;
    if (!p || !n.textContent?.trim()) continue;
    const cs = getComputedStyle(p);
    if (!/^\s*"?pretendard/i.test(cs.fontFamily)) continue;
    const w = Math.min(900, Math.max(100, Math.round(Number(cs.fontWeight) / 100) * 100));
    const set = used.get(w) ?? new Set<number>();
    for (const ch of n.textContent) set.add(ch.codePointAt(0)!);
    used.set(w, set);
  }
  let css = "";
  for (const f of faces) {
    const chars = used.get(f.w);
    if (!chars || ![...chars].some((c) => f.spans.some(([a, b]) => c >= a && c <= b))) continue;
    if (!fontData.has(f.url)) fontData.set(f.url, dataUrl(f.url));
    css += `@font-face{font-family:Pretendard;font-weight:${f.w};src:url(${await fontData.get(f.url)!}) format("woff2");unicode-range:${f.range}}\n`;
  }
  return css;
}

const imgCache = new Map<string, Promise<string>>();

/** 화면 조각 하나 → JPG (scale 배로 크게 그려 글자가 또렷하게) */
export async function elementToJpg(el: HTMLElement, scale = 3): Promise<Blob> {
  const css = pageCss() + (await fontCss(el));
  const box = el.getBoundingClientRect();
  const w = Math.ceil(box.width), h = Math.ceil(box.height);
  const clone = el.cloneNode(true) as HTMLElement;
  // 그림(로고)은 주소 대신 내용을 넣는다 (SVG 그림 안에서는 바깥 파일을 읽지 못함)
  for (const img of [...clone.querySelectorAll("img")]) {
    const src = img.getAttribute("src");
    if (!src || src.startsWith("data:")) continue;
    const abs = new URL(src, location.href).href;
    if (!imgCache.has(abs)) imgCache.set(abs, dataUrl(abs));
    img.setAttribute("src", await imgCache.get(abs)!);
  }
  clone.style.margin = "0";
  clone.style.boxShadow = "none";
  const wrap = document.createElement("div");
  wrap.className = "wx";
  wrap.setAttribute("style", `width:${w}px;height:${h}px;background:#fff;overflow:hidden`);
  const st = document.createElement("style");
  st.textContent = css;
  wrap.append(st, clone);
  const xhtml = new XMLSerializer().serializeToString(wrap);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xhtml}</foreignObject></svg>`;
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = w * scale;
  cv.height = h * scale;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("JPG를 만들지 못했습니다"))), "image/jpeg", 0.92));
}

/* ---------- ZIP (압축 없이 담기) ---------- */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** 파일 여러 개 → ZIP 하나 (한글 파일 이름 그대로) */
export async function makeZip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const enc = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name) as Uint8Array<ArrayBuffer>;
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true); // 파일 이름이 UTF-8
    head.setUint16(8, 0, true);
    head.setUint16(10, time, true);
    head.setUint16(12, date, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    parts.push(head.buffer, name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, time, true);
    cd.setUint16(14, date, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    const row = new Uint8Array(46 + name.length);
    row.set(new Uint8Array(cd.buffer), 0);
    row.set(name, 46);
    central.push(row);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, r) => a + r.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
}

/** 파일 이름에 못 쓰는 글자 빼기 */
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, " ").trim();

/** 같은 이름이 겹치면 뒤에 (2), (3) */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = seen.get(n) ?? 0;
    seen.set(n, k + 1);
    return k ? n.replace(/(\.[a-z]+)$/i, ` (${k + 1})$1`) : n;
  });
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

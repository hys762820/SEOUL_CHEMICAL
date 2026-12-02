"use client";

// 화면의 요소를 그림(canvas)으로 뜬다. PDF 파일을 바로 만들 때 쓴다.
// 요소를 복사해 계산된 스타일을 칸마다 적고, SVG(foreignObject) 그림으로 바꿔 canvas 에 그린다.
// 그림 안에서는 바깥 파일을 읽지 못하므로 <img> 와 글꼴은 data URL 로 바꿔 넣는다.

async function dataUrlOf(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const blob = await (await fetch(src)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * 그림 안에서는 웹 글꼴(Pretendard)이 읽히지 않아 넓은 다른 글꼴로 바뀌고 글자가 줄바꿈된다.
 * 화면이 쓰는 Pretendard CSS 에서 견적서가 쓰는 굵기만 골라 글꼴 파일을 data URL 로 넣는다. 한 번 받으면 다시 쓴다.
 */
let fontCss: Promise<string> | null = null;
function embeddedFonts(): Promise<string> {
  fontCss ??= (async () => {
    const link = [...document.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")].find((l) => /pretendard/i.test(l.href));
    if (!link) return "";
    const css = await (await fetch(link.href)).text();
    const faces = (css.match(/@font-face\s*{[^}]*}/g) ?? []).filter((face) => /font-weight:\s*(400|600|700|800)/.test(face));
    const embedded = await Promise.all(
      faces.map(async (face) => {
        const found = /url\(([^)]+?\.woff2)\)/.exec(face);
        if (!found) return "";
        const data = await dataUrlOf(new URL(found[1].replace(/["']/g, ""), link.href).href);
        return face.replace(/src:[^;}]*/, `src:url(${data}) format("woff2")`);
      }),
    );
    return embedded.join("");
  })().catch(() => {
    fontCss = null;
    return "";
  });
  return fontCss;
}

function copyStyles(source: Element, target: Element) {
  const computed = getComputedStyle(source);
  let css = "";
  for (let i = 0; i < computed.length; i++) {
    const name = computed[i];
    css += `${name}:${computed.getPropertyValue(name)};`;
  }
  // 그림에는 스크롤 막대를 그리지 않는다.
  target.setAttribute("style", `${css}overflow-x:visible;overflow-y:visible;`);
  for (let i = 0; i < source.children.length; i++) copyStyles(source.children[i], target.children[i]);
}

/** 요소를 scale 배 크기의 canvas 로 그린다. 바탕은 흰색이다. */
export async function snapshot(node: HTMLElement, scale = 2.5): Promise<HTMLCanvasElement> {
  // 그림이 다 읽힌 뒤에 크기를 잰다.
  await Promise.all([...node.querySelectorAll("img")].map((img) => (img.complete ? null : img.decode().catch(() => null))));
  const width = Math.ceil(node.offsetWidth);
  const height = Math.ceil(node.offsetHeight);

  const copy = node.cloneNode(true) as HTMLElement;
  copyStyles(node, copy);
  copy.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  for (const img of copy.querySelectorAll("img")) {
    const src = img.getAttribute("src");
    if (src) img.setAttribute("src", await dataUrlOf(src));
  }

  // 글꼴 정의는 복사한 문서 안에 둔다(그림의 HTML 부분에 적용되게).
  const fonts = await embeddedFonts();
  if (fonts) {
    const style = document.createElement("style");
    style.textContent = fonts;
    copy.prepend(style);
  }
  const html = new XMLSerializer().serializeToString(copy);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject x="0" y="0" width="100%" height="100%">${html}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("그림을 그리지 못했습니다.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.drawImage(image, 0, 0);
  return canvas;
}

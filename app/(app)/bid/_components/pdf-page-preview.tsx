"use client";

import { useEffect, useRef, useState } from "react";

/**
 * PDF의 몇 쪽을 작은 그림으로 보여 주고, 누르면 화면 가운데에 크게 띄운다(뒤는 어둡게).
 * 그림은 브라우저에서 PDF를 받아 그린다(unpdf). 서버에는 그림 그리는 도구가 없어도 된다.
 * 큰 그림에서 ←·→ 로 쪽을 넘기고, Esc나 바깥을 누르면 닫는다.
 */

/** 그림의 너비(px). 크게 띄울 때도 이 그림을 쓴다. */
const RENDER_WIDTH = 1400;

type Page = { page: number; src: string };

export function PdfPagePreview({ src, pages, fileName }: { src: string; pages: number[]; fileName: string }) {
  const [images, setImages] = useState<Page[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  // 크게 띄운 그림을 다시 누르면 너비에 맞춰 더 키우고 위아래로 스크롤한다.
  const [zoom, setZoom] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pageKey = pages.join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error(String(res.status));
        const { getDocumentProxy, renderPageAsImage } = await import("unpdf");
        const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
        const drawn: Page[] = [];
        for (const page of pageKey.split(",").map(Number)) {
          if (page < 1 || page > pdf.numPages) continue;
          drawn.push({ page, src: await renderPageAsImage(pdf, page, { width: RENDER_WIDTH, format: "jpeg", quality: 0.85, toDataURL: true }) });
        }
        if (!cancelled) setImages(drawn);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, pageKey]);

  useEffect(() => {
    if (open === null) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  if (failed) return <p className="text-[12.5px] text-faint">쪽 그림을 그리지 못했습니다. 아래 &lsquo;PDF 보기&rsquo;로 확인해 주세요.</p>;
  if (!images) return <p className="text-[12.5px] text-faint">공고서 쪽 그림을 그리는 중…</p>;

  const shown = open === null ? null : images[open];
  const show = (index: number) => {
    setZoom(false);
    setOpen(index);
  };
  const move = (step: number) => {
    setZoom(false);
    setOpen((index) => (index === null ? null : Math.min(images.length - 1, Math.max(0, index + step))));
  };

  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {images.map((image, index) => (
          <li key={image.page}>
            <button
              type="button"
              onClick={() => show(index)}
              aria-label={`${fileName} ${image.page}쪽 크게 보기`}
              className="group block w-[104px] overflow-hidden rounded-md border border-line bg-white text-left hover:border-brand-navy focus-visible:outline-2 focus-visible:outline-brand-navy"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 그림(data URL)이라 next/image 를 쓸 수 없다 */}
              <img src={image.src} alt="" className="block w-full" />
              <span className="block border-t border-line-soft px-1.5 py-0.5 text-center text-[11.5px] font-bold text-muted group-hover:text-brand-navy">{image.page}쪽</span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label={shown ? `${fileName} ${shown.page}쪽` : undefined}
        onClose={() => setOpen(null)}
        onClick={(event) => {
          // 그림 밖(어두운 곳)을 누르면 닫는다.
          if (event.target === event.currentTarget) setOpen(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") move(1);
          if (event.key === "ArrowLeft") move(-1);
        }}
        className="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/70"
      >
        {shown && (
          <div className="flex flex-col items-center gap-2">
            <div className="flex w-full items-center justify-between gap-3 text-[13px] text-white">
              <span className="font-bold">
                {fileName} · {shown.page}쪽{images.length > 1 ? ` (${open! + 1}/${images.length})` : ""}
                <span className="ml-2 font-normal text-white/70">그림을 누르면 {zoom ? "화면에 맞춥니다" : "더 크게 봅니다"}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {images.length > 1 && (
                  <>
                    <button type="button" onClick={() => move(-1)} disabled={open === 0} className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25 disabled:opacity-40">
                      ← 앞 쪽
                    </button>
                    <button type="button" onClick={() => move(1)} disabled={open === images.length - 1} className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25 disabled:opacity-40">
                      다음 쪽 →
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setOpen(null)} className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25">
                  닫기 ✕
                </button>
              </span>
            </div>
            <div className="max-h-[calc(100vh-80px)] max-w-[94vw] overflow-auto rounded">
              {/* eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 그림(data URL)이라 next/image 를 쓸 수 없다 */}
              <img
                src={shown.src}
                alt={`${fileName} ${shown.page}쪽`}
                title={zoom ? "누르면 화면에 맞춥니다" : "누르면 크게 봅니다"}
                onClick={() => setZoom((value) => !value)}
                className={`block bg-white shadow-2xl ${zoom ? "w-[min(94vw,1200px)] max-w-none cursor-zoom-out" : "max-h-[calc(100vh-80px)] w-auto max-w-[94vw] cursor-zoom-in"}`}
              />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * PDF의 몇 쪽을 작은 그림으로 보여 주고, 누르면 화면 가운데에 크게 띄운다(뒤는 어둡게).
 * 제목 줄의 'PDF 원문 전체 미리보기'는 같은 창에 PDF의 모든 쪽을 띄운다(브라우저 새 창으로 넘어가지 않는다).
 * 그림은 브라우저에서 PDF를 받아 그린다(unpdf). 서버에는 그림 그리는 도구가 없어도 된다.
 * 큰 그림에서 ←·→ 로 쪽을 넘기고, Esc나 바깥을 누르면 닫는다.
 * 전체를 열면 지금 보는 쪽을 먼저 그리고, 나머지 쪽도 차례로 모두 그려 둔다.
 */

/** 그림의 너비(px). 크게 띄울 때도 이 그림을 쓴다. */
const RENDER_WIDTH = 1400;

type Doc = Awaited<ReturnType<typeof import("unpdf")["getDocumentProxy"]>>;
/** 크게 띄운 창: 넘겨 볼 쪽 번호들과 그중 지금 보는 자리 */
type Viewer = { pages: number[]; index: number; full: boolean };

export function PdfPagePreview({
  src,
  pages,
  startPage,
  fileName,
  header,
}: {
  src: string;
  /** 작은 그림으로 보여 줄 쪽. 비어 있으면 작은 그림 없이 전체 미리보기 단추만 둔다. */
  pages: number[];
  /** 전체 미리보기를 열 때 처음 보여 줄 쪽 */
  startPage: number;
  fileName: string;
  /** 제목. 그 오른쪽에 전체 미리보기 단추를 붙인다. */
  header: ReactNode;
}) {
  // 그린 그림(쪽 번호 → data URL). 화면은 이 값을, 그리는 차례는 아래 drawn(같은 내용)을 본다.
  const [images, setImages] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState(false);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  // 크게 띄운 그림을 다시 누르면 너비에 맞춰 더 키우고 위아래로 스크롤한다.
  const [zoom, setZoom] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  // 그린 쪽, 그릴 차례, 먼저 그릴 쪽. 그리기는 한 번에 한 쪽씩 한다.
  const drawn = useRef(new Map<number, string>());
  const queue = useRef<number[]>([]);
  const first = useRef<number | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  const doc = useRef<Promise<Doc> | null>(null);

  const loadDoc = useCallback(() => {
    doc.current ??= (async () => {
      const res = await fetch(src);
      if (!res.ok) throw new Error(String(res.status));
      const { getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
      if (alive.current) setPageCount(pdf.numPages);
      return pdf;
    })();
    return doc.current;
  }, [src]);

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      const pdf = await loadDoc();
      const { renderPageAsImage } = await import("unpdf");
      while (alive.current) {
        const missing = (page: number) => page >= 1 && page <= pdf.numPages && !drawn.current.has(page);
        const next = first.current !== null && missing(first.current) ? first.current : queue.current.find(missing);
        if (next === undefined) break;
        const image = await renderPageAsImage(pdf, next, { width: RENDER_WIDTH, format: "jpeg", quality: 0.85, toDataURL: true });
        drawn.current.set(next, image);
        if (alive.current) setImages((old) => ({ ...old, [next]: image }));
      }
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      running.current = false;
    }
  }, [loadDoc]);

  const pageKey = pages.join(",");
  useEffect(() => {
    alive.current = true;
    if (pageKey) {
      queue.current = pageKey.split(",").map(Number);
      void pump();
    }
    return () => {
      alive.current = false;
    };
  }, [pageKey, pump]);

  useEffect(() => {
    if (viewer === null) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [viewer]);

  // 지금 보는 쪽을 먼저 그린다.
  const current = viewer ? viewer.pages[viewer.index] : null;
  useEffect(() => {
    first.current = current;
    if (current !== null) void pump();
  }, [current, pump]);

  const thumbs = pages.filter((page) => images[page]);
  const thumbsDone = pageCount !== null && pages.every((page) => page > pageCount || images[page]);

  const openThumb = (page: number) => {
    setZoom(false);
    setViewer({ pages: thumbs, index: Math.max(0, thumbs.indexOf(page)), full: false });
  };
  const openFull = async () => {
    setZoom(false);
    try {
      const pdf = await loadDoc();
      const all = Array.from({ length: pdf.numPages }, (_, i) => i + 1);
      // 작은 그림 쪽을 먼저 마치고, 나머지 쪽을 앞에서부터 모두 그린다.
      queue.current = [...new Set([...queue.current, ...all])];
      setViewer({ pages: all, index: Math.min(all.length, Math.max(1, startPage)) - 1, full: true });
      void pump();
    } catch {
      setFailed(true);
    }
  };
  const move = (step: number) => {
    setZoom(false);
    setViewer((view) => (view === null ? null : { ...view, index: Math.min(view.pages.length - 1, Math.max(0, view.index + step)) }));
  };

  const shownSrc = current === null ? undefined : images[current];
  const allDrawn = viewer?.full ? viewer.pages.filter((page) => images[page]).length : 0;
  const pageLink = `${src}${current ? `#page=${current}` : ""}`;

  return (
    <>
      <div className="mb-2 flex items-center gap-2">
        {header}
        <button
          type="button"
          onClick={openFull}
          className="ml-auto flex-none rounded border border-brand-navy/30 bg-white px-1.5 py-px text-body font-bold whitespace-nowrap text-brand-navy hover:bg-brand-sky-pale"
        >
          PDF 원문 전체 미리보기
        </button>
      </div>

      {failed ? (
        <p className="text-sub text-faint">
          쪽 그림을 그리지 못했습니다.{" "}
          <a href={src} target="_blank" rel="noreferrer" className="font-bold text-brand-navy underline">
            PDF를 새 창으로 열기 ↗
          </a>
        </p>
      ) : (
        pages.length > 0 &&
        (thumbsDone || thumbs.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {thumbs.map((page) => (
              <li key={page}>
                <button
                  type="button"
                  onClick={() => openThumb(page)}
                  aria-label={`${fileName} ${page}쪽 크게 보기`}
                  className="group block w-[104px] overflow-hidden rounded-md border border-line bg-white text-left hover:border-brand-navy focus-visible:outline-2 focus-visible:outline-brand-navy"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 그림(data URL)이라 next/image 를 쓸 수 없다 */}
                  <img src={images[page]} alt="" className="block w-full" />
                  <span className="block border-t border-line-soft px-1.5 py-0.5 text-center text-sub font-bold text-muted group-hover:text-brand-navy">{page}쪽</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sub text-faint">공고서 쪽 그림을 그리는 중…</p>
        ))
      )}

      <dialog
        ref={dialog}
        aria-label={current ? `${fileName} ${current}쪽` : undefined}
        onClose={() => setViewer(null)}
        onClick={(event) => {
          // 그림 밖(어두운 곳)을 누르면 닫는다.
          if (event.target === event.currentTarget) setViewer(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") move(1);
          if (event.key === "ArrowLeft") move(-1);
        }}
        className="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/70"
      >
        {viewer && current !== null && (
          <div className="flex flex-col items-center gap-2">
            <div className="flex w-[min(94vw,1200px)] flex-wrap items-center justify-between gap-x-3 gap-y-1 text-body text-white">
              <span className="font-bold">
                {fileName} · {current}쪽{viewer.pages.length > 1 ? ` (${viewer.index + 1}/${viewer.pages.length})` : ""}
                <span className="ml-2 font-normal text-white/70">
                  {viewer.full && allDrawn < viewer.pages.length ? `모든 쪽 그리는 중 ${allDrawn}/${viewer.pages.length} · ` : ""}
                  그림을 누르면 {zoom ? "화면에 맞춥니다" : "더 크게 봅니다"}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                {viewer.pages.length > 1 && (
                  <>
                    <button type="button" onClick={() => move(-1)} disabled={viewer.index === 0} className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25 disabled:opacity-40">
                      ← 앞 쪽
                    </button>
                    <button
                      type="button"
                      onClick={() => move(1)}
                      disabled={viewer.index === viewer.pages.length - 1}
                      className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25 disabled:opacity-40"
                    >
                      다음 쪽 →
                    </button>
                  </>
                )}
                <a href={pageLink} target="_blank" rel="noreferrer" className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25" title="인쇄하거나 내려받을 때">
                  새 창 ↗
                </a>
                <button type="button" onClick={() => setViewer(null)} className="rounded bg-white/15 px-2 py-1 font-bold hover:bg-white/25">
                  닫기 ✕
                </button>
              </span>
            </div>
            <div className="max-h-[calc(100vh-80px)] max-w-[94vw] overflow-auto rounded">
              {shownSrc ? (
                // eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 그림(data URL)이라 next/image 를 쓸 수 없다
                <img
                  src={shownSrc}
                  alt={`${fileName} ${current}쪽`}
                  title={zoom ? "누르면 화면에 맞춥니다" : "누르면 크게 봅니다"}
                  onClick={() => setZoom((value) => !value)}
                  className={`block bg-white shadow-2xl ${zoom ? "w-[min(94vw,1200px)] max-w-none cursor-zoom-out" : "max-h-[calc(100vh-80px)] w-auto max-w-[94vw] cursor-zoom-in"}`}
                />
              ) : (
                <div className="flex h-[min(70vh,800px)] w-[min(94vw,560px)] items-center justify-center rounded bg-white text-body text-muted">{current}쪽을 그리는 중…</div>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

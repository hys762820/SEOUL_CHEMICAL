"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * PDF의 몇 쪽을 작은 그림으로 보여 주고, 누르면 화면 가운데에 크게 띄운다(뒤는 어둡게).
 * 제목 줄의 'PDF 원문 전체 미리보기'는 같은 창에 PDF의 모든 쪽을 1쪽부터 띄운다(브라우저 새 창으로 넘어가지 않는다).
 * 그림은 브라우저에서 PDF를 받아 그린다(unpdf). 서버에는 그림 그리는 도구가 없어도 된다.
 * 큰 그림에서 ←·→ 로 쪽을 넘기고, Esc나 바깥을 누르면 닫는다.
 * 빨리 보이게 하려고 작은 그림은 작게(SMALL_WIDTH) 먼저 그리고, 큰 그림(BIG_WIDTH)은 그 뒤에 그려 둔다.
 * 그리는 차례: 지금 크게 보는 쪽 → 작은 그림 → (창이 열려 있으면) 넘겨 볼 모든 쪽의 작은 그림 → 앞뒤 쪽의 큰 그림 → 작은 그림 쪽의 큰 그림.
 * 큰 그림은 지금 보는 쪽과 그 앞뒤만 그린다. 긴 PDF의 모든 쪽을 크게 그려 두면 무겁기 때문이다. 창을 닫으면 작은 그림 그리기도 멈춘다.
 * 한 쪽을 못 그려도 그 쪽만 건너뛰고 나머지는 계속 그린다. PDF를 받지 못했을 때만 전체를 실패로 본다.
 * 크게 띄운 창 왼쪽에는 넘겨 볼 모든 쪽의 작은 그림을 세로로 늘어놓아, 눌러서 그 쪽으로 바로 간다.
 * 큰 그림이 아직 없으면 작은 그림을 늘려 먼저 보여 준다.
 */

/** 작은 그림의 너비(px). 화면에는 104px로 보이니 선명한 화면에서도 깨지지 않을 만큼만 그린다. */
const SMALL_WIDTH = 260;
/** 크게 띄울 그림의 너비(px) */
const BIG_WIDTH = 1400;

type Size = "small" | "big";
const keyOf = (page: number, size: Size) => `${page}:${size}`;

type Doc = Awaited<ReturnType<typeof import("unpdf")["getDocumentProxy"]>>;
/** 크게 띄운 창: 넘겨 볼 쪽 번호들과 그중 지금 보는 자리 */
type Viewer = { pages: number[]; index: number; full: boolean };

export function PdfPagePreview({
  src,
  pages,
  fileName,
  header,
}: {
  src: string;
  /** 작은 그림으로 보여 줄 쪽. 비어 있으면 작은 그림 없이 전체 미리보기 단추만 둔다. */
  pages: number[];
  fileName: string;
  /** 제목. 그 오른쪽에 전체 미리보기 단추를 붙인다. */
  header: ReactNode;
}) {
  // 그린 그림('쪽:크기' → data URL). 화면은 이 값을, 그리는 차례는 아래 drawn(같은 내용)을 본다.
  const [images, setImages] = useState<Record<string, string>>({});
  // 그리지 못한 그림('쪽:크기')
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [failed, setFailed] = useState(false);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  // 크게 띄운 그림을 다시 누르면 너비에 맞춰 더 키우고 위아래로 스크롤한다.
  const [zoom, setZoom] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  // 그린 그림, 작은 그림 쪽, 전체 쪽, 먼저 그릴 쪽. 그리기는 한 번에 하나씩 한다.
  const drawn = useRef(new Set<string>());
  const thumbPages = useRef<number[]>([]);
  const fullPages = useRef<number[]>([]);
  const first = useRef<number | null>(null);
  const near = useRef<number[]>([]);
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
      const { renderPageAsImage } = await import("unpdf");
      // 그리는 도중에 받아 둔 PDF가 풀리면(다른 공고로 넘어감, 개발 서버에서 화면 조각을 떼었다 다시 붙임) 새 PDF로 이어서 그린다.
      // 그때 실패한 쪽은 '못 그림'으로 적지 않고 다시 그린다. 예전에는 1쪽이 늘 '그리지 못했습니다'로 남았다(2026-12-12).
      while (alive.current) {
        const pending = loadDoc();
        let pdf: Doc;
        try {
          pdf = await pending;
        } catch (caught) {
          // 받는 도중에 풀린 PDF면 새로 받는다. 아니면 받지 못한 것이라 아래 catch 가 전체를 실패로 본다.
          if (doc.current !== pending) continue;
          throw caught;
        }
        while (alive.current && doc.current === pending) {
          const order: [number, Size][] = [
            ...(first.current !== null ? [[first.current, "big"] as [number, Size]] : []),
            ...thumbPages.current.map((page): [number, Size] => [page, "small"]),
            ...fullPages.current.map((page): [number, Size] => [page, "small"]),
            ...near.current.map((page): [number, Size] => [page, "big"]),
            ...thumbPages.current.map((page): [number, Size] => [page, "big"]),
          ];
          const next = order.find(([page, size]) => page >= 1 && page <= pdf.numPages && !drawn.current.has(keyOf(page, size)));
          if (!next) break;
          const [page, size] = next;
          const key = keyOf(page, size);
          drawn.current.add(key);
          try {
            const image = await renderPageAsImage(pdf, page, { width: size === "small" ? SMALL_WIDTH : BIG_WIDTH, format: "jpeg", quality: 0.85, toDataURL: true });
            if (alive.current && doc.current === pending) setImages((old) => ({ ...old, [key]: image }));
            else drawn.current.delete(key);
          } catch {
            if (doc.current !== pending) drawn.current.delete(key);
            else if (alive.current) setBroken((old) => ({ ...old, [key]: true }));
          }
        }
        if (doc.current === pending) break;
      }
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      running.current = false;
    }
  }, [loadDoc]);

  // 다른 공고로 넘어가거나 화면을 닫으면 읽어 둔 PDF를 풀어 메모리를 돌려준다.
  useEffect(
    () => () => {
      const loaded = doc.current;
      doc.current = null;
      void loaded?.then((pdf) => pdf.loadingTask.destroy()).catch(() => {});
    },
    [loadDoc],
  );

  const pageKey = pages.join(",");
  useEffect(() => {
    alive.current = true;
    if (pageKey) {
      thumbPages.current = pageKey.split(",").map(Number);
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

  // 지금 보는 쪽과 그 앞뒤를 먼저 그리고, 왼쪽 쪽 목록에서 그 쪽이 보이게 굴린다. 창을 닫으면 넘겨 볼 쪽 그리기를 멈춘다.
  const current = viewer ? viewer.pages[viewer.index] : null;
  const prevPage = viewer && viewer.index > 0 ? viewer.pages[viewer.index - 1] : null;
  const nextPage = viewer && viewer.index < viewer.pages.length - 1 ? viewer.pages[viewer.index + 1] : null;
  useEffect(() => {
    first.current = current;
    near.current = [nextPage, prevPage].filter((page): page is number => page !== null);
    if (current === null) fullPages.current = [];
    else void pump();
    strip.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [current, prevPage, nextPage, pump]);

  const small = (page: number) => images[keyOf(page, "small")];
  const big = (page: number) => images[keyOf(page, "big")];
  const thumbs = pages.filter((page) => small(page));
  const thumbsDone = pageCount !== null && pages.every((page) => page > pageCount || small(page) || broken[keyOf(page, "small")]);

  const openThumb = (page: number) => {
    setZoom(false);
    setViewer({ pages: thumbs, index: Math.max(0, thumbs.indexOf(page)), full: false });
  };
  const openFull = async () => {
    setZoom(false);
    try {
      const pdf = await loadDoc();
      const all = Array.from({ length: pdf.numPages }, (_, i) => i + 1);
      // 지금 보는 쪽 다음으로 왼쪽 쪽 목록의 작은 그림을 앞에서부터 그리고, 그 뒤에 앞뒤 쪽의 큰 그림을 그린다.
      fullPages.current = all;
      setViewer({ pages: all, index: 0, full: true });
      void pump();
    } catch {
      setFailed(true);
    }
  };
  const jump = (index: number) => {
    setZoom(false);
    setViewer((view) => (view === null ? null : { ...view, index }));
  };
  const move = (step: number) => {
    setZoom(false);
    setViewer((view) => (view === null ? null : { ...view, index: Math.min(view.pages.length - 1, Math.max(0, view.index + step)) }));
  };

  const shownBig = current === null ? undefined : big(current);
  const shownSrc = current === null ? undefined : (shownBig ?? small(current));
  const shownBroken = current !== null && !shownSrc && Boolean(broken[keyOf(current, "big")]);
  // 왼쪽 쪽 목록의 작은 그림을 몇 쪽까지 그렸는지(못 그린 쪽도 끝난 것으로 센다)
  const allDrawn = viewer?.full ? viewer.pages.filter((page) => small(page) || broken[keyOf(page, "small")]).length : 0;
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
                  <img src={small(page)} alt="" className="block w-full" />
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
                  {shownSrc && !shownBig ? "선명하게 그리는 중 · " : ""}
                  {viewer.full && allDrawn < viewer.pages.length ? `쪽 목록 그리는 중 ${allDrawn}/${viewer.pages.length} · ` : ""}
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
            <div className="flex items-start gap-3">
            {viewer.pages.length > 1 && (
              // 스크롤바 자리를 늘 비워 둔다. 마우스를 올릴 때만 스크롤바가 생기며 작은 그림이 줄어드는 것을 막는다.
              <div ref={strip} aria-label="쪽 목록" className="max-h-[calc(100vh-80px)] w-[104px] flex-none space-y-2 overflow-y-auto pr-1 [scrollbar-gutter:stable] [scrollbar-width:thin]">
                {viewer.pages.map((page, index) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => jump(index)}
                    aria-current={index === viewer.index ? "page" : undefined}
                    aria-label={`${page}쪽 보기`}
                    className={`block w-full overflow-hidden rounded border-2 bg-white text-left ${index === viewer.index ? "border-brand-sky" : "border-transparent opacity-70 hover:opacity-100"}`}
                  >
                    {small(page) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 그림(data URL)이라 next/image 를 쓸 수 없다
                      <img src={small(page)} alt="" className="block w-full" />
                    ) : (
                      <span className="block aspect-[1/1.414] w-full bg-line-soft" />
                    )}
                    <span className="block border-t border-line-soft py-0.5 text-center text-sub font-bold text-muted">{page}쪽</span>
                  </button>
                ))}
              </div>
            )}
            <div className={`max-h-[calc(100vh-80px)] overflow-auto rounded ${viewer.pages.length > 1 ? "max-w-[calc(94vw-116px)]" : "max-w-[94vw]"}`}>
              {shownSrc ? (
                // eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 그림(data URL)이라 next/image 를 쓸 수 없다
                <img
                  src={shownSrc}
                  alt={`${fileName} ${current}쪽`}
                  title={zoom ? "누르면 화면에 맞춥니다" : "누르면 크게 봅니다"}
                  onClick={() => setZoom((value) => !value)}
                  // 큰 그림이 오기 전 작은 그림은 화면 높이에 맞춰 늘려 보여 준다.
                  className={`block bg-white shadow-2xl ${zoom ? "w-[min(calc(94vw-116px),1200px)] max-w-none cursor-zoom-out" : `${shownBig ? "" : "h-[calc(100vh-80px)] "}max-h-[calc(100vh-80px)] w-auto max-w-full cursor-zoom-in`}`}
                />
              ) : shownBroken ? (
                <div className="flex h-[min(70vh,800px)] w-[min(70vw,560px)] flex-col items-center justify-center gap-2 rounded bg-white text-body text-muted">
                  {current}쪽을 그리지 못했습니다.
                  <a href={pageLink} target="_blank" rel="noreferrer" className="font-bold text-brand-navy underline">
                    PDF를 새 창으로 열기 ↗
                  </a>
                </div>
              ) : (
                <div className="flex h-[min(70vh,800px)] w-[min(70vw,560px)] items-center justify-center rounded bg-white text-body text-muted">{current}쪽을 그리는 중…</div>
              )}
            </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

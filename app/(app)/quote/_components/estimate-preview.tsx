"use client";

// 입력 중인 접수로 만든 견적서 미리보기. 실제 견적서와 같은 양식을 칸 너비에 맞게 줄여 보여 주고, 저장 전에도 PDF·엑셀로 받을 수 있다.
// 돋보기 버튼을 누르면 실제 크기로 크게 본다. 진행 상태(견적서 발송·발주 확정)는 접수 화면에서 다루지 않는다.

import { useEffect, useRef, useState } from "react";
import { VAT_LABEL, type Estimate, type VatMode } from "../_lib/estimate";
import { EstimateDocument, SaveMenu, downloadEstimate, usePdfEstimate, usePrintEstimate } from "./estimate-output";
import { useTemplate } from "./estimate-template";
import { buttonClass } from "./fields";

/** 견적서 양식의 실제 너비(px) */
const DOC_WIDTH = 780;
/** 부가세 버튼에 쓰는 짧은 이름. 마우스를 올리면 긴 설명(VAT_LABEL)이 뜬다. */
const VAT_SHORT: Record<VatMode, string> = { excluded: "별도 (10% 더함)", included: "단가에 포함", none: "표시 안 함" };

export function EstimatePreview({ estimate, onVatMode }: { estimate: Estimate; onVatMode: (mode: VatMode) => void }) {
  const template = useTemplate();
  const { print, portal } = usePrintEstimate(estimate, template);
  const pdf = usePdfEstimate(estimate, template);
  const empty = estimate.lines.length === 0;
  const [large, setLarge] = useState(false);

  // 상자 너비에 맞춰 줄이고, 길면 상자 안에서 내려 본다(양옆에 빈 곳이 남지 않게).
  // 사이드바를 접어 상자가 넓어지면 견적서도 커진다.
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [docHeight, setDocHeight] = useState(DOC_WIDTH * 1.07);
  useEffect(() => {
    const box = frame.current;
    const doc = page.current;
    if (!box || !doc) return;
    const fit = () => {
      setDocHeight(doc.offsetHeight || DOC_WIDTH * 1.07);
      // 상자 안쪽 여백(양옆 12px)과 스크롤 막대 자리를 뺀다.
      setScale(Math.min(1, (box.clientWidth - 24) / DOC_WIDTH));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(doc);
    return () => observer.disconnect();
  }, []);

  return (
    // 넓은 화면에서는 왼쪽 입력 상자와 같은 높이로 늘어난다.
    <section className="mb-4 flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-white @min-[900px]:absolute @min-[900px]:inset-x-0 @min-[900px]:top-0 @min-[900px]:bottom-0 @min-[900px]:mb-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-soft px-5 py-3">
        <h2 className="font-extrabold">견적서 미리보기</h2>
        <span className="ml-auto flex gap-2">
          <button type="button" className={`${buttonClass} w-10 !px-0`} aria-label="견적서 크게 보기" title="크게 보기" onClick={() => setLarge(true)}>
            <MagnifyIcon />
          </button>
          <SaveMenu disabled={empty} busy={pdf.busy} onPdf={() => void pdf.savePdf()} onExcel={() => void downloadEstimate(estimate, template)} onPrint={print} />
        </span>
        {/* 부가세는 세 가지 중 하나를 누른다. */}
        <div role="radiogroup" aria-label="부가세" className="flex w-full items-center gap-2">
          <span className="text-[12.5px] font-semibold whitespace-nowrap text-muted">부가세</span>
          <span className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-lg bg-[#f1f3f7] p-1">
            {(Object.keys(VAT_SHORT) as VatMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={estimate.vatMode === mode}
                title={VAT_LABEL[mode]}
                className={`h-8 min-w-0 cursor-pointer truncate rounded-md px-1 text-[12.5px] font-bold focus-visible:outline-2 focus-visible:outline-brand-sky ${
                  estimate.vatMode === mode ? "bg-white text-brand-navy shadow-sm" : "text-muted hover:text-brand-navy"
                }`}
                onClick={() => onVatMode(mode)}
              >
                {VAT_SHORT[mode]}
              </button>
            ))}
          </span>
        </div>
      </div>

      {/* 종이를 올려놓은 듯한 회색 바탕. 견적서를 누르면 크게 본다. */}
      <div ref={frame} className="min-h-[300px] flex-1 overflow-y-auto bg-[#eef1f6] px-3 py-4">
        <button
          type="button"
          className="group relative mx-auto block cursor-zoom-in overflow-hidden rounded-sm bg-white text-left shadow-[0_2px_12px_rgba(20,40,80,0.12)] transition-shadow hover:shadow-[0_4px_20px_rgba(20,40,80,0.2)]"
          style={{ width: DOC_WIDTH * scale, height: docHeight * scale }}
          aria-label="견적서 크게 보기"
          onClick={() => setLarge(true)}
        >
          {/* 실제 크기로 그린 뒤 줄인다. */}
          <div ref={page} className="pointer-events-none origin-top-left p-4 select-none" style={{ width: DOC_WIDTH, transform: `scale(${scale})` }} aria-hidden>
            <EstimateDocument estimate={estimate} template={template} />
          </div>
          <span
            aria-hidden
            className="pointer-events-none absolute top-2 right-2 flex items-center gap-1 rounded-md bg-brand-navy/85 px-2 py-1 text-[11.5px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <MagnifyIcon /> 크게 보기
          </span>
        </button>
      </div>
      {portal}
      {pdf.portal}
      <LargeView open={large} onClose={() => setLarge(false)}>
        <EstimateDocument estimate={estimate} template={template} />
      </LargeView>
    </section>
  );
}

/** 견적서를 실제 크기로 보는 창 */
function LargeView({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-label="견적서 크게 보기"
      className="m-auto max-h-[calc(100vh-32px)] w-[min(860px,calc(100vw-32px))] overflow-y-auto rounded-xl border border-line bg-white p-0 text-ink backdrop:bg-black/40"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // 창 바깥(어두운 곳)을 누르면 닫는다.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sticky top-0 z-[1] flex items-center justify-between border-b border-line bg-white px-5 py-3">
        <strong>견적서 미리보기</strong>
        <button type="button" className={buttonClass} onClick={onClose}>
          닫기
        </button>
      </div>
      <div className="overflow-x-auto p-5">{children}</div>
    </dialog>
  );
}

function MagnifyIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="m13 13 4.5 4.5M8.5 6v5M6 8.5h5" />
    </svg>
  );
}

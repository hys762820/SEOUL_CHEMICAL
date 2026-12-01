"use client";

// 입력 중인 접수로 만든 견적서 미리보기. 실제 견적서와 같은 양식을 줄여 보여 주고, 저장 전에도 PDF·엑셀로 받을 수 있다.
// 진행 상태(견적서 발송·발주 확정)는 접수 화면에서 다루지 않는다.

import { Panel } from "@/app/(app)/page-frame";
import { VAT_LABEL, type Estimate, type VatMode } from "../_lib/estimate";
import { EstimateDocument, SaveMenu, downloadEstimate, usePdfEstimate, usePrintEstimate } from "./estimate-output";
import { useTemplate } from "./estimate-template";

export function EstimatePreview({ estimate, onVatMode }: { estimate: Estimate; onVatMode: (mode: VatMode) => void }) {
  const template = useTemplate();
  const { print, portal } = usePrintEstimate(estimate, template);
  const pdf = usePdfEstimate(estimate, template);
  const empty = estimate.lines.length === 0;

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-extrabold">견적서 미리보기</h2>
        <SaveMenu disabled={empty} busy={pdf.busy} onPdf={() => void pdf.savePdf()} onExcel={() => void downloadEstimate(estimate, template)} onPrint={print} />
      </div>
      <label className="mt-3 flex items-center gap-2 text-[12.5px] font-semibold text-muted">
        부가세
        <select
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink"
          value={estimate.vatMode}
          onChange={(e) => onVatMode(e.target.value as VatMode)}
        >
          {Object.entries(VAT_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {/* 실제 크기(약 780px) 양식을 칸 너비에 맞게 줄인다. */}
      <div className="mt-3 overflow-hidden rounded-lg border border-line bg-white p-3">
        {empty && <p className="mb-2 text-center text-[12.5px] text-faint">품목과 수량을 입력하면 금액이 채워집니다.</p>}
        <div className="pointer-events-none select-none [zoom:0.37]" aria-hidden>
          <div className="w-[780px]">
            <EstimateDocument estimate={estimate} template={template} />
          </div>
        </div>
      </div>
      <p className="mt-2 text-[12px] text-faint">견적번호는 작성 완료 때 붙습니다. 저장한 뒤 견적서 화면에서 단가와 문구를 고칠 수 있습니다.</p>
      {portal}
      {pdf.portal}
    </Panel>
  );
}

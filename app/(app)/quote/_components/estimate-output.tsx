"use client";

// 견적서 문서와 내보내기. 입력 화면의 미리보기와 견적서 화면이 함께 쓴다.

import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  EMPTY_SUPPLIER,
  SUPPLIER_LABEL,
  TEMP_NOTICE,
  estimateRows,
  estimateSheet,
  estimateTotals,
  type Estimate,
  type Supplier,
} from "../_lib/estimate";
import { useStored } from "../_lib/use-stored";
import { XLSX_TYPE, buildXlsx } from "../_lib/xlsx";

export const SUPPLIER_KEY = "seoul-chemical:quote-supplier";
export const won = (value: number) => value.toLocaleString("ko-KR");

/** 이 브라우저에 적어 둔 공급자 정보 */
export function useSupplier(): Supplier {
  const stored = useStored(SUPPLIER_KEY);
  try {
    return { ...EMPTY_SUPPLIER, ...(JSON.parse(stored || "{}") as Partial<Supplier>) };
  } catch {
    return EMPTY_SUPPLIER;
  }
}

const fileNameOf = (estimate: Estimate) =>
  `견적서_${estimate.number || estimate.recipient.name || estimate.date}`.replace(/[\\/:*?"<>|]/g, "_");

export function downloadEstimate(estimate: Estimate, supplier: Supplier) {
  const url = URL.createObjectURL(new Blob([buildXlsx(estimateSheet(estimate, supplier))], { type: XLSX_TYPE }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileNameOf(estimate)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 인쇄할 때는 body 에 붙인 견적서만 남긴다. */
const PRINT_CSS = `
.quote-print-root { display: none; }
@media print {
  @page { size: A4; margin: 12mm; }
  body { background: #fff !important; }
  body > *:not(.quote-print-root) { display: none !important; }
  .quote-print-root { display: block !important; }
}`;

/**
 * 견적서를 PDF 로 저장(인쇄)한다. 돌려받은 portal 을 화면 어딘가에 넣어 둔다.
 */
export function usePrintEstimate(estimate: Estimate, supplier: Supplier) {
  const [printing, setPrinting] = useState(false);

  function print() {
    flushSync(() => setPrinting(true));
    // PDF 로 저장할 때 파일 이름이 되도록 잠시 제목을 바꾼다.
    const title = document.title;
    document.title = fileNameOf(estimate);
    window.addEventListener(
      "afterprint",
      () => {
        document.title = title;
        setPrinting(false);
      },
      { once: true },
    );
    window.print();
  }

  const portal =
    printing &&
    createPortal(
      <div className="quote-print-root bg-white font-pretendard text-ink">
        <style>{PRINT_CSS}</style>
        <EstimateDocument estimate={estimate} supplier={supplier} />
      </div>,
      document.body,
    );

  return { print, portal };
}

/**
 * 견적서를 내보낸 뒤 '견적 발송'으로 기록할지 묻는 안내.
 * 인쇄 창을 취소했는지, 파일만 받고 보내지 않았는지는 알 수 없으므로 자동으로 체크하지 않고 직원이 고르게 한다.
 */
export function AskSent({ detail, busy = false, onYes, onNo }: { detail: string; busy?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div role="status" className="rounded-lg border border-brand-sky bg-brand-sky-pale px-3 py-2.5 text-[12.5px]">
      <p className="font-bold text-brand-navy">이 견적서를 거래처에 보냈나요?</p>
      <p className="mt-0.5 break-words text-muted">{detail}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className="cursor-pointer rounded-md bg-brand-navy px-3 py-1 font-bold text-white hover:bg-brand-navy-hover disabled:cursor-default disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
          onClick={onYes}
        >
          {busy ? "기록하는 중" : "보냈음, 견적 발송 체크"}
        </button>
        <button
          type="button"
          disabled={busy}
          className="cursor-pointer rounded-md border border-line bg-white px-3 py-1 font-semibold text-muted disabled:cursor-default focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
          onClick={onNo}
        >
          아직 안 보냄
        </button>
      </div>
    </div>
  );
}

export function EstimateDocument({ estimate, supplier }: { estimate: Estimate; supplier: Supplier }) {
  const rows = estimateRows(estimate);
  const totals = estimateTotals(estimate);
  const info = (label: string, value: string) => (
    <div key={label} className="flex gap-2 border-b border-line-soft py-1">
      <dt className="w-20 flex-none font-semibold text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );

  return (
    <article className="text-[13px]">
      <h2 className="text-center text-[26px] font-extrabold tracking-[0.4em]">견적서</h2>
      <p className="mt-2 text-right text-muted">
        견적번호 {estimate.number || "저장 후 부여"} · 견적일 {estimate.date}
      </p>
      <div className="mt-4 grid grid-cols-1 gap-6 min-[640px]:grid-cols-2 print:grid-cols-2">
        <div>
          <p className="mb-1 text-[16px] font-extrabold">{estimate.recipient.name} 귀하</p>
          <dl>
            {info("담당자", estimate.recipient.contact)}
            {info("전화", estimate.recipient.phone)}
            {info("팩스", estimate.recipient.fax)}
            {info("주소", estimate.recipient.address)}
          </dl>
        </div>
        <div>
          <p className="mb-1 font-extrabold text-muted">공급자</p>
          <dl>{(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => info(SUPPLIER_LABEL[key], supplier[key]))}</dl>
        </div>
      </div>
      {estimate.intro && <p className="mt-4 whitespace-pre-wrap">{estimate.intro}</p>}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse print:min-w-0">
          <thead>
            <tr className="bg-brand-sky-pale">
              {["No", "품목", "규격", "수량", "단가", "금액"].map((name) => (
                <th key={name} scope="col" className="border border-line px-2 py-1.5">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((line, index) => (
              <tr key={index}>
                <td className="border border-line px-2 py-1.5 text-center">{index + 1}</td>
                <td className="border border-line px-2 py-1.5">{line.product}</td>
                <td className="border border-line px-2 py-1.5 text-center">{line.spec}</td>
                <td className="border border-line px-2 py-1.5 text-right">{won(line.qty)}</td>
                <td className="border border-line px-2 py-1.5 text-right">
                  {won(line.unitPrice)}
                  {line.isTemp && <span className="block text-[11px] font-bold text-red-700">임의단가</span>}
                </td>
                <td className="border border-line px-2 py-1.5 text-right">{won(line.qty * line.unitPrice)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {(estimate.vatMode === "none"
              ? [["합계", totals.total] as const]
              : ([["공급가액", totals.supply], ["부가세", totals.vat], ["합계", totals.total]] as const)
            ).map(([label, value]) => (
              <tr key={label} className="font-bold">
                <th scope="row" colSpan={5} className="border border-line bg-brand-sky-pale px-2 py-1.5 text-right">
                  {label}
                </th>
                <td className="border border-line px-2 py-1.5 text-right">{won(value)}원</td>
              </tr>
            ))}
          </tfoot>
        </table>
      </div>

      {estimate.lines.some((line) => line.isTemp) && <p className="mt-3 font-bold text-red-700">{TEMP_NOTICE}</p>}
      <div className="mt-3 space-y-0.5">
        {estimate.paymentTerms && <p>결제 조건: {estimate.paymentTerms}</p>}
        {estimate.validity && <p>유효 기간: {estimate.validity}</p>}
        {estimate.remarks && <p className="whitespace-pre-wrap">{estimate.remarks}</p>}
      </div>
    </article>
  );
}

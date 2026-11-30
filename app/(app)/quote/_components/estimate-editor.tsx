"use client";

// 견적서 미리보기와 수정. 왼쪽 문서가 그대로 PDF(인쇄)와 엑셀이 된다.

import { useState } from "react";
import { Panel } from "@/app/(app)/page-frame";
import {
  EMPTY_SUPPLIER,
  SUPPLIER_LABEL,
  TEMP_NOTICE,
  VAT_LABEL,
  estimateRows,
  estimateSheet,
  estimateTotals,
  type Estimate,
  type Supplier,
  type VatMode,
} from "../_lib/estimate";
import { parseCount, withCommas } from "../_lib/format";
import { useStored, writeStored } from "../_lib/use-stored";
import { XLSX_TYPE, buildXlsx } from "../_lib/xlsx";
import { Field, buttonClass, inputClass, primaryButtonClass, textareaClass } from "./fields";

const SUPPLIER_KEY = "seoul-chemical:quote-supplier";
const won = (value: number) => value.toLocaleString("ko-KR");

function readSupplier(stored: string): Supplier {
  try {
    return { ...EMPTY_SUPPLIER, ...(JSON.parse(stored || "{}") as Partial<Supplier>) };
  } catch {
    return EMPTY_SUPPLIER;
  }
}

/** 인쇄할 때 견적서만 남긴다. */
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  body { background: #fff !important; }
  header, aside, .quote-no-print { display: none !important; }
  main { padding: 0 !important; }
  div:has(#quote-estimate) { background: #fff !important; min-height: 0 !important; }
  #quote-estimate { border: 0 !important; padding: 0 !important; margin: 0 !important; }
}`;

export function EstimateEditor({ initial, ids }: { initial: Estimate; ids: string }) {
  const [estimate, setEstimate] = useState(initial);
  const supplier = readSupplier(useStored(SUPPLIER_KEY));
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState("");

  const set = <K extends keyof Estimate>(key: K, value: Estimate[K]) => setEstimate((prev) => ({ ...prev, [key]: value }));
  const amount = (value: string) => {
    const n = parseCount(value);
    return n !== null && n <= 2_000_000_000 ? n : 0;
  };
  const rows = estimateRows(estimate);
  const totals = estimateTotals(estimate);
  const hasTemp = estimate.lines.some((line) => line.isTemp);
  const fileName = `견적서_${estimate.number}`.replace(/[\\/:*?"<>|]/g, "_");

  async function writeText() {
    setWriting(true);
    setMessage("");
    try {
      const response = await fetch("/quote/estimate/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error();
      const text = (await response.json()) as { intro: string; remarks: string; isSample: boolean };
      setEstimate((prev) => ({ ...prev, intro: text.intro, remarks: text.remarks }));
      setMessage(
        text.isSample ? "AI가 연결되지 않아 기본 문구를 넣었습니다. 확인하고 고쳐 쓰세요." : "AI가 문구를 썼습니다. 내용을 확인하세요.",
      );
    } catch {
      setMessage("문구를 만들지 못했습니다. 직접 적어 주세요.");
    } finally {
      setWriting(false);
    }
  }

  function printPdf() {
    // PDF 로 저장할 때 파일 이름이 되도록 잠시 제목을 바꾼다.
    const title = document.title;
    document.title = fileName;
    window.print();
    document.title = title;
  }

  function downloadExcel() {
    const url = URL.createObjectURL(new Blob([buildXlsx(estimateSheet(estimate, supplier))], { type: XLSX_TYPE }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const info = (label: string, value: string) => (
    <div key={label} className="flex gap-2 border-b border-line-soft py-1">
      <dt className="w-20 flex-none font-semibold text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
      <style>{PRINT_CSS}</style>

      <article id="quote-estimate" className="rounded-xl border border-line bg-white p-6 text-[13px] max-[720px]:p-4">
        <h2 className="text-center text-[26px] font-extrabold tracking-[0.4em]">견적서</h2>
        <p className="mt-2 text-right text-muted">
          견적번호 {estimate.number} · 견적일 {estimate.date}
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
            <dl>
              {(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => info(SUPPLIER_LABEL[key], supplier[key]))}
            </dl>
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

        {hasTemp && <p className="mt-3 font-bold text-red-700">{TEMP_NOTICE}</p>}
        <div className="mt-3 space-y-0.5">
          {estimate.paymentTerms && <p>결제 조건: {estimate.paymentTerms}</p>}
          {estimate.validity && <p>유효 기간: {estimate.validity}</p>}
          {estimate.remarks && <p className="whitespace-pre-wrap">{estimate.remarks}</p>}
        </div>
      </article>

      <div className="quote-no-print">
        <Panel>
          <div className="grid gap-2">
            <button type="button" className={primaryButtonClass} disabled={writing} onClick={writeText}>
              {writing ? "AI가 쓰는 중" : "AI로 견적 문구 작성"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={buttonClass} onClick={printPdf}>
                PDF로 저장
              </button>
              <button type="button" className={buttonClass} onClick={downloadExcel}>
                엑셀로 저장
              </button>
            </div>
            <p className="text-[12px] text-faint">PDF는 인쇄 창에서 대상(프린터)을 &lsquo;PDF로 저장&rsquo;으로 고르세요.</p>
            <p aria-live="polite" className="text-[12.5px] font-semibold text-brand-navy">
              {message}
            </p>
            {hasTemp && <p className="text-[12.5px] font-bold text-red-700">아래에서 단가를 실제 값으로 고치면 임의단가 표시가 사라집니다.</p>}
          </div>
        </Panel>

        <Panel>
          <h2 className="mb-2 font-extrabold">단가와 비용</h2>
          <div className="grid gap-3">
            {estimate.lines.map((line, index) => (
              <Field key={index} label={`${line.product} ${line.spec} · ${won(line.qty)}포 단가`}>
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={line.unitPrice ? won(line.unitPrice) : ""}
                  onChange={(e) =>
                    set(
                      "lines",
                      estimate.lines.map((l, i) =>
                        i === index ? { ...l, unitPrice: amount(withCommas(e.target.value)), isTemp: false } : l,
                      ),
                    )
                  }
                />
              </Field>
            ))}
            <Field label="배송료(원)">
              <input className={inputClass} inputMode="numeric" value={estimate.deliveryFee ? won(estimate.deliveryFee) : ""} onChange={(e) => set("deliveryFee", amount(withCommas(e.target.value)))} />
            </Field>
            <Field label="지하독차 비용(원)">
              <input className={inputClass} inputMode="numeric" value={estimate.truckFee ? won(estimate.truckFee) : ""} onChange={(e) => set("truckFee", amount(withCommas(e.target.value)))} />
            </Field>
            <Field label="부가세 (보내기 전에 확인)">
              <select className={inputClass} value={estimate.vatMode} onChange={(e) => set("vatMode", e.target.value as VatMode)}>
                {Object.entries(VAT_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Panel>

        <Panel>
          <h2 className="mb-2 font-extrabold">문구</h2>
          <div className="grid gap-3">
            <Field label="견적일">
              <input className={inputClass} type="date" value={estimate.date} onChange={(e) => set("date", e.target.value)} />
            </Field>
            <Field label="인사말">
              <textarea className={textareaClass} rows={3} value={estimate.intro} onChange={(e) => set("intro", e.target.value)} />
            </Field>
            <Field label="결제 조건">
              <input className={inputClass} value={estimate.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} />
            </Field>
            <Field label="유효 기간">
              <input className={inputClass} value={estimate.validity} onChange={(e) => set("validity", e.target.value)} />
            </Field>
            <Field label="안내 문구">
              <textarea className={textareaClass} rows={5} value={estimate.remarks} onChange={(e) => set("remarks", e.target.value)} />
            </Field>
          </div>
        </Panel>

        <Panel>
          <h2 className="mb-1 font-extrabold">공급자 정보</h2>
          <p className="mb-2 text-[12px] text-faint">이 컴퓨터의 브라우저에 저장해 다음 견적서에도 씁니다.</p>
          <div className="grid gap-3">
            {(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => (
              <Field key={key} label={SUPPLIER_LABEL[key]}>
                <input className={inputClass} value={supplier[key]} onChange={(e) => writeStored(SUPPLIER_KEY, JSON.stringify({ ...supplier, [key]: e.target.value }))} />
              </Field>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

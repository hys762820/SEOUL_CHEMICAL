"use client";

// 견적서 문서와 내보내기. 입력 화면의 미리보기와 견적서 화면이 함께 쓴다.

import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  EMPTY_SUPPLIER,
  SUPPLIER_LABEL,
  TEMP_NOTICE,
  VAT_LABEL,
  estimateSheet,
  estimateTotals,
  type Estimate,
  type Supplier,
  type VatMode,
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
 * 견적서를 내보낸 뒤 '견적서 발송'으로 기록할지 묻는 안내.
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
          {busy ? "기록하는 중" : "보냈음, 견적서 발송 체크"}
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

/** 견적서 안에서 바로 고칠 때 쓰는 함수들. 없으면 읽기 전용(인쇄용)이다. */
export type EstimateEdit = {
  set: <K extends keyof Estimate>(key: K, value: Estimate[K]) => void;
  setSupplier: (key: keyof Supplier, value: string) => void;
};

const amountOf = (text: string) => {
  const n = Number(text.replace(/[^\d]/g, ""));
  return Number.isFinite(n) && n <= 2_000_000_000 ? n : 0;
};

/** 문서 속 글처럼 보이는 입력 칸. 마우스를 올리거나 누르면 테두리가 보여 고칠 수 있는 곳임을 알린다. */
function Inline({
  value,
  onChange,
  label,
  placeholder,
  className = "",
  multiline = false,
  type = "text",
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  type?: string;
}) {
  const look = `w-full min-w-0 rounded-sm border border-dashed border-transparent bg-[#f7f9fc] px-1 py-0.5 text-inherit hover:border-line focus:border-brand-sky focus:bg-white focus:outline-none placeholder:text-faint ${className}`;
  return multiline ? (
    <textarea
      aria-label={label}
      placeholder={placeholder}
      rows={Math.max(2, value.split("\n").length)}
      className={`${look} resize-none`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ) : (
    <input aria-label={label} placeholder={placeholder} type={type} className={look} value={value} onChange={(e) => onChange(e.target.value)} />
  );
}

export function EstimateDocument({ estimate, supplier, edit }: { estimate: Estimate; supplier: Supplier; edit?: EstimateEdit }) {
  const totals = estimateTotals(estimate);
  const to = estimate.recipient;
  const setTo = (key: keyof Estimate["recipient"], value: string) => edit?.set("recipient", { ...to, [key]: value });
  const info = (label: string, value: string, onChange?: (value: string) => void) => (
    <div key={label} className="flex items-center gap-2 border-b border-line-soft py-0.5">
      <dt className="w-20 flex-none font-semibold text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words">{edit && onChange ? <Inline label={label} value={value} onChange={onChange} /> : value}</dd>
    </div>
  );
  const cell = "border border-line px-2 py-1";
  const allFees = [
    ["deliveryFee", "배송료"],
    ["truckFee", "지하독차 비용"],
  ] as const;
  // 고칠 때는 배송료·지하독차 줄을 늘 보여 금액을 적을 수 있게 한다. 인쇄할 때는 금액이 있을 때만 나온다.
  const fees = edit ? allFees : allFees.filter(([key]) => estimate[key] > 0);

  return (
    <article className="text-[13px]">
      <h2 className="text-center text-[26px] font-extrabold tracking-[0.4em]">견적서</h2>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-x-2 text-muted">
        <span>견적번호 {estimate.number || "저장 후 부여"} · 견적일</span>
        {edit ? (
          <span className="w-[140px]">
            <Inline label="견적일" type="date" value={estimate.date} onChange={(v) => edit.set("date", v)} />
          </span>
        ) : (
          <span>{estimate.date}</span>
        )}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-6 min-[640px]:grid-cols-2 print:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center gap-1 text-[16px] font-extrabold">
            {edit ? <Inline label="받는 곳" value={to.name} onChange={(v) => setTo("name", v)} /> : to.name}
            <span className="flex-none">귀하</span>
          </div>
          <dl>
            {info("담당자", to.contact, (v) => setTo("contact", v))}
            {info("전화", to.phone, (v) => setTo("phone", v))}
            {info("팩스", to.fax, (v) => setTo("fax", v))}
            {info("주소", to.address, (v) => setTo("address", v))}
          </dl>
        </div>
        <div>
          <p className="mb-1 font-extrabold text-muted">
            공급자 {edit && <span className="text-[11.5px] font-normal text-faint">(이 컴퓨터에 저장해 다음에도 씁니다)</span>}
          </p>
          <dl>{(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => info(SUPPLIER_LABEL[key], supplier[key], (v) => edit?.setSupplier(key, v)))}</dl>
        </div>
      </div>
      {edit ? (
        <div className="mt-3">
          <Inline
            label="인사말"
            multiline
            placeholder="인사말 (선택) · 위의 'AI로 문구 작성'을 누르거나 직접 적으세요"
            value={estimate.intro}
            onChange={(v) => edit.set("intro", v)}
          />
        </div>
      ) : (
        estimate.intro && <p className="mt-4 whitespace-pre-wrap">{estimate.intro}</p>
      )}

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse tabular-nums print:min-w-0">
          <thead>
            <tr className="bg-brand-sky-pale">
              {["No", "품목", "규격", "수량", "단가", "금액"].map((name) => (
                <th key={name} scope="col" className={cell}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {estimate.lines.map((line, index) => (
              <tr key={index}>
                <td className={`${cell} text-center`}>{index + 1}</td>
                <td className={cell}>{line.product}</td>
                <td className={`${cell} text-center`}>{line.spec}</td>
                <td className={`${cell} text-right`}>{won(line.qty)}</td>
                <td className={`${cell} w-[120px] text-right`}>
                  {edit ? (
                    <Inline
                      label={`${line.product} 단가`}
                      className="text-right"
                      value={line.unitPrice ? won(line.unitPrice) : ""}
                      onChange={(v) =>
                        edit.set(
                          "lines",
                          estimate.lines.map((l, i) => (i === index ? { ...l, unitPrice: amountOf(v), isTemp: false } : l)),
                        )
                      }
                    />
                  ) : (
                    won(line.unitPrice)
                  )}
                  {line.isTemp && <span className="block text-[11px] font-bold text-red-700">임의단가</span>}
                </td>
                <td className={`${cell} text-right`}>{won(line.qty * line.unitPrice)}</td>
              </tr>
            ))}
            {fees.map(([key, name], index) => (
              <tr key={key} className={edit && !estimate[key] ? "text-faint" : ""}>
                <td className={`${cell} text-center`}>{estimate.lines.length + index + 1}</td>
                <td className={cell}>{name}</td>
                <td className={cell} />
                <td className={`${cell} text-right`}>1</td>
                <td className={`${cell} text-right`}>
                  {edit ? (
                    <Inline
                      label={`${name}(원)`}
                      className="text-right"
                      placeholder="0"
                      value={estimate[key] ? won(estimate[key]) : ""}
                      onChange={(v) => edit.set(key, amountOf(v))}
                    />
                  ) : (
                    won(estimate[key])
                  )}
                </td>
                <td className={`${cell} text-right`}>{won(estimate[key])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {(estimate.vatMode === "none"
              ? [["합계", totals.total] as const]
              : ([["공급가액", totals.supply], ["부가세", totals.vat], ["합계", totals.total]] as const)
            ).map(([label, value], index) => (
              <tr key={label} className="font-bold">
                <th scope="row" colSpan={5} className={`${cell} bg-brand-sky-pale text-right`}>
                  {edit && index === 0 ? (
                    <span className="flex items-center justify-between gap-2">
                      <select
                        aria-label="부가세 방식"
                        className="rounded border border-line bg-white px-1.5 py-0.5 text-[12.5px] font-normal"
                        value={estimate.vatMode}
                        onChange={(e) => edit.set("vatMode", e.target.value as VatMode)}
                      >
                        {Object.entries(VAT_LABEL).map(([mode, name]) => (
                          <option key={mode} value={mode}>
                            {name}
                          </option>
                        ))}
                      </select>
                      {label}
                    </span>
                  ) : (
                    label
                  )}
                </th>
                <td className={`${cell} text-right`}>{won(value)}원</td>
              </tr>
            ))}
          </tfoot>
        </table>
      </div>

      {estimate.lines.some((line) => line.isTemp) && (
        <p className="mt-3 font-bold text-red-700">
          {TEMP_NOTICE}
          {edit && <span className="font-normal"> 단가 칸을 고치면 표시가 사라집니다.</span>}
        </p>
      )}
      {edit ? (
        <dl className="mt-3 grid gap-0.5">
          {info("결제 조건", estimate.paymentTerms, (v) => edit.set("paymentTerms", v))}
          {info("유효 기간", estimate.validity, (v) => edit.set("validity", v))}
          <div className="pt-1">
            <Inline label="안내 문구" multiline placeholder="안내 문구 (선택)" value={estimate.remarks} onChange={(v) => edit.set("remarks", v)} />
          </div>
        </dl>
      ) : (
        <div className="mt-3 space-y-0.5">
          {estimate.paymentTerms && <p>결제 조건: {estimate.paymentTerms}</p>}
          {estimate.validity && <p>유효 기간: {estimate.validity}</p>}
          {estimate.remarks && <p className="whitespace-pre-wrap">{estimate.remarks}</p>}
        </div>
      )}
    </article>
  );
}

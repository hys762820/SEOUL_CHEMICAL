"use client";

// 입력 중인 접수로 만든 견적서 미리보기. 저장 전에도 PDF 와 엑셀로 내보낼 수 있다.

import { useState } from "react";
import { Panel } from "@/app/(app)/page-frame";
import { VAT_LABEL, estimateRows, estimateTotals, type Estimate, type VatMode } from "../_lib/estimate";
import { AskSent, downloadEstimate, usePrintEstimate, useSupplier, won } from "./estimate-output";
import { buttonClass, inputClass } from "./fields";

/** sent: 위쪽 줄의 '견적서 발송'이 체크돼 있는지. onSent: 그 칸을 체크한다(접수와 함께 저장). */
export function EstimatePreview({
  estimate,
  onVatMode,
  sent,
  onSent,
}: {
  estimate: Estimate;
  onVatMode: (mode: VatMode) => void;
  sent: boolean;
  onSent: () => void;
}) {
  const supplier = useSupplier();
  /** 내보낸 뒤 발송 체크를 물을지 */
  const [asking, setAsking] = useState(false);
  const [checked, setChecked] = useState(false);

  function exported(run: () => void) {
    run();
    setChecked(false);
    setAsking(!sent);
  }
  const { print, portal } = usePrintEstimate(estimate, supplier);
  const rows = estimateRows(estimate);
  const totals = estimateTotals(estimate);
  const empty = estimate.lines.length === 0;
  const to = estimate.recipient;

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-extrabold">견적서 미리보기</h2>
        <div className="flex gap-2">
          <button type="button" className={buttonClass} disabled={empty} onClick={() => exported(print)}>
            PDF
          </button>
          <button type="button" className={buttonClass} disabled={empty} onClick={() => exported(() => downloadEstimate(estimate, supplier))}>
            엑셀
          </button>
        </div>
      </div>

      {asking && !sent && (
        <div className="mt-3">
          <AskSent
            detail="보냈다면 위쪽 진행 상태의 '견적서 발송'에 체크합니다. 작성 완료를 누를 때 접수와 함께 저장됩니다."
            onYes={() => {
              onSent();
              setAsking(false);
              setChecked(true);
            }}
            onNo={() => setAsking(false)}
          />
        </div>
      )}
      {checked && sent && (
        <p aria-live="polite" className="mt-2 text-[12.5px] font-semibold text-brand-navy">
          &lsquo;견적서 발송&rsquo;에 체크했습니다. 작성 완료를 눌러야 저장됩니다.
        </p>
      )}

      <div className="mt-3 rounded-lg border border-line p-3 text-[12.5px]">
        <p className="text-center text-[17px] font-extrabold tracking-[0.3em]">견적서</p>
        <p className="mt-1 text-right text-[11.5px] text-faint">
          {estimate.number || "견적번호는 저장 후 부여"} · {estimate.date}
        </p>
        <p className="mt-2 text-[14px] font-extrabold break-words">{to.name || "아파트명"} 귀하</p>
        <p className="break-words text-muted">{to.address || "상세주소"}</p>
        <p className="text-muted">
          {[to.contact, to.phone && `전화 ${to.phone}`, to.fax && `팩스 ${to.fax}`].filter(Boolean).join(" · ")}
        </p>

        {empty ? (
          <p className="py-6 text-center text-faint">품목과 수량을 입력하면 금액이 계산됩니다.</p>
        ) : (
          <table className="mt-2 w-full table-fixed border-collapse tabular-nums">
            <colgroup>
              <col />
              <col className="w-[52px]" />
              <col className="w-[66px]" />
              <col className="w-[88px]" />
            </colgroup>
            <thead>
              <tr className="border-y border-line bg-brand-sky-pale">
                <th scope="col" className="px-1.5 py-1 text-left">품목</th>
                <th scope="col" className="px-1.5 py-1 text-right">수량</th>
                <th scope="col" className="px-1.5 py-1 text-right">단가</th>
                <th scope="col" className="px-1.5 py-1 text-right">금액</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((line, index) => (
                <tr key={index} className="border-b border-line-soft align-top">
                  <td className="px-1.5 py-1 break-words">
                    {line.product || "품목 미입력"}
                    {line.spec && <span className="block text-[11.5px] text-faint">{line.spec}</span>}
                  </td>
                  <td className="px-1.5 py-1 text-right">{won(line.qty)}</td>
                  <td className="px-1.5 py-1 text-right">{won(line.unitPrice)}</td>
                  <td className="px-1.5 py-1 text-right">{won(line.qty * line.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <dl className="mt-2 space-y-0.5 tabular-nums">
          {estimate.vatMode !== "none" && (
            <>
              <Total label="공급가액" value={totals.supply} />
              <Total label="부가세" value={totals.vat} />
            </>
          )}
          <Total label="합계" value={totals.total} strong />
        </dl>
        {estimate.paymentTerms && <p className="mt-2 text-muted">결제 조건: {estimate.paymentTerms}</p>}
      </div>

      <label className="mt-3 block">
        <span className="mb-1 block text-[12px] font-semibold text-muted">부가세 (보내기 전에 확인)</span>
        <select className={inputClass} value={estimate.vatMode} onChange={(e) => onVatMode(e.target.value as VatMode)}>
          {Object.entries(VAT_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-[12px] text-faint">
        PDF는 인쇄 창에서 &lsquo;PDF로 저장&rsquo;을 고르세요. 공급자 정보와 AI 문구는 작성 완료 후 견적서 화면에서 넣습니다.
      </p>
      {portal}
    </Panel>
  );
}

function Total({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "border-t border-line pt-1 text-[15px] font-extrabold text-brand-navy" : "text-muted"}`}>
      <dt>{label}</dt>
      <dd>{won(value)}원</dd>
    </div>
  );
}

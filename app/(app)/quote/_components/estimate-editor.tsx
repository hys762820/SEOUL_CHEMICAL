"use client";

// 견적서 미리보기와 수정. 왼쪽 문서가 그대로 PDF(인쇄)와 엑셀이 된다.

import { useState, useTransition } from "react";
import { Panel } from "@/app/(app)/page-frame";
import { SUPPLIER_LABEL, VAT_LABEL, type Estimate, type Supplier, type VatMode } from "../_lib/estimate";
import { parseCount, withCommas } from "../_lib/format";
import { markQuotedAction } from "../_lib/history-actions";
import { writeStored } from "../_lib/use-stored";
import { AskSent, EstimateDocument, SUPPLIER_KEY, downloadEstimate, usePrintEstimate, useSupplier, won } from "./estimate-output";
import { Field, buttonClass, inputClass, primaryButtonClass, textareaClass } from "./fields";

/** unsent: 이 견적서에 담긴 접수 중 아직 '견적 발송'이 아닌 것 */
export function EstimateEditor({ initial, ids, unsent }: { initial: Estimate; ids: string; unsent: { id: number; quoteNo: string }[] }) {
  const [estimate, setEstimate] = useState(initial);
  const supplier = useSupplier();
  const { print, portal } = usePrintEstimate(estimate, supplier);
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState("");
  /** 내보낸 뒤 발송 기록을 물을지 */
  const [asking, setAsking] = useState(false);
  const [marking, startMarking] = useTransition();
  const [sentMessage, setSentMessage] = useState("");

  /** 내보내기 뒤에, 아직 발송으로 기록하지 않은 접수가 있으면 묻는다. */
  function exported(run: () => void) {
    run();
    setSentMessage("");
    setAsking(unsent.length > 0);
  }

  function markSent() {
    startMarking(async () => {
      try {
        const result = await markQuotedAction(unsent.map((r) => r.id));
        setSentMessage(result.ok ? "'견적 발송'으로 기록했습니다." : result.message);
      } catch {
        setSentMessage("저장 요청에 실패했습니다.");
      }
      setAsking(false);
    });
  }

  const set = <K extends keyof Estimate>(key: K, value: Estimate[K]) => setEstimate((prev) => ({ ...prev, [key]: value }));
  const amount = (value: string) => {
    const n = parseCount(value);
    return n !== null && n <= 2_000_000_000 ? n : 0;
  };
  const hasTemp = estimate.lines.some((line) => line.isTemp);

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

  return (
    // 놓인 자리의 너비에 맞춰 문서와 설정 칸을 나란히, 또는 위아래로 놓는다. 이력 상세에서는 자리가 좁다.
    <div className="@container">
    <div className="grid grid-cols-1 items-start gap-4 @min-[1000px]:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 rounded-xl border border-line bg-white p-6 max-[720px]:p-4">
        <EstimateDocument estimate={estimate} supplier={supplier} />
      </div>
      {portal}

      <div className="min-w-0">
        <Panel>
          <div className="grid gap-2">
            <button type="button" className={primaryButtonClass} disabled={writing} onClick={writeText}>
              {writing ? "AI가 쓰는 중" : "AI로 견적 문구 작성"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={buttonClass} onClick={() => exported(print)}>
                PDF로 저장
              </button>
              <button type="button" className={buttonClass} onClick={() => exported(() => downloadEstimate(estimate, supplier))}>
                엑셀로 저장
              </button>
            </div>
            <p className="text-[12px] text-faint">PDF는 인쇄 창에서 대상(프린터)을 &lsquo;PDF로 저장&rsquo;으로 고르세요.</p>
            {asking && unsent.length > 0 && (
              <AskSent
                detail={`보냈다면 견적번호 ${unsent.map((r) => r.quoteNo).join(", ")}의 진행 상태를 '견적 발송'으로 기록합니다. 팩스·이메일은 이 화면에서 보내지 않습니다.`}
                busy={marking}
                onYes={markSent}
                onNo={() => setAsking(false)}
              />
            )}
            {sentMessage && (
              <p aria-live="polite" className="text-[12.5px] font-semibold text-brand-navy">
                {sentMessage}
              </p>
            )}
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
    </div>
  );
}

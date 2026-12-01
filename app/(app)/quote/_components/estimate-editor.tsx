"use client";

// 견적서. 접수 내역으로 자동으로 채우고, 문서 안의 칸을 눌러 바로 고친다. 보이는 문서가 그대로 PDF(인쇄)와 엑셀이 된다.

import { useState, useTransition } from "react";
import type { Estimate } from "../_lib/estimate";
import { markQuotedAction } from "../_lib/history-actions";
import { writeStored } from "../_lib/use-stored";
import { AskSent, EstimateDocument, SUPPLIER_KEY, downloadEstimate, usePrintEstimate, useSupplier } from "./estimate-output";
import { buttonClass, primaryButtonClass } from "./fields";

/** unsent: 이 견적서에 담긴 접수 중 아직 '견적서 발송'이 아닌 것 */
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
        setSentMessage(result.ok ? "'견적서 발송'으로 기록했습니다." : result.message);
      } catch {
        setSentMessage("저장 요청에 실패했습니다.");
      }
      setAsking(false);
    });
  }

  const set = <K extends keyof Estimate>(key: K, value: Estimate[K]) => setEstimate((prev) => ({ ...prev, [key]: value }));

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
    <div className="rounded-xl border border-line bg-white">
      {/* 도구 줄. 문서 위에 붙어 있어 내리지 않고 저장할 수 있다. */}
      <div className="sticky top-16 z-[5] flex flex-wrap items-center gap-2 rounded-t-xl border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur">
        <button type="button" className={primaryButtonClass} disabled={writing} onClick={writeText}>
          {writing ? "AI가 쓰는 중" : "AI로 문구 작성"}
        </button>
        <button type="button" className={buttonClass} onClick={() => exported(print)} title="인쇄 창에서 대상(프린터)을 'PDF로 저장'으로 고르세요">
          PDF로 저장
        </button>
        <button type="button" className={buttonClass} onClick={() => exported(() => downloadEstimate(estimate, supplier))}>
          엑셀로 저장
        </button>
        <p className="ml-auto text-[12px] text-faint">회색 칸을 눌러 바로 고칠 수 있습니다.</p>
        {(message || sentMessage) && (
          <p aria-live="polite" className="w-full text-[12.5px] font-semibold text-brand-navy">
            {message} {sentMessage}
          </p>
        )}
        {asking && unsent.length > 0 && (
          <div className="w-full">
            <AskSent
              detail={`보냈다면 견적번호 ${unsent.map((r) => r.quoteNo).join(", ")}의 진행 상태를 '견적서 발송'으로 기록합니다. 팩스·이메일은 이 화면에서 보내지 않습니다.`}
              busy={marking}
              onYes={markSent}
              onNo={() => setAsking(false)}
            />
          </div>
        )}
      </div>
      <div className="mx-auto max-w-[860px] p-6 max-[720px]:p-3">
        <EstimateDocument
          estimate={estimate}
          supplier={supplier}
          edit={{ set, setSupplier: (key, value) => writeStored(SUPPLIER_KEY, JSON.stringify({ ...supplier, [key]: value })) }}
        />
      </div>
      {portal}
    </div>
  );
}

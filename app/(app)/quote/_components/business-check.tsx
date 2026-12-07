"use client";

// 새 거래처(기업)의 사업자번호를 국세청에 물어 지금 영업 중인지 확인하는 한 줄(2026-12-07 회사 피드백: 공신력 있는 거래처).
// 지도 · AI 로 찾은 상호는 이름을 찾는 단계이고, 실제 영업 중인 사업자인지는 국세청이 확인한다.
// 결과는 화면에만 보여 주고 저장하지 않는다(거래처 표에 사업자번호 칸이 아직 없다, quote.md).

import { useState, useTransition } from "react";
import type { BusinessStatus } from "../_adapters/business-status";
import { checkBusinessAction } from "../_lib/actions";
import { smallButtonClass } from "./fields";

/** 123-45-67890 꼴로 */
function formatBno(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

export function BusinessCheck() {
  const [bno, setBno] = useState("");
  const [result, setResult] = useState<{ status: BusinessStatus; isSample: boolean } | null>(null);
  const [message, setMessage] = useState("");
  const [checking, startChecking] = useTransition();

  function check() {
    setMessage("");
    startChecking(async () => {
      try {
        const res = await checkBusinessAction(bno);
        if (res.ok) setResult({ status: res.status, isSample: res.isSample });
        else {
          setResult(null);
          setMessage(res.message);
        }
      } catch {
        setResult(null);
        setMessage("국세청 확인 요청에 실패했습니다.");
      }
    });
  }

  const s = result?.status;
  const tone = !s || result?.isSample ? "bg-[#f1f3f7] text-muted" : s.active ? "bg-[#eaf6ef] text-[#1f7a46]" : "bg-[#fdecea] text-[#b42b22]";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-line-soft bg-[#fafbfd] px-3 py-2">
      <span className="text-[12.5px] font-semibold whitespace-nowrap text-muted">사업자번호 확인</span>
      <input
        aria-label="사업자번호"
        inputMode="numeric"
        placeholder="000-00-00000 (기업이면)"
        className="h-8 w-[150px] rounded-md border border-line bg-white px-2 text-[13px] text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-brand-sky"
        value={bno}
        onChange={(e) => {
          setBno(formatBno(e.target.value));
          setResult(null);
          setMessage("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (bno.replace(/\D/g, "").length === 10) check();
          }
        }}
      />
      <button type="button" className={smallButtonClass} disabled={checking || bno.replace(/\D/g, "").length !== 10} onClick={check}>
        {checking ? "확인 중" : "국세청 확인"}
      </button>
      {s && (
        <span role="status" className={`rounded-full px-2.5 text-[12px] leading-[24px] font-bold ${tone}`}>
          {result?.isSample ? s.status : `${s.active ? "✓ " : ""}${s.status}`}
          {!result?.isSample && s.taxType && <span className="font-medium"> · {s.taxType}</span>}
          {!result?.isSample && s.closedOn && <span className="font-medium"> · 폐업 {s.closedOn}</span>}
        </span>
      )}
      {message && (
        <span role="alert" className="text-[12px] font-semibold text-red-700">
          {message}
        </span>
      )}
      <span className="w-full text-[11.5px] text-faint">기업 거래처면 사업자번호로 지금 영업 중인지 확인합니다(국세청). 아파트 · 관공서는 비워 두세요.</span>
    </div>
  );
}

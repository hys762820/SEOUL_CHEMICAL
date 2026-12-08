"use client";

// 국회 법률안 화면 조각(2026-12-04, 30단계). 관련 법령 탭 법률 묶음의 접힌 줄 "국회 계류 N건"과 펼친 곳 "국회 법률안" 칸.
// 의안명·제안자·단계·날짜는 원문 값 그대로(우리가 요약하지 않음). 계류 중인 안은 단계 날짜 최신 순으로 5건, 나머지는 "계류 중 N건 모두 보기".
// 끝난 안(본회의 가결·대안반영폐기·철회 등)은 "끝난 안 N건"으로 접는다. 색은 "시행 예정"과 같은 하늘색 테두리, 빨강 없음.

import { useState } from "react";
import { BILL_PENDING_SHOWN, splitBills } from "../_lib/bill-view";
import type { BillView } from "../_lib/bill-view";
import { SourceLink } from "./list-parts";
import { dotDate } from "./view";

const PILL = "inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";

export function BillPendingLine({ bills }: { bills: BillView[] }) {
  const n = bills.filter((b) => b.status === "계류 중").length;
  if (n === 0) return null;
  return <span className={`${PILL} border border-brand-sky text-brand-sky`}>국회 계류 {n}건</span>;
}

function BillItem({ b }: { b: BillView }) {
  const after = [b.transferredOn ? `정부 이송 ${dotDate(b.transferredOn)}` : "", b.promulgatedOn ? `공포 ${dotDate(b.promulgatedOn)}` : ""].filter(Boolean).join(" · ");
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 text-ink">
          <span className="font-semibold">{b.billName}</span>
          {b.url && <SourceLink href={b.url} label="의안 상세" />}
        </p>
        <span className={`${PILL} ${b.status === "계류 중" ? "border border-brand-sky text-brand-sky" : "bg-canvas text-ink ring-1 ring-line"}`}>
          {b.stage}
          {b.stageOn ? ` ${dotDate(b.stageOn)}` : ""}
        </span>
      </div>
      <p className="mt-0.5 text-[12.5px] text-ink tabular-nums">
        {[b.proposer, `제안 ${dotDate(b.proposedOn)}`, b.committee, after, b.level === "확인 필요" ? "여러 법을 함께 고치는 안(확인 필요)" : ""].filter(Boolean).join(" · ")}
      </p>
    </li>
  );
}

export function BillList({ bills }: { bills: BillView[] }) {
  const [allPending, setAllPending] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const { pending, done } = splitBills(bills);
  const shown = allPending ? pending : pending.slice(0, BILL_PENDING_SHOWN);
  const btn = "text-[12.5px] font-semibold text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky";
  return (
    <div>
      <p className="font-bold text-brand-navy">국회 법률안{pending.length ? ` · 계류 중 ${pending.length}` : ""}</p>
      {bills.length === 0 ? (
        <p className="text-ink">22대 국회 법률안 없음</p>
      ) : (
        <>
          {pending.length === 0 ? (
            <p className="text-ink">계류 중인 안 없음</p>
          ) : (
            <ul className="mt-1 divide-y divide-line">
              {shown.map((b) => (
                <BillItem key={b.id} b={b} />
              ))}
            </ul>
          )}
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {pending.length > BILL_PENDING_SHOWN && (
              <button type="button" aria-expanded={allPending} onClick={() => setAllPending((v) => !v)} className={btn}>
                {allPending ? "계류 중 접기" : `계류 중 ${pending.length}건 모두 보기`}
              </button>
            )}
            {done.length > 0 && (
              <button type="button" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)} className={btn}>
                {showDone ? "끝난 안 접기" : `끝난 안 ${done.length}건`}
              </button>
            )}
          </div>
          {showDone && (
            <ul className="mt-1 divide-y divide-line">
              {done.map((b) => (
                <BillItem key={b.id} b={b} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

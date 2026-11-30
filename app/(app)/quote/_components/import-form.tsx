"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Panel } from "@/app/(app)/page-frame";
import { importAction, type ImportState } from "../_lib/history-actions";

const buttonClass =
  "cursor-pointer rounded-md border border-brand-navy px-4 py-2 font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";

export function ImportForm() {
  const [state, run, pending] = useActionState<ImportState, FormData>(importAction, { status: "idle" });
  const [file, setFile] = useState<File | null>(null);
  const [priceIsTemp, setPriceIsTemp] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  /** 지금 고른 파일을 미리 본 뒤에만 가져올 수 있다. */
  const [previewed, setPreviewed] = useState<File | null>(null);

  function submit(mode: "preview" | "run") {
    if (!file) return;
    const data = new FormData();
    data.set("file", file);
    data.set("mode", mode);
    if (priceIsTemp) data.set("price_is_temp", "on");
    if (confirmed) data.set("confirmed", "on");
    setPreviewed(mode === "preview" ? file : null);
    startTransition(() => run(data));
  }

  const rows = (list: number[]) => (list.length > 20 ? `${list.slice(0, 20).join(", ")} 외 ${list.length - 20}줄` : list.join(", "));

  return (
    <>
      <Panel>
        <p className="text-muted">
          회사 접수내역을 <strong>CSV 파일</strong>로 저장해 고르세요. 같은 파일을 다시 가져와도 견적번호로 대조해 갱신하며,
          이력 화면에서 직접 고친 접수는 덮어쓰지 않습니다.
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="접수내역 CSV 파일"
          className="mt-3 block w-full text-[13px] text-muted file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-brand-navy file:bg-white file:px-4 file:py-2 file:font-bold file:text-brand-navy hover:file:bg-brand-sky-pale"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPreviewed(null);
          }}
        />
        <label className="mt-3 flex items-center gap-1.5 font-semibold">
          <input type="checkbox" className="size-4 accent-brand-navy" checked={priceIsTemp} onChange={(e) => { setPriceIsTemp(e.target.checked); setPreviewed(null); }} />
          단가가 임의 값인 파일입니다 (임의단가로 표시)
        </label>
        <div className="mt-3 rounded-md border border-[#e0a100] bg-[#fff7e0] px-3 py-2 text-[#7a5200]">
          <p>실제 거래처 정보가 연결된 DB에 저장됩니다. 팀 공용 DB라면 병합 담당자에게 먼저 확인하세요.</p>
          <label className="mt-1 flex items-center gap-1.5 font-bold">
            <input type="checkbox" className="size-4 accent-brand-navy" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            이 DB에 저장해도 된다고 확인했습니다
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={`${buttonClass} bg-white text-brand-navy`} disabled={!file || pending} onClick={() => submit("preview")}>
            1. 미리보기
          </button>
          <button type="button" className={`${buttonClass} bg-brand-navy text-white`} disabled={!file || pending || !confirmed || previewed !== file || state.status !== "preview"} onClick={() => submit("run")}>
            2. 가져오기
          </button>
          {pending && <span className="py-2 text-muted">처리 중</span>}
        </div>
      </Panel>

      <div aria-live="polite">
        {state.status === "error" && !pending && (
          <Panel>
            <p className="font-bold text-red-700">{state.message}</p>
          </Panel>
        )}
        {(state.status === "preview" || state.status === "done") && !pending && (
          <Panel>
            <h2 className="mb-2 font-extrabold">
              {state.status === "preview" ? "미리보기 (아직 저장하지 않았습니다)" : "가져오기를 마쳤습니다"}
            </h2>
            <ul className="space-y-1">
              <li>파일의 접수 {state.total}줄</li>
              <li>
                새 접수 {state.counts.new}건 · 갱신 {state.counts.updated}건 · 직접 고쳐서 그대로 둔 접수 {state.counts.kept}건
              </li>
              <li>새 거래처 {state.counts.new_customers}곳</li>
              {state.skipped.map((s) => (
                <li key={s.row} className="text-red-700">
                  {s.row}번째 줄 제외: {s.reason}
                </li>
              ))}
              {state.counts.conflict_rows.length > 0 && (
                <li className="text-red-700">화면에서 만든 접수와 견적번호가 겹쳐 제외: {rows(state.counts.conflict_rows)}번째 줄</li>
              )}
              {state.incompleteRows.length > 0 && <li>품목이나 수량이 빈 줄: {rows(state.incompleteRows)}</li>}
              {state.duplicateRows.length > 0 && <li>견적번호가 겹쳐 &lsquo;(중복)&rsquo;을 붙인 줄: {rows(state.duplicateRows)}</li>}
            </ul>
            {state.status === "done" && (
              <Link href="/quote/history" className="mt-3 inline-block font-bold text-brand-sky">
                접수 이력 보기 →
              </Link>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}

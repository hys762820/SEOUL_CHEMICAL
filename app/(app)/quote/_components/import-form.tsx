"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Panel } from "@/app/(app)/page-frame";
import { importAction, type ImportState } from "../_lib/history-actions";
import { primaryButtonClass, secondaryButtonClass } from "./fields";
import { InfoPanel, InfoToggle, useInfoToggle } from "./info-tip";


export function ImportForm() {
  const [state, run, pending] = useActionState<ImportState, FormData>(importAction, { status: "idle" });
  const [file, setFile] = useState<File | null>(null);
  const [priceIsTemp, setPriceIsTemp] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  /** 지금 고른 파일을 미리 본 뒤에만 가져올 수 있다. */
  const [previewed, setPreviewed] = useState<File | null>(null);
  const tip = useInfoToggle();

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
        <div className="flex items-center gap-0.5">
          <h2 className="text-[14px] font-extrabold text-ink">접수내역 파일 불러오기</h2>
          <InfoToggle label="접수내역 파일 불러오기" open={tip.open} controls={tip.id} onToggle={tip.toggle} />
        </div>
        {/* (i)를 누르면 제목 아래에 펼쳐지는 설명(2026-12-10 담당자 요청: 떠 있는 상자 대신) */}
        <InfoPanel
          id={tip.id}
          open={tip.open}
          onClose={tip.close}
          lead="회사 접수내역 엑셀(.xlsx) · CSV 파일을 불러옵니다."
          lines={[
            "같은 파일을 다시 불러와도 견적번호로 대조해 갱신합니다.",
            "이력 화면에서 직접 고친 접수는 덮어쓰지 않습니다.",
            "미리보기로 확인한 뒤에 불러올 수 있습니다.",
            "실제 거래처 정보가 연결된 DB에 저장됩니다. 팀 공용 DB라면 병합 담당자에게 먼저 확인하세요.",
          ]}
        />
        <input
          type="file"
          // 확장자만 적는다. 형식 이름(MIME)을 함께 적으면 일부 Windows 창에서 엑셀 파일이 보이지 않는다.
          accept=".xlsx,.csv"
          aria-label="접수이력 파일(엑셀 또는 CSV)"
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
        {/* 노란 상자는 뺐다(2026-12-10 담당자 요청). 안내는 (i)로, 확인 체크는 불러오기 전 안전장치라 남긴다(서버도 확인) */}
        <label className="mt-2 flex items-center gap-1.5 font-semibold">
          <input type="checkbox" className="size-4 accent-brand-navy" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          이 DB에 저장해도 된다고 확인했습니다
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={secondaryButtonClass} disabled={!file || pending} onClick={() => submit("preview")}>
            1. 미리보기
          </button>
          <button type="button" className={primaryButtonClass} disabled={!file || pending || !confirmed || previewed !== file || state.status !== "preview"} onClick={() => submit("run")}>
            2. 불러오기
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
              {state.status === "preview" ? "미리보기 (아직 저장하지 않았습니다)" : "불러오기를 마쳤습니다"}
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
              <Link href="/quote/history" className={`${secondaryButtonClass} mt-3`}>
                이력관리 보기 <span aria-hidden>→</span>
              </Link>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}

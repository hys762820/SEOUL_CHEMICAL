"use client";

// 접수 상세 아래의 '발주서' 상자. 거래처가 직인을 찍어 보낸 발주서 파일(PDF·JPG·PNG)을 올려 두고 열어 본다.
// 파일은 비공개 보관함(Supabase Storage 'quote-order-files')에 브라우저가 바로 올린다. 서버는 올릴 자리만 만들어 준다
// (서버를 거치지 않아 큰 파일도 올라간다). 여는 주소는 1분 동안만 열린다.

import { createClient } from "@supabase/supabase-js";
import { useRef, useState, useTransition } from "react";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";
import { deleteOrderFileAction, finishOrderUploadAction, orderFileUrlAction, startOrderUploadAction } from "../_lib/order-actions";
import { fileSizeText, type OrderFile } from "../_lib/order-files";
import { smallButtonClass } from "./fields";

const BUCKET = "quote-order-files";

/** 받은 시각을 "12. 4. 오후 3:20" 처럼 */
const when = (value: string) =>
  new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

export function OrderFiles({ receiptId, files }: { receiptId: number; files: OrderFile[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, startBusy] = useTransition();
  const [message, setMessage] = useState("");
  const [over, setOver] = useState(false);

  function upload(list: FileList | null) {
    const chosen = [...(list ?? [])];
    if (chosen.length === 0) return;
    setMessage("");
    startBusy(async () => {
      let done = 0;
      for (const file of chosen) {
        const start = await startOrderUploadAction(receiptId, file.name, file.type, file.size);
        if (!start.ok) {
          setMessage(`${file.name}: ${start.message}`);
          continue;
        }
        const storage = createClient(getSupabaseUrl(), getSupabasePublishableKey(), { auth: { persistSession: false } }).storage;
        const { error } = await storage.from(BUCKET).uploadToSignedUrl(start.path, start.token, file, { contentType: start.contentType });
        if (error) {
          setMessage(`${file.name}: 파일을 올리지 못했습니다.`);
          continue;
        }
        const finish = await finishOrderUploadAction(receiptId, start.path, file.name);
        if (!finish.ok) setMessage(`${file.name}: ${finish.message}`);
        else done += 1;
      }
      if (done > 0) setMessage((prev) => prev || `발주서 ${done}개를 올렸습니다.`);
    });
  }

  function open(file: OrderFile, download: boolean) {
    startBusy(async () => {
      const result = await orderFileUrlAction(file.id, download);
      if (!result.ok) return setMessage(result.message);
      if (download) {
        const link = document.createElement("a");
        link.href = result.url;
        link.click();
      } else window.open(result.url, "_blank", "noopener");
    });
  }

  function remove(file: OrderFile) {
    if (!window.confirm(`'${file.file_name}' 파일을 지울까요? 지우면 되돌릴 수 없습니다.`)) return;
    startBusy(async () => {
      const result = await deleteOrderFileAction(file.id);
      setMessage(result.ok ? "파일을 지웠습니다." : result.message);
    });
  }

  return (
    <section className="mt-4 rounded-lg border border-line" aria-label="발주서 파일">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line-soft bg-[#f8f9fc] px-3 py-2">
        <h3 className="text-[14px] font-extrabold">발주서</h3>
        <span className="text-[12px] text-faint">거래처가 직인을 찍어 보낸 발주서를 올려 둡니다. PDF·JPG·PNG, 10MB까지</span>
        <span className="ml-auto">
          <button type="button" className={smallButtonClass} disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "처리 중" : "+ 파일 올리기"}
          </button>
          <input
            ref={input}
            type="file"
            multiple
            // 확장자로 적는다. 형식 이름만 적으면 일부 Windows 창에서 파일이 보이지 않는다.
            accept=".pdf,.jpg,.jpeg,.png"
            className="sr-only"
            onChange={(e) => {
              upload(e.target.files);
              e.target.value = "";
            }}
          />
        </span>
      </div>

      {/* 파일을 끌어다 놓아도 올린다. */}
      <div
        className={`px-3 py-2 ${over ? "bg-brand-sky-pale" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) upload(e.dataTransfer.files);
        }}
      >
        {files.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-faint">아직 올린 발주서가 없습니다. 파일을 여기로 끌어다 놓거나 &lsquo;+ 파일 올리기&rsquo;를 누르세요.</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {files.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px]">
                <span aria-hidden className="rounded bg-[#eef3fa] px-1.5 text-[11px] leading-[18px] font-bold text-brand-navy uppercase">
                  {file.file_name.split(".").pop()}
                </span>
                <button type="button" className="min-w-0 flex-1 cursor-pointer truncate text-left font-semibold text-brand-navy hover:underline" title="열기" onClick={() => open(file, false)}>
                  {file.file_name}
                </button>
                <span className="text-[12px] text-faint tabular-nums">
                  {fileSizeText(file.size_bytes)} · {when(file.created_at)}
                  {file.uploaded_by && ` · ${file.uploaded_by.split("@")[0]}`}
                </span>
                <span className="flex gap-1.5">
                  <button type="button" className={smallButtonClass} disabled={busy} onClick={() => open(file, true)}>
                    내려받기
                  </button>
                  <button type="button" className={`${smallButtonClass} text-red-700 hover:text-red-700`} disabled={busy} onClick={() => remove(file)}>
                    삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {message && (
          <p aria-live="polite" className="pb-1 text-[12.5px] font-semibold text-brand-navy">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}

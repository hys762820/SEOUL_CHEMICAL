"use client";

// 접수 상세 아래의 '발주서' 상자. 거래처가 직인을 찍어 보낸 발주서 파일(PDF·JPG·PNG)을 올려 두고 열어 본다.
// 파일은 비공개 보관함(Supabase Storage 'quote-order-files')에 브라우저가 바로 올린다. 서버는 올릴 자리만 만들어 준다
// (서버를 거치지 않아 큰 파일도 올라간다). 여는 주소는 1분 동안만 열린다.
// 파일 이름이나 '미리보기'를 누르면 팝업 창에서 바로 본다(PDF는 문서 보기, 사진은 그림).

import { createClient } from "@supabase/supabase-js";
import { useRef, useState, useTransition } from "react";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";
import { deleteOrderFileAction, finishOrderUploadAction, orderFileUrlAction, startOrderUploadAction } from "../_lib/order-actions";
import { fileSizeText, type OrderFile } from "../_lib/order-files";
import { buttonClass, primaryButtonClass, smallButtonClass } from "./fields";
import { Modal } from "./modal";
import { useFlash } from "./use-flash";

const BUCKET = "quote-order-files";

/** 받은 시각을 "12. 4. 오후 3:20" 처럼 */
const when = (value: string) =>
  new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

export function OrderFiles({ receiptId, files }: { receiptId: number; files: OrderFile[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, startBusy] = useTransition();
  // 올림·지움 안내는 몇 초 뒤, 그리고 다른 탭에 갔다 오면 지워진다. 실패 안내는 남긴다.
  const [message, setMessage] = useFlash();
  const [over, setOver] = useState(false);
  /** 팝업으로 보고 있는 파일과 그 주소 */
  const [preview, setPreview] = useState<{ file: OrderFile; url: string } | null>(null);

  function upload(list: FileList | null) {
    const chosen = [...(list ?? [])];
    if (chosen.length === 0) return;
    setMessage("");
    startBusy(async () => {
      let done = 0;
      let failed = "";
      for (const file of chosen) {
        const start = await startOrderUploadAction(receiptId, file.name, file.type, file.size);
        if (!start.ok) {
          failed = `${file.name}: ${start.message}`;
          continue;
        }
        const storage = createClient(getSupabaseUrl(), getSupabasePublishableKey(), { auth: { persistSession: false } }).storage;
        const { error } = await storage.from(BUCKET).uploadToSignedUrl(start.path, start.token, file, { contentType: start.contentType });
        if (error) {
          failed = `${file.name}: 파일을 올리지 못했습니다.`;
          continue;
        }
        const finish = await finishOrderUploadAction(receiptId, start.path, file.name);
        if (!finish.ok) failed = `${file.name}: ${finish.message}`;
        else done += 1;
      }
      if (failed) setMessage(failed, true);
      else if (done > 0) setMessage(`발주서 ${done}개를 올렸습니다.`);
    });
  }

  /** how: 팝업으로 보기, 새 창으로 열기, 내려받기 */
  function open(file: OrderFile, how: "preview" | "tab" | "download") {
    startBusy(async () => {
      const result = await orderFileUrlAction(file.id, how === "download");
      if (!result.ok) return setMessage(result.message, true);
      if (how === "preview") setPreview({ file, url: result.url });
      else if (how === "tab") window.open(result.url, "_blank", "noopener");
      else {
        const link = document.createElement("a");
        link.href = result.url;
        link.click();
      }
    });
  }

  function remove(file: OrderFile) {
    if (!window.confirm(`'${file.file_name}' 파일을 지울까요? 지우면 되돌릴 수 없습니다.`)) return;
    startBusy(async () => {
      const result = await deleteOrderFileAction(file.id);
      setMessage(result.ok ? "파일을 지웠습니다." : result.message, !result.ok);
    });
  }

  return (
    // 올린 파일이 있으면 상자를 초록(발주 확정과 같은 색)으로 바꿔 한눈에 보이게 한다.
    // 파일을 상자 어디에 끌어다 놓아도 올린다.
    <section
      className={`mt-2.5 overflow-hidden rounded-lg border ${files.length > 0 ? "border-[#5e9e6e]" : "border-line"} ${over ? "outline-2 outline-brand-sky" : ""}`}
      aria-label="발주서 파일"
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
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5 ${over ? "bg-brand-sky-pale" : files.length > 0 ? "bg-[#e7f2ea]" : "bg-[#f8f9fc]"} ${
          "border-b border-line-soft"
        }`}
      >
        <h3 className="text-[14px] font-extrabold">발주서</h3>
        {files.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#5e9e6e] px-2.5 text-[12px] leading-[22px] font-bold text-white">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {files.length}개 올림
          </span>
        )}
        <span className="text-[12px] text-faint">PDF·JPG·PNG, 10MB까지</span>
        {/* 안내 문구는 머리 줄 오른쪽에 둔다(아래에 빈 줄이 생기지 않게). */}
        <span className="ml-auto flex items-center gap-3">
          {message && (
            <span aria-live="polite" className="text-[12.5px] font-semibold text-brand-navy">
              {message}
            </span>
          )}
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

      {/* 파일이 없어도 파일 한 줄과 같은 높이의 빈 줄을 두어, 상자 크기가 파일이 있을 때와 같다. */}
      {files.length === 0 ? (
        <div className="px-3 py-1">
          <p className="flex min-h-11 items-center text-[13px] text-faint">아직 올린 발주서가 없습니다. 파일을 여기로 끌어다 놓거나 &lsquo;+ 파일 올리기&rsquo;를 누르세요.</p>
        </div>
      ) : (
        <div className="px-3 py-1">
          <ul className="divide-y divide-line-soft">
            {files.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-[13px]">
                <span aria-hidden className="rounded bg-[#e7f2ea] px-1.5 text-[11px] leading-[18px] font-bold text-[#356843] uppercase">
                  {file.file_name.split(".").pop()}
                </span>
                <button type="button" className="min-w-0 flex-1 cursor-pointer truncate text-left font-semibold text-ink hover:text-brand-navy hover:underline" title="미리보기" onClick={() => open(file, "preview")}>
                  {file.file_name}
                </button>
                <span className="text-[12px] text-faint tabular-nums">
                  {fileSizeText(file.size_bytes)} · {when(file.created_at)}
                  {file.uploaded_by && ` · ${file.uploaded_by.split("@")[0]}`}
                </span>
                <span className="flex gap-1.5">
                  <button type="button" className={smallButtonClass} disabled={busy} onClick={() => open(file, "preview")}>
                    미리보기
                  </button>
                  <button type="button" className={smallButtonClass} disabled={busy} onClick={() => open(file, "download")}>
                    내려받기
                  </button>
                  <button type="button" className={`${smallButtonClass} text-red-700 hover:text-red-700`} disabled={busy} onClick={() => remove(file)}>
                    삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        size="lg"
        title={preview?.file.file_name ?? "발주서"}
        description={preview ? `${fileSizeText(preview.file.size_bytes)} · ${when(preview.file.created_at)}` : undefined}
        bodyClassName="bg-[#eef1f5] p-0"
        footer={
          preview && (
            <>
              <button type="button" className={buttonClass} disabled={busy} onClick={() => open(preview.file, "tab")}>
                새 창에서 열기
              </button>
              <button type="button" className={buttonClass} disabled={busy} onClick={() => open(preview.file, "download")}>
                내려받기
              </button>
              <button type="button" className={primaryButtonClass} onClick={() => setPreview(null)}>
                닫기
              </button>
            </>
          )
        }
      >
        {preview &&
          (isPdf(preview.file) ? (
            <iframe title={`${preview.file.file_name} 미리보기`} src={preview.url} className="block h-[calc(100vh-220px)] min-h-[360px] w-full border-0 bg-white" />
          ) : (
            <div className="grid min-h-[360px] place-items-center p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- 1분짜리 비공개 주소라 이미지 최적화를 거치지 않는다 */}
              <img src={preview.url} alt={`${preview.file.file_name} 미리보기`} className="max-h-[calc(100vh-252px)] max-w-full bg-white object-contain shadow" />
            </div>
          ))}
      </Modal>
    </section>
  );
}

const isPdf = (file: OrderFile) => file.content_type === "application/pdf" || /\.pdf$/i.test(file.file_name);

"use client";

// "수집" 버튼이 쓰는 작은 팝업과 오른쪽 아래 알림 (2026-12-12 UI 세부 뉴스 7: 버튼 옆 글씨와 결과 띠 대신).
//   - CollectDialog: 묻는 팝업([아니오][예])과 안내 팝업([확인] 하나)이 같이 쓴다. Esc·바깥 누르기는 [아니오]/[확인]과 같다(onClose).
//   - CollectToast: 수집이 잘 끝났을 때의 알림. 5초 뒤 저절로 사라진다.
// 브라우저의 <dialog>를 써서 뒤 화면은 눌리지 않고 Tab 도 팝업 안에서만 돈다. 새 패키지 없음.

import { useEffect, useId, useRef } from "react";

const BTN = "inline-flex h-9 min-w-[72px] cursor-pointer items-center justify-center rounded-md border px-4 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

export function CollectDialog({
  title,
  body,
  small = [],
  confirm,
  onConfirm,
  cancel,
  onClose,
}: {
  title: string;
  body: string;
  /** 본문 아래 작은 회색 글씨 (한 칸에 한 줄) */
  small?: string[];
  /** 오른쪽 남색 버튼 글자 (예 · 확인) */
  confirm: string;
  /** 오른쪽 버튼을 누를 때 할 일. 없으면 닫기만 한다 */
  onConfirm?: () => void;
  /** 왼쪽 흰 버튼 글자 (아니오). 없으면 버튼 하나 */
  cancel?: string;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const right = useRef<HTMLButtonElement>(null);
  const downOutside = useRef(false);
  const id = useId();

  useEffect(() => {
    const el = box.current;
    if (el && !el.open) el.showModal();
    right.current?.focus();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={box}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      // Esc
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // 흰 상자 바깥(어두운 곳)을 누르면 dialog 자신이 눌린 것으로 온다. 글자를 끌어 고르다 바깥에서 뗀 것은 닫지 않는다
      onMouseDown={(e) => {
        downOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOutside.current && e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[400px] max-w-[calc(100vw-32px)] rounded-xl bg-white p-0 text-ink shadow-2xl backdrop:bg-black/40"
    >
      <div className="p-5">
        <h2 id={`${id}-title`} className="text-card font-bold">
          {title}
        </h2>
        <div id={`${id}-body`}>
          <p className="mt-2 text-body leading-relaxed break-keep">{body}</p>
          {small.length > 0 && (
            <div className="mt-2 text-sub leading-relaxed break-keep text-muted">
              {small.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          {cancel && (
            <button type="button" onClick={onClose} className={`${BTN} border-line bg-white text-ink hover:bg-canvas`}>
              {cancel}
            </button>
          )}
          <button ref={right} type="button" onClick={onConfirm ?? onClose} className={`${BTN} border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover`}>
            {confirm}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** 알림이 저절로 사라지는 시간 */
const TOAST_MS = 5000;

/** 화면 오른쪽 아래 작은 알림. 5초 뒤 저절로 닫힌다 */
export function CollectToast({ message, onClose }: { message: string; onClose: () => void }) {
  // 화면이 다시 그려져도 시간을 처음부터 다시 세지 않게 닫기 동작은 따로 들고 있는다
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const t = setTimeout(() => close.current(), TOAST_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" className="fixed right-6 bottom-6 z-50 flex max-w-[calc(100vw-48px)] items-center gap-3 rounded-lg bg-brand-navy py-3 pr-3 pl-4 text-body font-semibold text-white shadow-2xl">
      <span>{message}</span>
      <button
        type="button"
        aria-label="알림 닫기"
        onClick={onClose}
        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-sub hover:bg-brand-navy-hover focus-visible:outline-2 focus-visible:outline-white"
      >
        ✕
      </button>
    </div>
  );
}

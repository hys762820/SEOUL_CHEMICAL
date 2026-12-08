"use client";

// 접수및견적의 모든 팝업 창이 쓰는 틀. 기상알림의 '알림 설정' 창과 같은 모양이다.
// 어두운 바탕 위 흰 창(둥근 모서리 16px, 그림자), 위에 제목·설명과 닫기(✕), 가운데 내용(길면 이 안에서 내림),
// 아래 줄에 버튼(왼쪽 보조 버튼, 오른쪽 취소·주요 버튼).

import { useEffect, useId, useRef } from "react";

const WIDTH = { sm: "w-[min(440px,calc(100vw-32px))]", md: "w-[min(640px,calc(100vw-32px))]", lg: "w-[min(920px,calc(100vw-32px))]",
  /** 환경설정처럼 목록이 넓은 창 */
  xl: "w-[min(1120px,calc(100vw-32px))]",
} as const;

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  footer,
  footerStart,
  closeOnBackdrop = true,
  bodyClassName = "px-6 py-5",
  children,
}: {
  open: boolean;
  /** ✕, Esc, 바깥(어두운 곳)을 누르면 부른다. */
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  size?: keyof typeof WIDTH;
  /** 아래 줄 오른쪽 버튼(취소, 주요 버튼 순서) */
  footer?: React.ReactNode;
  /** 아래 줄 왼쪽 버튼(되돌리기처럼 덜 중요한 것) */
  footerStart?: React.ReactNode;
  closeOnBackdrop?: boolean;
  /** 내용 칸의 여백·바탕. 미리보기처럼 회색 바탕이 필요하면 바꾼다. */
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={`m-auto max-h-[calc(100vh-32px)] ${WIDTH[size]} overflow-hidden rounded-2xl border-0 bg-white p-0 text-ink shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop:bg-[rgba(10,20,35,0.45)]`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // 창 바깥(어두운 곳)을 누르면 닫는다.
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      {open && (
        <div className="flex max-h-[calc(100vh-32px)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 pt-[22px] pb-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-[19px] leading-snug font-extrabold">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-[13px] text-muted">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label="닫기"
              className="-mt-1 -mr-2 grid size-[34px] flex-none cursor-pointer place-items-center rounded-[9px] text-muted hover:bg-[#eef1f5] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
              onClick={onClose}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>
          {(footer || footerStart) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line bg-white px-6 py-3.5">
              {footerStart}
              <div className="ml-auto flex flex-wrap justify-end gap-2">{footer}</div>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

/** 테두리 있는 네모 칸 안의 톱니바퀴(기상알림의 설정 버튼과 같은 모양). */
export function GearIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

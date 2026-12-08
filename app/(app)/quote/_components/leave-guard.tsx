"use client";

// 작성하다가 다른 화면으로 가려 할 때 임시저장할지 묻는다. 작성 완료 뒤 안내 창도 여기 둔다.

import Link from "next/link";
import { useEffect, useRef } from "react";
import { buttonClass, primaryButtonClass } from "./fields";
import { Modal } from "./modal";

/**
 * active 인 동안 다른 화면으로 가는 링크를 붙잡아 onLeave 로 알린다.
 * 새로고침과 창 닫기는 브라우저의 기본 확인 창이 뜬다.
 */
export function useLeaveGuard(active: boolean, onLeave: (href: string) => void) {
  const handler = useRef(onLeave);
  useEffect(() => {
    handler.current = onLeave;
  });

  useEffect(() => {
    if (!active) return;

    const click = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;

      // 화면 이동(Next 의 Link)보다 먼저 받아야 하므로 window 의 capture 단계에서 막는다.
      event.preventDefault();
      event.stopPropagation();
      handler.current(url.pathname + url.search + url.hash);
    };
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", unload);
    };
  }, [active]);
}

export function LeaveDialog({
  open,
  onSave,
  onDiscard,
  onStay,
}: {
  open: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onStay: () => void;
}) {
  return (
    <Modal
      open={open}
      // ✕, Esc, 바깥을 누르면 계속 작성하는 것으로 본다.
      onClose={onStay}
      size="sm"
      title="작성 중인 접수가 있어요"
      footerStart={
        <button type="button" className={buttonClass} onClick={onDiscard}>
          저장하지 않고 이동
        </button>
      }
      footer={
        <>
          <button type="button" className={buttonClass} onClick={onStay}>
            계속 작성
          </button>
          <button type="button" className={primaryButtonClass} onClick={onSave}>
            임시저장하고 이동
          </button>
        </>
      }
    >
      <p className="text-[13.5px] text-muted">다른 화면으로 가기 전에 임시저장하면, 이 컴퓨터에서 이어서 작성할 수 있습니다.</p>
    </Modal>
  );
}

/** 작성 완료 뒤에 뜨는 창. 다음에 할 일(견적서 보기)을 크게 보여 준다. */
export function SavedDialog({ saved, onClose }: { saved: { quoteNo: string; receiptId: number } | null; onClose: () => void }) {
  return (
    <Modal
      open={Boolean(saved)}
      onClose={onClose}
      size="sm"
      title="접수를 저장했습니다"
      description="견적서를 확인하고 내려받을 수 있습니다."
      footer={
        <>
          <button type="button" className={buttonClass} onClick={onClose}>
            새 접수 받기
          </button>
          {saved && (
            <Link href={`/quote/history/detail?id=${saved.receiptId}`} className={primaryButtonClass}>
              견적서 보기 →
            </Link>
          )}
        </>
      }
    >
      {saved && (
        <div className="rounded-[10px] bg-[#f6f8fa] px-4 py-3">
          <p className="text-[12px] font-semibold text-muted">견적번호</p>
          <p className="mt-0.5 text-[20px] font-extrabold tracking-[-0.01em] text-brand-navy tabular-nums">{saved.quoteNo}</p>
        </div>
      )}
    </Modal>
  );
}

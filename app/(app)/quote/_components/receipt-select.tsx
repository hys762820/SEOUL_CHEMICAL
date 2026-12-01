"use client";

// 이력관리에서 접수를 골라 지운다. 목록은 서버에서 그리므로 체크 칸은 data 속성으로 찾는다.
// 표(넓은 화면)와 카드(좁은 화면)에 같은 체크 칸이 있으므로 지금 보이는 칸만 센다.

import { useEffect, useState, useTransition } from "react";
import { deleteReceiptsAction } from "../_lib/history-actions";
import { buttonClass } from "./fields";

const SELECTOR = "input[data-receipt-select]";

function visibleBoxes(): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>(SELECTOR)].filter((box) => box.offsetParent !== null);
}

/** 고른 접수 [번호, 견적번호]. 같은 접수가 두 번 세지지 않게 한다. */
function picked(): [number, string][] {
  const found = new Map<number, string>();
  for (const box of visibleBoxes()) if (box.checked) found.set(Number(box.value), box.dataset.quote ?? "");
  return [...found];
}

/** 체크 칸이 바뀔 때마다 고른 수와 보이는 전체 수를 다시 센다. */
function usePicked(): { count: number; total: number } {
  const [state, setState] = useState({ count: 0, total: 0 });
  useEffect(() => {
    const update = () => setState({ count: picked().length, total: new Set(visibleBoxes().map((box) => box.value)).size });
    document.addEventListener("change", update);
    document.addEventListener("receipt-select", update);
    return () => {
      document.removeEventListener("change", update);
      document.removeEventListener("receipt-select", update);
    };
  }, []);
  return state;
}

export function SelectBox({ id, quoteNo }: { id: number; quoteNo: string }) {
  return (
    <input
      type="checkbox"
      data-receipt-select=""
      data-quote={quoteNo}
      value={id}
      aria-label={`${quoteNo} 선택`}
      // 줄 전체가 상세로 가는 링크라 체크 칸을 그 위에 올린다.
      className="relative z-10 size-4 cursor-pointer accent-brand-navy"
    />
  );
}

/** 이 페이지에 보이는 접수를 모두 고르거나 푼다. */
export function SelectAll() {
  const { count, total } = usePicked();
  return (
    <input
      type="checkbox"
      aria-label="이 페이지 접수 모두 선택"
      title="이 페이지 접수 모두 선택"
      className="size-4 cursor-pointer accent-brand-navy"
      checked={total > 0 && count === total}
      onChange={(e) => {
        for (const box of visibleBoxes()) box.checked = e.target.checked;
        document.dispatchEvent(new Event("receipt-select"));
      }}
    />
  );
}

export function DeleteSelected() {
  const { count } = usePicked();
  const [deleting, startDeleting] = useTransition();

  function remove() {
    const chosen = picked();
    if (chosen.length === 0) return;
    const names = chosen.map(([, quoteNo]) => quoteNo);
    const list = names.length > 10 ? `${names.slice(0, 10).join(", ")} 외 ${names.length - 10}건` : names.join(", ");
    const ok = window.confirm(
      `고른 접수 ${chosen.length}건을 삭제할까요?\n${list}\n\n삭제하면 되돌릴 수 없습니다. 지운 견적번호는 다시 쓰지 않습니다.`,
    );
    if (!ok) return;
    startDeleting(async () => {
      try {
        const result = await deleteReceiptsAction(chosen.map(([id]) => id));
        if (!result.ok) window.alert(result.message);
      } catch {
        window.alert("삭제 요청에 실패했습니다.");
      }
      for (const box of document.querySelectorAll<HTMLInputElement>(SELECTOR)) box.checked = false;
      document.dispatchEvent(new Event("receipt-select"));
    });
  }

  return (
    <button type="button" className={`${buttonClass} text-red-700 hover:text-red-700`} disabled={count === 0 || deleting} onClick={remove}>
      {deleting ? "삭제 중" : `선택 삭제${count ? ` ${count}건` : ""}`}
    </button>
  );
}

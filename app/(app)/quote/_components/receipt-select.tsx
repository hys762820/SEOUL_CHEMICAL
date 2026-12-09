"use client";

// 이력관리에서 접수를 골라 지우거나, 진행 상태를 한꺼번에 기록하거나, 내보낸다. 목록은 서버에서 그리므로 체크 칸은 data 속성으로 찾는다.
// 체크 칸은 평소에는 접혀 있고, '선택'을 누르면 목록(#receipt-list)에 data-selecting 이 붙어 펼쳐진다.
// 표(넓은 화면)와 카드(좁은 화면)에 같은 체크 칸이 있으므로 지금 보이는 칸만 센다.
// 버튼은 목록 위 도구 줄에 작게 둔다(smallButtonClass).

import { useEffect, useRef, useState, useTransition } from "react";
import { downloadFile } from "./download-link";
import { deleteReceiptsAction } from "../_lib/history-actions";
import { buttonClass, smallButtonClass, smallPrimaryButtonClass, tinyButtonClass } from "./fields";
import { clearStaged, saveStaged, stageProgress, stagedNames, useStaged } from "./progress-panel";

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
      // 줄 전체가 상세로 가는 링크라 체크 칸을 그 위에 올린다. '선택'을 눌렀을 때만 보인다.
      className="relative z-10 hidden size-4 cursor-pointer accent-brand-navy group-data-[selecting=true]/list:inline-block"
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
      className="hidden size-4 cursor-pointer accent-brand-navy group-data-[selecting=true]/list:inline-block"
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
    // '선택'을 눌렀을 때만 보인다. 버튼의 inline-flex 가 hidden 을 이기지 않게 바깥 상자로 숨긴다.
    <span className="hidden group-data-[selecting=true]/list:inline-flex">
      <button type="button" className={`${smallButtonClass} text-red-700 hover:text-red-700`} disabled={count === 0 || deleting} onClick={remove}>
        {deleting ? "삭제 중" : `선택 삭제${count ? ` ${count}건` : ""}`}
      </button>
    </span>
  );
}

/**
 * 고른 접수에 '견적'·'발주'를 한꺼번에 체크해 둔다. 바로 저장하지 않고, '저장'을 눌러야 저장된다.
 * '선택 취소'를 누르거나 페이지를 옮기면 체크해 둔 것이 풀린다. '선택'을 눌렀을 때만 보인다.
 */
export function BulkProgress() {
  const { count } = usePicked();
  const staged = useStaged();

  // 페이지나 조건이 바뀌어 이 칸이 사라지면 저장하지 않은 체크를 푼다.
  useEffect(() => clearStaged, []);

  function stage(kind: "quoted" | "ordered", on: boolean) {
    const chosen = picked();
    if (chosen.length === 0) return;
    stageProgress(chosen, kind, on);
  }

  async function save() {
    const names = stagedNames();
    if (names.length === 0) return;
    const list = names.length > 10 ? `${names.slice(0, 10).join(", ")} 외 ${names.length - 10}건` : names.join(", ");
    if (!window.confirm(`체크해 둔 접수 ${names.length}건의 진행 상태를 저장할까요?\n${list}\n\n팩스·이메일은 보내지 않고 진행 상태만 기록합니다.`)) return;
    const message = await saveStaged();
    if (message) window.alert(message);
    for (const box of document.querySelectorAll<HTMLInputElement>(SELECTOR)) box.checked = false;
    document.dispatchEvent(new Event("receipt-select"));
  }

  return (
    <span className="hidden flex-wrap items-center gap-1.5 group-data-[selecting=true]/list:inline-flex">
      {/* 견적·발주마다 체크·해제를 붙여 둔다. 고른 건수는 '선택 삭제'에 보인다. */}
      {(
        [
          ["견적", "quoted"],
          ["발주", "ordered"],
        ] as const
      ).map(([name, kind]) => (
        <span key={name} role="group" aria-label={`${name} 일괄`} className="inline-flex">
          <button type="button" className={`${smallButtonClass} rounded-r-none`} disabled={count === 0 || staged.saving} onClick={() => stage(kind, true)}>
            {name} 체크
          </button>
          <button type="button" className={`${smallButtonClass} -ml-px rounded-l-none`} disabled={count === 0 || staged.saving} onClick={() => stage(kind, false)}>
            해제
          </button>
        </span>
      ))}
      {staged.count > 0 && (
        <button type="button" className={smallPrimaryButtonClass} disabled={staged.saving} onClick={() => void save()}>
          {staged.saving ? "저장 중" : `저장 ${staged.count}건`}
        </button>
      )}
    </span>
  );
}

/** '선택' 버튼. 누르면 체크 칸이 펼쳐지고, '선택 취소'를 누르면 고른 것과 저장하지 않은 체크를 풀고 접는다. */
export function SelectToggle() {
  const [selecting, setSelecting] = useState(false);
  const staged = useStaged();
  return (
    <button
      type="button"
      aria-pressed={selecting}
      // '선택'은 평소에 늘 보이므로 작은 버튼보다 더 작게 둔다(높이 28px).
      className={tinyButtonClass}
      disabled={staged.saving}
      onClick={() => {
        const list = document.getElementById("receipt-list");
        if (!list) return;
        if (selecting) {
          delete list.dataset.selecting;
          for (const box of document.querySelectorAll<HTMLInputElement>(SELECTOR)) box.checked = false;
          clearStaged();
        } else list.dataset.selecting = "true";
        document.dispatchEvent(new Event("receipt-select"));
        setSelecting(!selecting);
      }}
    >
      {selecting ? "선택 취소" : "선택"}
    </button>
  );
}

/**
 * 내보내기 메뉴. 지금 검색 결과 전체, 기간 지정, 고른 이력만 중에서 고른다.
 * query: 지금 검색 조건(주소의 ? 뒤). 고른 이력은 이 페이지에서 '선택'으로 고른 것이다.
 */
export function ExportMenu({ query, found }: { query: string; found: number }) {
  const { count } = usePicked();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", down);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", down);
    };
  }, [open]);

  function download(params: string) {
    // <a download> 로 받으면 일부 크롬에서 이름이 임의 글자로 저장돼 직접 받아 이름을 붙인다(download-link.tsx)
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    void downloadFile(`/quote/history/export${params ? `?${params}` : ""}`, `접수내역_${today}.xlsx`);
    setOpen(false);
  }

  const option = "flex w-full flex-col items-start gap-0.5 rounded-md px-3 py-2 text-left hover:bg-brand-sky-pale disabled:cursor-default disabled:opacity-50";
  const date = "h-10 min-w-0 flex-1 rounded-lg border border-line px-2 text-[13px]";

  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} className={smallPrimaryButtonClass} onClick={() => setOpen(!open)}>
        내보내기 <span aria-hidden>▾</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="내보내기"
          className="absolute top-full right-0 z-30 mt-1 w-[300px] max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-white p-2 text-[13px] shadow-[0_8px_24px_rgba(20,40,80,0.16)]"
        >
          <button type="button" className={`${option} cursor-pointer`} onClick={() => download(query)}>
            <strong>검색 결과 전체 ({found.toLocaleString("ko-KR")}건)</strong>
          </button>
          <button
            type="button"
            className={`${option} cursor-pointer`}
            disabled={count === 0}
            onClick={() => download(new URLSearchParams({ ids: picked().map(([id]) => id).join(",") }).toString())}
          >
            <strong>고른 이력만 ({count}건)</strong>
          </button>
          <div className="mt-1 border-t border-line-soft px-3 pt-2">
            <strong>기간 지정</strong>
            <div className="mt-2 flex items-center gap-1.5">
              <input type="date" aria-label="내보낼 기간 시작" className={date} value={from} onChange={(e) => setFrom(e.target.value)} />~
              <input type="date" aria-label="내보낼 기간 끝" className={date} value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <button
              type="button"
              className={`${buttonClass} mt-2 w-full`}
              disabled={!from && !to}
              onClick={() => download(new URLSearchParams(Object.entries({ from, to }).filter(([, v]) => v)).toString())}
            >
              이 기간 내보내기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

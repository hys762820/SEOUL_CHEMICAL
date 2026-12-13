"use client";

// 조회 실패 팝업(오른쪽 아래 작은 알림 상자). 평소에는 실패를 화면에 보여주지 않고, 같은 출처(+같은 품목)가 매일 확인에서
// FAILURE_STREAK_ALERT(3)번 이상 이어서 실패했을 때만 띄운다(서버 page.tsx가 실행 기록에서 세어 넘긴다, failure-streak.ts).
//   제목(출처 이름 + 원인)과 설명은 서버가 실제 오류로 만들어 넘긴다(failure-cause.ts). 설명이 같은 실패는 묶어 한 번만 쓴다.
//   [자세히]: 출처 이름·품목·며칠째·처음 실패한 날만(오류 원문·주소·키는 넘겨받지도 않는다).
//   [닫기]: 이 브라우저에서는 그 장애(출처·품목·원인)를 3일 동안 다시 띄우지 않는다(failure-dismiss.ts, localStorage, 읽기·쓰기 모두 try/catch).
//   저장할 수 없는 브라우저에서는 화면을 새로 열 때까지만 닫힌다.
// 빨간색 없음(가장 진한 남색).

import { useId, useState, useSyncExternalStore } from "react";
import { groupNotices, type FailureCause } from "../_lib/failure-cause";
import { dismissFailures, visibleFailures } from "../_lib/failure-dismiss";

/** 서버가 넘기는 것 전부. cause 는 나눈 원인 이름("blocked" 등)이고 오류 원문이 아니다 */
export type PopupFailure = { label: string; item: string; cause: FailureCause; days: number; firstDay: string; title: string; lines: string[] };

const STORAGE_KEY = "regulation:failure-popup-closed"; // 값: 장애마다 닫은 날(서울) JSON. 예전 값은 닫은 날 글자 하나
const CHANGED = "regulation:failure-popup-changed"; // storage 이벤트는 다른 창에만 와서 이 창에는 따로 알린다
let memory: string | null = null; // localStorage 를 쓸 수 없을 때

function readClosed(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}
function writeClosed(value: string) {
  memory = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // 저장할 수 없으면 memory 만
  }
  window.dispatchEvent(new Event(CHANGED));
}
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

export function FailurePopup({ failures: all, today }: { failures: PopupFailure[]; today: string }) {
  // 서버 그림에는 팝업을 넣지 않는다(닫은 날은 브라우저에서만 알 수 있다).
  const closed = useSyncExternalStore(subscribe, readClosed, () => undefined);
  const [open, setOpen] = useState(false);
  const id = useId();
  const failures = closed === undefined ? [] : visibleFailures(all, closed, today);
  if (failures.length === 0) return null;

  function close() {
    writeClosed(dismissFailures(failures, readClosed(), today));
    setOpen(false);
  }

  return (
    <div
      role="dialog"
      aria-label="조회 실패 알림"
      className="fixed right-4 bottom-4 z-40 w-[min(380px,calc(100vw-2rem))] rounded-xl border border-brand-navy/25 bg-white p-3.5 text-body text-ink shadow-lg"
    >
      <div className="flex gap-2">
        <span aria-hidden className="mt-1 inline-block size-2 shrink-0 rounded-full bg-brand-navy" />
        <div className="min-w-0 space-y-2">
          {groupNotices(failures).map((g) => (
            <div key={g.items[0].title}>
              {g.items.map((f) => (
                <p key={`${f.label}|${f.item}`} className="font-semibold text-brand-navy">
                  {f.title} <span className="font-normal whitespace-nowrap text-ink">· {f.days}일째</span>
                </p>
              ))}
              {g.lines.map((l) => (
                <p key={l} className="mt-0.5 text-ink">
                  {l}
                </p>
              ))}
            </div>
          ))}
        </div>
      </div>
      {open && (
        <ul id={id} className="mt-2 space-y-1 rounded-lg border border-line-soft bg-canvas px-3 py-2">
          {failures.map((f) => (
            <li key={`${f.label}|${f.item}`}>
              <span className="font-semibold">{f.label}</span>
              {f.item && <span className="text-ink"> · {f.item}</span>}
              <span className="block text-sub text-ink tabular-nums">{f.days}일째 · 처음 실패한 날 {f.firstDay}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2.5 flex justify-end gap-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="rounded-md border border-line px-2.5 py-1 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          {open ? "접기" : "자세히"}
        </button>
        <button
          type="button"
          onClick={close}
          className="rounded-md bg-brand-navy px-2.5 py-1 font-semibold text-white hover:bg-brand-navy-hover focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          닫기
        </button>
      </div>
    </div>
  );
}

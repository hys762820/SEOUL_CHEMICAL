"use client";

// 조회 실패 팝업(오른쪽 아래 작은 알림 상자). 평소에는 실패를 화면에 보여주지 않고, 같은 출처(+같은 품목)가 매일 확인에서
// FAILURE_STREAK_ALERT(3)번 이상 이어서 실패했을 때만 띄운다(서버 page.tsx가 실행 기록에서 세어 넘긴다, failure-streak.ts).
//   "○○ 출처를 3일째 불러오지 못했습니다. 키가 만료됐거나 사이트 주소가 바뀌었을 수 있습니다. [자세히] [닫기]"
//   [자세히]: 출처 이름·품목·처음 실패한 날만(오류 원문·주소·키는 넘겨받지도 않는다).
//   [닫기]: 이 브라우저에서는 그날 다시 띄우지 않는다(localStorage, 읽기·쓰기 모두 try/catch. 안 되면 매번 띄운다).
// 빨간색 없음(가장 진한 남색).

import { useId, useState, useSyncExternalStore } from "react";
import { STREAK_HINT, streakSentence } from "../_lib/failure-streak";

export type PopupFailure = { label: string; item: string; days: number; firstDay: string };

const STORAGE_KEY = "regulation:failure-popup-closed"; // 값: 닫은 날(서울 YYYY-MM-DD)

function readClosedDay(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function FailurePopup({ failures, today }: { failures: PopupFailure[]; today: string }) {
  // 서버 그림에는 팝업을 넣지 않는다(닫은 날은 브라우저에서만 알 수 있다).
  const closedToday = useSyncExternalStore(subscribe, () => readClosedDay() === today, () => true);
  const [closedNow, setClosedNow] = useState(false);
  const [open, setOpen] = useState(false);
  const id = useId();
  if (failures.length === 0 || closedToday || closedNow) return null;

  function close() {
    setClosedNow(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, today);
    } catch {
      // 저장할 수 없으면 다음에 또 띄운다.
    }
  }

  return (
    <div
      role="dialog"
      aria-label="조회 실패 알림"
      className="fixed right-4 bottom-4 z-40 w-[min(380px,calc(100vw-2rem))] rounded-xl border border-brand-navy/25 bg-white p-3.5 text-[12.5px] text-ink shadow-lg"
    >
      <div className="flex gap-2">
        <span aria-hidden className="mt-1 inline-block size-2 shrink-0 rounded-full bg-brand-navy" />
        <div className="min-w-0">
          {failures.map((f) => (
            <p key={`${f.label}|${f.item}`} className="font-semibold text-brand-navy">
              {streakSentence(f.label, f.item, f.days)}
            </p>
          ))}
          <p className="mt-0.5 text-muted">{STREAK_HINT}</p>
        </div>
      </div>
      {open && (
        <ul id={id} className="mt-2 space-y-1 rounded-lg border border-line-soft bg-canvas px-3 py-2">
          {failures.map((f) => (
            <li key={`${f.label}|${f.item}`}>
              <span className="font-semibold">{f.label}</span>
              {f.item && <span className="text-muted"> · {f.item}</span>}
              <span className="block text-[11.5px] text-muted tabular-nums">처음 실패한 날 {f.firstDay}</span>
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
          className="rounded-md border border-line px-2.5 py-1 font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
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

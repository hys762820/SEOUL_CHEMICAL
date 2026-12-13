"use client";

// 알림 받는 사람 상세의 받기 켜기/끄기·삭제 단추(111단계, 2026-12-11). 동작은 예전과 같고(서버 동작 actions.ts),
// 실패하면 오류 화면으로 넘어가지 않고 단추 옆에 한국어 한 문장을 보인다(원문은 서버 로그에만). 빨간색은 쓰지 않는다.

import { NOTICE_ERROR_NAVY } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useState, useTransition } from "react";
import { deleteRecipientAction, setRecipientEnabledAction } from "../_lib/actions";
import { buttonClass } from "@/lib/shared/button-style";

export function RecipientSwitch({ id, enabled }: { id: number; enabled: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setRecipientEnabledAction(id, !enabled);
            setMsg(r.ok ? "" : r.message);
          })
        }
        className="inline-flex items-center gap-1.5 text-body text-ink disabled:opacity-50"
      >
        <span className={`inline-block h-4 w-7 rounded-full p-0.5 ${enabled ? "bg-brand-sky" : "bg-line"}`}>
          <span className={`block h-3 w-3 rounded-full bg-white ${enabled ? "translate-x-3" : ""}`} />
        </span>
        {enabled ? "켜짐" : "꺼짐"}
      </button>
      {msg && (
        <span role="status" className={NOTICE_ERROR_NAVY}>
          <WarnIcon />
          <span>{msg}</span>
        </span>
      )}
    </span>
  );
}

export function RecipientDeleteButton({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await deleteRecipientAction(id);
            setMsg(r.ok ? "" : r.message);
          })
        }
        className={buttonClass("md", "secondary")}
      >
        삭제
      </button>
      {msg && (
        <span role="status" className={NOTICE_ERROR_NAVY}>
          <WarnIcon />
          <span>{msg}</span>
        </span>
      )}
    </p>
  );
}

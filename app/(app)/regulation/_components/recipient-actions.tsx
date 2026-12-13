"use client";

// 알림 받는 사람의 받기 스위치·삭제 단추. 실패하면 오류 화면으로 넘어가지 않고 그 줄에 한국어 한 문장을 보인다(원문은 서버 로그에만).

import { useOptimistic, useState, useTransition } from "react";
import { deleteRecipientAction, setRecipientEnabledAction } from "../_lib/actions";

/** 환경설정 Switch(settings-button.tsx)와 같은 색·크기. 누르면 바로 바뀌어 보이고, 저장에 실패하면 되돌아온다 */
export function RecipientSwitch({ id, name, enabled, onError }: { id: number; name: string; enabled: boolean; onError: (message: string) => void }) {
  const [pending, start] = useTransition();
  const [on, setOn] = useOptimistic(enabled);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${name} 알림 받기`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOn(!enabled);
          const r = await setRecipientEnabledAction(id, !enabled);
          onError(r.ok ? "" : r.message);
        })
      }
      className={`relative h-[18px] w-[32px] flex-none cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${on ? "bg-[#5fb63f]" : "bg-[#c9d1de]"}`}
    >
      <span className={`absolute top-[2px] size-[14px] rounded-full bg-white shadow transition-[left] ${on ? "left-[16px]" : "left-[2px]"}`} />
    </button>
  );
}

/** 삭제는 한 번 더 묻는다(환경설정 [품목 빼기]와 같게) */
export function RecipientDeleteButton({ id, name }: { id: number; name: string }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState("");
  if (confirming || pending)
    return (
      <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-body text-ink">
        <span className="min-w-0 [overflow-wrap:anywhere]">{name}을(를) 받는 사람에서 지울까요?</span>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await deleteRecipientAction(id);
              setMsg(r.ok ? "" : r.message);
              setConfirming(false);
            })
          }
          className="cursor-pointer rounded-md bg-brand-navy px-2.5 py-1 font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-60"
        >
          {pending ? "지우는 중" : "지우기"}
        </button>
        <button type="button" autoFocus disabled={pending} onClick={() => setConfirming(false)} className="cursor-pointer rounded-md px-2 py-1 font-semibold text-muted hover:bg-line-soft">
          취소
        </button>
      </span>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setMsg("");
          setConfirming(true);
        }}
        className="cursor-pointer rounded-md border border-line bg-white px-3 py-1.5 text-body text-ink hover:border-brand-navy hover:text-brand-navy"
      >
        삭제
      </button>
      {msg && (
        <span role="status" className="text-body font-semibold text-brand-navy">
          {msg}
        </span>
      )}
    </span>
  );
}

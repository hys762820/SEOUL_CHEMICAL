"use client";

import { useActionState } from "react";
import { collectNowAction, type ActionState } from "../_lib/actions";

/**
 * '지금 수집' 버튼. 시작일을 비우면 최근 7일 치를 받는다.
 * compact 면 설명을 줄이고, hint 는 마우스를 올렸을 때 보이는 글(수집 품목)이다.
 * lead 는 버튼 줄 맨 앞에 보이는 글(마지막 수집 시각)이다.
 * 결과 글이 버튼 줄보다 길어도 버튼이 밀리지 않게 모두 오른쪽에 맞춘다.
 */
export function CollectPanel({ compact = false, hint, lead }: { compact?: boolean; hint?: string; lead?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(collectNowAction, null);

  return (
    <form action={action} title={hint} className="flex flex-wrap items-center justify-end gap-2">
      {lead && <small className="mr-1 text-[12.5px] text-faint">{lead}</small>}
      <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
        {compact ? "시작일" : "시작일(비우면 최근 7일)"}
        <input type="date" name="from" title="비우면 최근 7일" className="h-8 rounded-md border border-line bg-white px-2 text-[13px] text-ink" />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-60"
      >
        {pending ? "수집 중…" : "지금 수집"}
      </button>
      {state && (
        <p role="status" className={`w-full text-right text-[12.5px] ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}

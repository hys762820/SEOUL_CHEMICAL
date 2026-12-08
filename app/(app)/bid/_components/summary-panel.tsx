"use client";

import { useActionState } from "react";
import type { ActionState } from "../_lib/actions";
import { confirmTonsAction, summarizeAction } from "../_lib/summary-actions";

type Model = { id: string; label: string };

const selectClass = "h-8 rounded-md border border-line bg-white px-2 text-[13px] text-ink";
const message = (state: ActionState) =>
  state && (
    <span role="status" className={`text-[12.5px] ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
      {state.message}
    </span>
  );

/** '요약 만들기' 버튼. 실제 AI를 쓸 때만 모델을 고른다. */
export function SummarizeForm({ noticeId, models, defaultModel, exists, sample }: { noticeId: number; models: Model[]; defaultModel: string; exists: boolean; sample: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(summarizeAction, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={noticeId} />
      {!sample && (
        <select name="model" defaultValue={defaultModel} aria-label="AI 모델" disabled={pending} className={selectClass}>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`h-8 rounded-md px-3 text-[13px] font-bold disabled:opacity-60 ${exists ? "border border-line bg-white text-brand-navy hover:bg-brand-sky-pale" : "bg-brand-navy text-white hover:bg-brand-navy-hover"}`}
      >
        {pending ? "공고서 읽는 중…" : exists ? "다시 만들기" : "요약 만들기"}
      </button>
      {message(state)}
    </form>
  );
}

/** 요약이 읽은 톤수를 확인하거나 고쳐서 확인한다. */
export function ConfirmTonsForm({ noticeId, tons, confirmed }: { noticeId: number; tons: number | null; confirmed: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(confirmTonsAction, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={noticeId} />
      {confirmed ? (
        <button type="submit" name="clear" value="1" disabled={pending} className="h-8 rounded-md border border-line bg-white px-3 text-[13px] font-bold text-brand-navy hover:bg-brand-sky-pale disabled:opacity-60">
          확인 취소
        </button>
      ) : (
        <>
          <label className="flex items-center gap-1.5 text-[13px] text-muted">
            톤수
            <input name="tons" required inputMode="decimal" defaultValue={tons ?? ""} className="h-8 w-28 rounded-md border border-line bg-white px-2 text-right text-[13px] text-ink" />톤
          </label>
          <button type="submit" disabled={pending} className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-60">
            {pending ? "저장 중…" : "이 톤수로 확인"}
          </button>
        </>
      )}
      {message(state)}
    </form>
  );
}

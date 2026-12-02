"use client";

import { useActionState } from "react";
import type { ActionState } from "../_lib/actions";
import { addItemAction } from "../_lib/item-actions";

const inputClass = "h-8 rounded-md border border-line bg-white px-2 text-[13px] text-ink";

/** 번호를 알 때 직접 넣는 칸 */
export function ItemForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(addItemAction, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input name="name" required maxLength={50} placeholder="품목 이름" aria-label="품목 이름" className={`${inputClass} w-44`} />
      <input name="no" required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="세부품명번호 10자리" aria-label="세부품명번호" className={`${inputClass} w-44`} />
      <button type="submit" disabled={pending} className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-60">
        {pending ? "추가 중…" : "추가"}
      </button>
      {state && (
        <span role="status" className={`text-[12.5px] ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
          {state.message}
        </span>
      )}
    </form>
  );
}

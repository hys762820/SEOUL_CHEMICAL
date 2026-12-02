"use client";

import { useActionState } from "react";
import type { ActionState } from "../_lib/actions";

/** 서버 액션 하나를 부르는 버튼. 결과 문구를 옆에 보여 준다. */
export function ActionButton({
  action,
  fields,
  label,
  pendingLabel,
  primary = false,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  fields: Record<string, string | number>;
  label: string;
  pendingLabel: string;
  primary?: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const look = primary ? "bg-brand-navy text-white hover:bg-brand-navy-hover" : "border border-line bg-white text-brand-navy hover:bg-brand-sky-pale";

  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
      <button type="submit" disabled={pending} className={`h-8 rounded-md px-3 text-[13px] font-bold disabled:opacity-60 ${look}`}>
        {pending ? pendingLabel : label}
      </button>
      {state && (
        <span role="status" className={`text-[12.5px] ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
          {state.message}
        </span>
      )}
    </form>
  );
}

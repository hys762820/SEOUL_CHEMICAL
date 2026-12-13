"use client";

import { useActionState } from "react";
import { buttonClass } from "@/lib/shared/button-style";
import type { ActionState } from "../_lib/actions";

/** 서버 액션 하나를 부르는 버튼. 결과 문구를 옆에 보여 준다. 모양은 팀 공용 버튼 규격(32px, UI 통일 2026-12-13) */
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

  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
      <button type="submit" disabled={pending} className={buttonClass("md", primary ? "primary" : "secondary")}>
        {pending ? pendingLabel : label}
      </button>
      {state && (
        <span role="status" className={`text-body ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
          {state.message}
        </span>
      )}
    </form>
  );
}

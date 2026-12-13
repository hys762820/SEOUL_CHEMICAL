"use client";

import { useActionState } from "react";
import { addRecipientAction } from "../_lib/actions";
import type { AddRecipientState } from "../_lib/actions";
import { buttonClass } from "@/lib/shared/button-style";
import { NAME_MAX } from "../_lib/recipients";

// 받는 사람 추가 칸. 형식 검사·중복 검사는 서버 동작에서 하고, 결과 글을 아래에 보여 준다.
// 오른쪽 끝: 받기 켜짐 수 / 전체 수(표에 있는 사람만).
export function AddRecipientForm({ on, total }: { on: number; total: number }) {
  const [state, action, pending] = useActionState<AddRecipientState, FormData>(addRecipientAction, null);

  return (
    <form action={action} className="mb-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="email"
          type="text"
          inputMode="email"
          autoComplete="off"
          placeholder="메일 주소"
          aria-label="메일 주소"
          required
          className="w-full max-w-[260px] rounded-md border border-line bg-white px-3 py-1.5 text-body outline-none focus:border-brand-sky"
        />
        <input
          name="label"
          type="text"
          placeholder="이름 (선택)"
          aria-label="이름 (선택)"
          maxLength={NAME_MAX}
          className="w-full max-w-[220px] rounded-md border border-line bg-white px-3 py-1.5 text-body outline-none focus:border-brand-sky"
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonClass("md", "primary")}
        >
          {pending ? "추가 중…" : "추가"}
        </button>
        <span className="ml-auto text-sub text-muted tabular-nums">
          받기 켜짐 <b className="font-semibold text-ink">{on}</b> / 전체 {total}명
        </span>
      </div>
      {state && (
        <p role="status" className={`mt-2 text-body ${state.ok ? "text-brand-sky" : "font-semibold text-brand-navy"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}

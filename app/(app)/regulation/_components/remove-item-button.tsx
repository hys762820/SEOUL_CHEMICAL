"use client";

// 추가 품목 [빼기]: 한 번 더 묻고(빼기/취소) 서버 동작(removeItemAction)을 부른다. 기본 28종에는 보이지 않는다.

import { useState, useTransition } from "react";
import { removeItemAction } from "../_lib/item-actions";

export function RemoveItemButton({ itemNo, nameKo }: { itemNo: number; nameKo: string }) {
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const btn = "rounded-md border px-2 py-0.5 text-[12px] font-semibold";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px]">
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className={`${btn} border-line bg-white text-muted hover:border-brand-navy hover:text-brand-navy`}>
          빼기
        </button>
      ) : (
        <>
          <span className="text-ink">
            {itemNo}. {nameKo} 를 관리 품목에서 뺄까요? 바뀐 내역 기록은 남습니다.
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await removeItemAction(itemNo);
                setMsg(r.ok ? r.message : r.error);
                setAsking(false);
              })
            }
            className={`${btn} border-brand-navy bg-brand-navy text-white disabled:bg-line`}
          >
            {pending ? "빼는 중…" : "빼기"}
          </button>
          <button type="button" onClick={() => setAsking(false)} className={`${btn} border-line bg-white text-muted`}>
            취소
          </button>
        </>
      )}
      {msg && (
        <span role="status" className="text-ink">
          {msg}
        </span>
      )}
    </span>
  );
}

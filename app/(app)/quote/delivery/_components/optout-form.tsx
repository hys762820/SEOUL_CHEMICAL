"use client";

// 수신거부 화면 (고객 안내 문자 끝의 링크). [그만 받기]를 누르면 그 번호로 더 보내지 않는다.
import { useState } from "react";
import { confirmOptout } from "@/app/(driver)/quote/delivery/d/r/[code]/actions";

export function OptoutForm({ code, apt, already }: { code: string; apt: string | null; already: boolean }) {
  const [done, setDone] = useState(already);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-md px-5 py-12">
      <h1 className="mb-3 text-[22px] font-bold">배송 안내 문자</h1>
      {done ? (
        <p className="rounded-xl bg-white px-5 py-6 text-[17px] leading-relaxed shadow-sm">
          처리됐습니다. 이 번호로는 더 이상 배송 안내 문자를 보내지 않습니다.
        </p>
      ) : (
        <div className="rounded-xl bg-white px-5 py-6 shadow-sm">
          <p className="mb-5 text-[17px] leading-relaxed">
            {apt ? <b>{apt}</b> : "배송지"} 배송 안내 문자를 받으셨습니다.
            <br />
            담당자가 아니시거나 더 받고 싶지 않으시면 아래 버튼을 눌러 주세요.
          </p>
          <button
            type="button"
            disabled={busy}
            className="h-14 w-full cursor-pointer rounded-xl bg-[#14202e] text-[18px] font-bold text-white disabled:opacity-50"
            onClick={async () => {
              setBusy(true);
              setError(null);
              const r = await confirmOptout(code).catch(() => ({ ok: false, error: "잠시 뒤 다시 눌러 주세요." }));
              setBusy(false);
              if (r.ok) setDone(true);
              else setError(r.error ?? "잠시 뒤 다시 눌러 주세요.");
            }}
          >
            {busy ? "처리 중…" : "문자 그만 받기"}
          </button>
          {error && <p className="mt-3 text-[15px] font-semibold text-[#b91c1c]">{error}</p>}
        </div>
      )}
    </div>
  );
}

"use client";

// 규제 화면 오류 안내(111단계, 2026-12-11). DB 를 못 읽는 등 화면을 그리다 실패하면 Next 기본 오류 화면(영어) 대신 이 안내를 보인다.
// 오류 원문은 화면에 쓰지 않는다(브라우저 콘솔에만). 빨간색은 쓰지 않는다. retry 는 이 Next 판의 다시 불러오기(node_modules/next/dist/docs error.md).

import { useEffect } from "react";
import { buttonClass } from "@/lib/shared/button-style";

export default function RegulationError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[규제] 화면을 그리지 못함:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-[560px] rounded-card shadow-card border border-line bg-white px-6 py-8 text-center text-ink">
      <p className="text-card font-bold text-brand-navy">규제 화면을 불러오지 못했어요.</p>
      <p className="mt-2 text-body">잠시 뒤 다시 해 주세요. 계속 안 되면 담당자에게 알려 주세요.</p>
      <button
        type="button"
        onClick={() => retry()}
        className={`mt-5 ${buttonClass("md", "primary")}`}
      >
        다시 해 보기
      </button>
    </div>
  );
}

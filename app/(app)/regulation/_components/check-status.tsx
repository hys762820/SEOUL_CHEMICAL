"use client";

// 요약 카드 위 "확인 상태" 한 줄. 가장 최근 실행 기록(collection_runs, screen-data.ts loadLastRun)을 그대로 읽어 서버(page.tsx)가 넘긴다.
//   모두 정상: "● 마지막 확인 2026-12-01 09:00 · 모든 출처 정상" (작은 회색 글씨)
//   실패 있음: "● 마지막 확인 … · 2곳을 불러오지 못했습니다 [자세히]" (진한 남색). [자세히]를 누르면 그 자리에 작은 상자:
//             출처 이름, 품목(있으면), "다음 확인 때 다시 시도합니다". 오류 원문·주소·키는 보여주지 않는다(넘겨받지도 않는다).
//   기록 없음: "아직 확인 기록이 없습니다"
// 예전 주소 ?filter=failed 로 들어오면 상자를 펼친 채로 시작한다(defaultOpen). 빨간색 없음.

import { useId, useState } from "react";

export type StatusFailure = { source: string; items: string[] };

export function CheckStatus({
  checkedAt,
  failures,
  defaultOpen,
}: {
  checkedAt: string | null; // 서울 시각 "YYYY-MM-DD HH:mm". 기록이 없으면 null
  failures: StatusFailure[];
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen && failures.length > 0);
  const id = useId();

  if (!checkedAt) {
    return (
      <p className="mb-3 flex items-center gap-1.5 text-[12px] text-faint">
        <Dot className="bg-line" />
        아직 확인 기록이 없습니다
      </p>
    );
  }
  if (failures.length === 0) {
    return (
      <p className="mb-3 flex items-center gap-1.5 text-[12px] text-faint tabular-nums">
        <Dot className="bg-faint" />
        마지막 확인 {checkedAt} · 모든 출처 정상
      </p>
    );
  }
  return (
    <div className="mb-3 text-[12px]">
      <p className="flex flex-wrap items-center gap-1.5 font-semibold text-brand-navy tabular-nums">
        <Dot className="bg-brand-navy" />
        마지막 확인 {checkedAt} · {failures.length}곳을 불러오지 못했습니다
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="rounded border border-brand-navy/30 px-1.5 py-px text-[11.5px] hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          {open ? "접기" : "자세히"}
        </button>
      </p>
      {open && (
        <div id={id} className="mt-1.5 max-w-[520px] rounded-lg border border-line bg-white px-3 py-2 text-ink shadow-sm">
          <ul className="space-y-1">
            {failures.map((f) => (
              <li key={f.source}>
                <span className="font-semibold">{f.source}</span>
                {f.items.length > 0 && <span className="text-muted"> · {f.items.join(", ")}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11.5px] text-muted">다음 확인 때 다시 시도합니다.</p>
        </div>
      )}
    </div>
  );
}

function Dot({ className }: { className: string }) {
  return <span aria-hidden className={`inline-block size-1.5 shrink-0 rounded-full ${className}`} />;
}

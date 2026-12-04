"use client";

// 배차 결과 진행 줄: [배차 확정] → [기사에게 보냄] → [관리자 모드].
// 끝난 일은 초록 ✓, 지금 할 일은 남색, 남은 일은 회색. 버튼은 하나뿐이고 지금 할 일로 이름이 바뀐다.

import Link from "next/link";
import type { Progress } from "../_lib/send-progress";
import { btn } from "./ui";

type Step = { label: string; state: "done" | "now" | "later" };

export function SendBar({
  progress,
  sending,
  adminHref,
  onLockAll,
  onSend,
}: {
  progress: Progress;
  sending: boolean;
  adminHref: string;
  onLockAll: () => void;
  onSend: () => void;
}) {
  const { total, locked, sent, changed } = progress;
  const allLocked = locked === total;
  const allSent = sent === total;
  const now = !allLocked ? 0 : !allSent ? 1 : 2;
  const at = (i: number): Step["state"] => (i < now ? "done" : i === now ? "now" : "later");
  const steps: Step[] = [
    { label: `배차 확정 ${locked}/${total}`, state: at(0) },
    { label: `기사에게 보냄 ${sent}/${total}${changed ? ` · 바뀜 ${changed}` : ""}`, state: at(1) },
    { label: "관리자 모드", state: at(2) },
  ];

  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-[13px]" aria-label="진행">
      {steps.map((s, i) => (
        <span key={s.label} className="flex items-center gap-2">
          {i > 0 && <span className="text-faint">→</span>}
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold whitespace-nowrap tabular-nums ${
              s.state === "done"
                ? "bg-[#e6f6ec] text-[#1e7a3c]"
                : s.state === "now"
                  ? "bg-brand-navy text-white"
                  : "bg-white text-faint ring-1 ring-line"
            }`}
          >
            {s.state === "done" ? "✓" : s.state === "later" ? "○" : "●"} {s.label}
          </span>
        </span>
      ))}
      <span className="ml-auto">
        {now === 0 && (
          <button type="button" className={btn.primary} onClick={onLockAll}>
            남은 노선 확정하기 ({total - locked}개)
          </button>
        )}
        {now === 1 && (
          <button type="button" className={btn.primary} onClick={onSend} disabled={sending}>
            {sending ? "보내는 중…" : changed && sent + changed === total ? "바뀐 노선 다시 보내기 →" : "기사에게 보내기 →"}
          </button>
        )}
        {now === 2 && (
          <Link href={adminHref} className={btn.primary}>
            관리자 모드 열기 →
          </Link>
        )}
      </span>
    </div>
  );
}

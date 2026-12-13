"use client";

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { buttonClass } from "@/lib/shared/button-style";
import { useState } from "react";
import { rebuildAnalysisStepAction } from "../_lib/company-actions";

/**
 * 전체 다시 집계. 누르면 단계를 하나씩 되풀이해 부른다(한 단계가 몇 초에서 1분, 모두 5분쯤).
 * 도중에 창을 닫으면 집계가 덜 된 채로 남으므로, 다시 열어 처음부터 한 번 더 눌러야 한다.
 */
export function AnalysisRebuild({ steps }: { steps: number }) {
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function start() {
    setRunning(true);
    setDone(0);
    setMessage(null);
    try {
      let step: number | null = 0;
      while (step !== null) {
        const result = await rebuildAnalysisStepAction(step);
        if (!result.ok) {
          setMessage({ ok: false, text: `${result.message} 집계가 덜 된 상태입니다. 다시 눌러 주세요.` });
          return;
        }
        if (result.next !== step) setDone((count) => count + 1);
        step = result.next;
      }
      setMessage({ ok: true, text: "전체를 다시 집계했습니다." });
    } catch {
      setMessage({ ok: false, text: "서버와 연결이 끊겼습니다. 집계가 덜 된 상태입니다. 다시 눌러 주세요." });
    } finally {
      setRunning(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={start} disabled={running} className={buttonClass("md", "secondary")}>
        {running ? `전체 다시 집계하는 중… ${done}/${steps}` : "전체 다시 집계"}
      </button>
      {message && (
        <span role="status" className={message.ok ? "text-body text-muted" : NOTICE_ERROR}>
          {!message.ok && <WarnIcon />}
          <span>{message.text}</span>
        </span>
      )}
    </span>
  );
}

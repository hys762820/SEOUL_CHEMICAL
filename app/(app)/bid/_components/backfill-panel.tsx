"use client";

import { useRef, useState } from "react";
import { backfillChunkAction } from "../_lib/actions";
import type { BackfillState } from "../_lib/backfill";

/**
 * 과거 자료 받기. 누르면 호출 10회 단위로 되풀이해 받고, 오늘 상한에 닿거나 '멈춤'을 누르면 선다.
 * 이 창을 닫으면 멈추고, 다음에 누르면 멈춘 곳부터 이어서 받는다.
 */
export function BackfillPanel({ initial, defaultCap, maxCap }: { initial: BackfillState; defaultCap: number; maxCap: number }) {
  const [state, setState] = useState(initial);
  const [cap, setCap] = useState(defaultCap);
  const [withContracts, setWithContracts] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const stopRef = useRef(false);

  async function start() {
    stopRef.current = false;
    setRunning(true);
    setMessage(null);
    try {
      for (;;) {
        const result = await backfillChunkAction(cap, withContracts);
        if (result.state) setState(result.state);
        setMessage({ ok: result.ok, text: result.message });
        if (result.stop || stopRef.current) break;
      }
    } catch {
      setMessage({ ok: false, text: "서버와 연결이 끊겼습니다. 다시 누르면 멈춘 곳부터 이어서 받습니다." });
    } finally {
      setRunning(false);
    }
  }

  const percent = state.mainTotal ? Math.round((state.mainDone / state.mainTotal) * 100) : 0;
  const contractPercent = state.contractTotal ? Math.round((state.contractDone / state.contractTotal) * 100) : 0;

  return (
    <div className="text-[13px] text-muted">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span>
          공고·낙찰 <b className="text-ink">{percent}%</b> ({state.mainDone.toLocaleString()}/{state.mainTotal.toLocaleString()})
        </span>
        <span>
          계약 <b className="text-ink">{contractPercent}%</b> ({state.contractDone.toLocaleString()}/{state.contractTotal.toLocaleString()})
        </span>
        <span>{state.reachedWeek ? `${state.reachedWeek} 주까지 받음` : "아직 받은 주가 없음"}</span>
        <span>
          오늘 호출 <b className="text-ink">{state.callsToday.toLocaleString()}</b>회
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line-soft">
        <div className="h-full bg-brand-navy" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5">
          오늘 상한(회)
          <input
            type="number"
            min={10}
            max={maxCap}
            step={10}
            value={cap}
            disabled={running}
            onChange={(event) => setCap(Number(event.target.value) || 0)}
            className="h-8 w-24 rounded-md border border-line bg-white px-2 text-[13px] text-ink"
          />
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={withContracts} disabled={running} onChange={(event) => setWithContracts(event.target.checked)} />
          공고·낙찰이 끝나면 계약도 받기(낙찰 공고당 1회)
        </label>
        {running ? (
          <button type="button" onClick={() => (stopRef.current = true)} className="h-8 rounded-md border border-line bg-white px-3 text-[13px] font-bold text-brand-navy hover:bg-brand-sky-pale">
            멈춤
          </button>
        ) : (
          <button type="button" onClick={start} disabled={cap < 10} className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-60">
            과거 자료 받기
          </button>
        )}
        {running && <span>받는 중… 이 화면을 닫으면 멈춥니다.</span>}
      </div>
      {message && (
        <p role="status" className={`mt-2 text-[12.5px] ${message.ok ? "text-muted" : "font-semibold text-red-700"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

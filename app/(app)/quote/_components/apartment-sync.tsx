"use client";

// 공동주택(아파트) 공공자료 받기. 받아 두면 접수에서 관리사무소 전화 · 팩스번호로 단지명과 주소가 바로 나온다.
// [받기]를 누르면 남은 것이 없을 때까지 이어서 받는다(한 번에 약 40초씩, 1초에 1곳쯤, 처음 전국은 약 6시간). 수도권부터 받는다.
// 포털이 막으면 1분마다 다시 시도하고, 풀리면 조금 더 천천히 이어 받는다.
// 창을 닫으면 멈추고, 다시 누르면 이어 받는다.

import { useRef, useState } from "react";
import type { ApartmentProgress, SyncResult } from "../_lib/apartments";

/** 단지 하나에 쓰는 시간(밀리초). 막히면 늘리고, 막힘 없이 끝난 묶음 뒤에는 조금 줄인다(_lib/apartments.ts 의 범위와 같게) */
const GAP = { start: 1000, min: 1000, max: 3000 };
/** 포털이 막으면 쉬었다 다시 시도하는 간격(실측: 막힘은 1분~4분 반) */
const BLOCK_WAIT_MS = 60_000;
import { buttonClass, primaryButtonClass } from "./fields";

function when(iso: string | null): string {
  if (!iso) return "아직 없음";
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });
}

export function ApartmentSync({ initial }: { initial: ApartmentProgress }) {
  const [progress, setProgress] = useState<ApartmentProgress>(initial);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const stop = useRef(false);

  async function run() {
    stop.current = false;
    setRunning(true);
    setMessage("받는 중입니다. 처음에는 전국 단지 목록부터 받습니다.");
    try {
      let gap = GAP.start;
      for (;;) {
        const response = await fetch(`/quote/apartments/sync?gap=${gap}`, { method: "POST" });
        if (!response.ok) throw new Error(response.status === 401 ? "로그인이 필요합니다." : `서버 오류 ${response.status}`);
        const result = (await response.json()) as SyncResult;
        setProgress(result);
        setMessage(result.message);
        if (!result.more || stop.current) break;
        // 포털이 잠시 막았으면 1분 쉬고 이어 받는다
        if (result.blocked) {
          gap = Math.min(GAP.max, Math.round(gap * 1.2));
          await new Promise((resolve) => setTimeout(resolve, BLOCK_WAIT_MS));
        } else {
          gap = Math.max(GAP.min, Math.round(gap * 0.97));
        }
      }
    } catch (error) {
      setMessage(`받지 못했습니다: ${error instanceof Error ? error.message : "연결 실패"}. 다시 누르면 이어 받습니다.`);
    } finally {
      setRunning(false);
    }
  }

  const percent = progress.total > 0 ? Math.floor((progress.fetched / progress.total) * 100) : 0;

  return (
    <section className="mt-6 rounded-xl border border-line bg-white p-4 min-[560px]:p-5" aria-labelledby="apt-sync-title">
      <h2 id="apt-sync-title" className="text-[15px] font-extrabold text-ink">
        아파트 공공자료 (번호로 단지 찾기)
      </h2>
      <p className="mt-1 text-[12.5px] text-muted">
        국토교통부 공동주택 자료(K-apt)의 관리사무소 전화 · 팩스번호를 받아 둡니다. 접수에서 이 번호를 입력하면 단지명과 주소가 바로 채워집니다. 한 달에 한 번 다시 받으면 새 단지와 바뀐 번호가 반영됩니다.
      </p>
      {progress.isSample && (
        <p className="mt-2 rounded-md bg-[#fff7e0] px-3 py-2 text-[12.5px] text-[#7a5200]">
          서버에 QUOTE_APT_KEY 가 없어 가짜 단지 2곳(가명)만 받습니다.
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] min-[720px]:grid-cols-4">
        <div>
          <dt className="text-faint">전체 단지</dt>
          <dd className="font-bold tabular-nums">{progress.total.toLocaleString()}곳</dd>
        </div>
        <div>
          <dt className="text-faint">받은 단지</dt>
          <dd className="font-bold tabular-nums">
            {progress.fetched.toLocaleString()}곳 ({percent}%)
          </dd>
        </div>
        <div>
          <dt className="text-faint">번호 있는 단지</dt>
          <dd className="font-bold tabular-nums">{progress.withPhone.toLocaleString()}곳</dd>
        </div>
        <div>
          <dt className="text-faint">마지막으로 받은 때</dt>
          <dd className="font-bold">{when(progress.lastFetchedAt)}</dd>
        </div>
      </dl>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#eef2f8]" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="받은 비율">
        <div className="h-full rounded-full bg-brand-sky transition-[width]" style={{ width: `${percent}%` }} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={primaryButtonClass} disabled={running} onClick={run}>
          {running ? "받는 중…" : progress.total === 0 ? "아파트 자료 받기" : progress.fetched < progress.total ? "이어 받기" : "다시 받기(30일 지난 자료만)"}
        </button>
        {running && (
          <button type="button" className={buttonClass} onClick={() => (stop.current = true)}>
            이번 묶음 뒤 멈추기
          </button>
        )}
        {message && (
          <p aria-live="polite" className="text-[12.5px] text-muted">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}

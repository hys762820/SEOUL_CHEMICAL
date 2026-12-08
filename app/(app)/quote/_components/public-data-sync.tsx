"use client";

// 공공자료 받기 칸(아파트 K-apt · 기업 DART 가 함께 쓴다). 받아 두면 접수에서 번호만 넣어도 이름과 주소가 바로 나온다.
// [받기]를 누르면 남은 것이 없을 때까지 이어서 받는다(한 번에 약 40초씩, 1초에 1곳쯤).
// 막히면 1분마다 다시 시도하고, 풀리면 조금 더 천천히 이어 받는다. 창을 닫으면 멈추고, 다시 누르면 이어 받는다.

import { useRef, useState, type ReactNode } from "react";
import { buttonClass, primaryButtonClass } from "./fields";

export type DataProgress = { isSample: boolean; total: number; fetched: number; withPhone: number; lastFetchedAt: string | null };
type Result = DataProgress & { more: boolean; blocked: boolean; message: string };

/** 한 곳에 쓰는 시간(밀리초). 막히면 늘리고, 막힘 없이 끝난 묶음 뒤에는 조금 줄인다(서버의 범위와 같게) */
const GAP = { start: 1000, min: 1000, max: 3000 };
/** 막히면 쉬었다 다시 시도하는 간격(실측: 막힘은 1분~4분 반) */
const BLOCK_WAIT_MS = 60_000;

function when(iso: string | null): string {
  if (!iso) return "아직 없음";
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });
}

export function PublicDataSync<P extends DataProgress>({
  initial,
  endpoint,
  title,
  description,
  sampleNote,
  unit,
  firstLabel,
  extra,
}: {
  initial: P;
  /** 받기 라우트(POST, ?gap=) */
  endpoint: string;
  title: string;
  description: ReactNode;
  /** 키가 없을 때 안내 */
  sampleNote: string;
  /** 세는 말: 단지 · 회사 */
  unit: string;
  /** 처음 받을 때 단추 이름 */
  firstLabel: string;
  /** 현황 줄 뒤에 더 보여 줄 것(예: 상장사 진행) */
  extra?: (progress: P) => ReactNode;
}) {
  const [progress, setProgress] = useState<P>(initial);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const stop = useRef(false);

  async function run() {
    stop.current = false;
    setRunning(true);
    setMessage("받는 중입니다. 처음에는 전체 목록부터 받습니다.");
    try {
      let gap = GAP.start;
      for (;;) {
        const response = await fetch(`${endpoint}?gap=${gap}`, { method: "POST" });
        if (!response.ok) throw new Error(response.status === 401 ? "로그인이 필요합니다." : `서버 오류 ${response.status}`);
        const result = (await response.json()) as P & Result;
        setProgress(result);
        setMessage(result.message);
        if (!result.more || stop.current) break;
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
  const titleId = `${endpoint.replace(/\W+/g, "-")}-title`;

  return (
    <section className="mt-6 rounded-xl border border-line bg-white p-4 min-[560px]:p-5" aria-labelledby={titleId}>
      <h2 id={titleId} className="text-[15px] font-extrabold text-ink">
        {title}
      </h2>
      <p className="mt-1 text-[12.5px] text-muted">{description}</p>
      {progress.isSample && <p className="mt-2 rounded-md bg-[#fff7e0] px-3 py-2 text-[12.5px] text-[#7a5200]">{sampleNote}</p>}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] min-[720px]:grid-cols-4">
        <div>
          <dt className="text-faint">전체 {unit}</dt>
          <dd className="font-bold tabular-nums">{progress.total.toLocaleString()}곳</dd>
        </div>
        <div>
          <dt className="text-faint">받은 {unit}</dt>
          <dd className="font-bold tabular-nums">
            {progress.fetched.toLocaleString()}곳 ({percent}%)
          </dd>
        </div>
        <div>
          <dt className="text-faint">번호 있는 {unit}</dt>
          <dd className="font-bold tabular-nums">{progress.withPhone.toLocaleString()}곳</dd>
        </div>
        <div>
          <dt className="text-faint">마지막으로 받은 때</dt>
          <dd className="font-bold">{when(progress.lastFetchedAt)}</dd>
        </div>
        {extra?.(progress)}
      </dl>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#eef2f8]" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`받은 ${unit} 비율`}>
        <div className="h-full rounded-full bg-brand-sky transition-[width]" style={{ width: `${percent}%` }} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={primaryButtonClass} disabled={running} onClick={run}>
          {running ? "받는 중…" : progress.total === 0 ? firstLabel : progress.fetched < progress.total ? "이어 받기" : "다시 받기(30일 지난 자료만)"}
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

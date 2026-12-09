"use client";

// 공공자료 받기 칸(아파트 K-apt · 기업 DART 가 함께 쓴다). 받아 두면 접수에서 번호만 넣어도 이름과 주소가 바로 나온다.
// [받기]를 누르면 남은 것이 없을 때까지 이어서 받는다(한 번에 약 40초씩, 1초에 1곳쯤).
// 막히거나 오류가 나면 1분 뒤, 하루 한도에 걸리면 다음 날 0시 10분에 스스로 이어 받는다(키 문제만 멈춘다).
// 받는 동안은 화면이 꺼지지 않게 한다. 창을 닫으면 멈추고, 다시 누르면 이어 받는다.

import { useRef, useState, type ReactNode } from "react";
import { buttonClass, primaryButtonClass } from "./fields";
import { InfoTip } from "./info-tip";

export type DataProgress = { isSample: boolean; total: number; fetched: number; withPhone: number; lastFetchedAt: string | null };
type Result = DataProgress & { more: boolean; blocked: boolean; waitMs?: number; message: string };

/** 한 곳에 쓰는 시간(밀리초). 막히면 늘리고, 막힘 없이 끝난 묶음 뒤에는 조금 줄인다(서버의 범위와 같게) */
const GAP = { start: 1000, min: 1000, max: 3000 };
/** 막히면 쉬었다 다시 시도하는 간격(실측: 막힘은 1분~4분 반) */
const BLOCK_WAIT_MS = 60_000;

/** 기다리는 동안 [멈추기]를 누르면 바로 깬다(1초마다 확인) */
async function wait(ms: number, stopped: () => boolean) {
  const end = Date.now() + ms;
  while (Date.now() < end && !stopped()) await new Promise((resolve) => setTimeout(resolve, Math.min(1000, end - Date.now())));
}

function when(iso: string | null): string {
  if (!iso) return "아직 없음";
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });
}

export function PublicDataSync<P extends DataProgress>({
  initial,
  endpoint,
  title,
  description,
  info,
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
  /** (i)에 마우스를 올리면 뜨는 자세한 설명(한 줄씩) */
  info?: string[];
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
    // 받는 동안 화면 · 컴퓨터가 잠들지 않게(브라우저가 지원하면. 창이 보이는 동안만 걸리므로 다시 보이면 또 건다)
    let lock: { release: () => Promise<void> } | null = null;
    const keepAwake = async () => {
      try {
        if (document.visibilityState === "visible") lock = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
      } catch {
        lock = null;
      }
    };
    document.addEventListener("visibilitychange", keepAwake);
    await keepAwake();
    const stopped = () => stop.current;
    try {
      let gap = GAP.start;
      while (!stop.current) {
        let result: (P & Result) | null = null;
        try {
          const response = await fetch(`${endpoint}?gap=${gap}`, { method: "POST" });
          if (response.status === 401) {
            setMessage("로그인이 풀려 멈췄습니다. 다시 로그인한 뒤 누르면 이어 받습니다.");
            break;
          }
          if (!response.ok) throw new Error(`서버 오류 ${response.status}`);
          result = (await response.json()) as P & Result;
        } catch (error) {
          // 연결이 끊기거나 서버가 시간 안에 답하지 못해도 멈추지 않고 1분 뒤 다시 부른다
          setMessage(`응답을 받지 못해 1분 뒤 다시 시도합니다(${error instanceof Error ? error.message : "연결 실패"}).`);
          await wait(BLOCK_WAIT_MS, stopped);
          continue;
        }
        setProgress(result);
        setMessage(result.message);
        if (!result.more) break;
        if (result.blocked) gap = Math.min(GAP.max, Math.round(gap * 1.2));
        else if (!result.waitMs) gap = Math.max(GAP.min, Math.round(gap * 0.97));
        const pause = result.waitMs ?? (result.blocked ? BLOCK_WAIT_MS : 0);
        if (pause > 0) await wait(pause, stopped);
      }
      if (stop.current) setMessage((m) => `${m} · 멈췄습니다. 다시 누르면 이어 받습니다.`);
    } finally {
      document.removeEventListener("visibilitychange", keepAwake);
      await (lock as { release: () => Promise<void> } | null)?.release().catch(() => {});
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
      <p className="mt-1 text-[12.5px] text-muted">
        {description}
        {info && info.length > 0 && <InfoTip label={title} lines={info} />}
      </p>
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
            멈추기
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

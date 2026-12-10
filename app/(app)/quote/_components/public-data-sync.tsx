"use client";

// 공공자료 받기 칸(아파트 K-apt · 기업 DART 가 함께 쓴다). 받아 두면 접수에서 번호만 넣어도 이름과 주소가 바로 나온다.
// [받기]를 누르면 남은 것이 없을 때까지 이어서 받는다(한 번에 약 40초씩, 1초에 1곳쯤).
// 막히거나 오류가 나면 1분 뒤, 하루 한도에 걸리면 다음 날 0시 10분에 스스로 이어 받는다(키 문제만 멈춘다).
// 받는 동안은 화면이 꺼지지 않게 한다. 창을 닫으면 멈추고, 다시 누르면 이어 받는다.

import { useRef, useState, type ReactNode } from "react";
import { smallButtonClass, smallPrimaryButtonClass } from "./fields";
import { InfoPanel, InfoToggle, useInfoToggle } from "./info-tip";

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
  /** 한 줄 요약. (i) 설명 상자 맨 위에 나온다 */
  description: string;
  /** (i) 설명 상자에 이어서 나오는 자세한 설명(한 줄씩) */
  info?: string[];
  /** 키가 없을 때 안내 */
  sampleNote: string;
  /** 세는 말: 단지 · 회사 */
  unit: string;
  /** 처음 받을 때 단추 이름 */
  firstLabel: string;
  /** 아래 작은 현황 줄에 더 보여 줄 것(예: 상장사 진행) */
  extra?: (progress: P) => ReactNode;
}) {
  const [progress, setProgress] = useState<P>(initial);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const stop = useRef(false);
  const tip = useInfoToggle();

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

  // 한 블록 = 한 줄(2026-12-10 담당자 요청): [제목 (i)] [받은 수] [진행 막대] [%] [작은 현황] [버튼]. 좁으면 줄을 바꾼다
  return (
    <section className="rounded-xl border border-line bg-white px-4 py-2.5" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-0.5 min-[1100px]:w-[250px]">
          <h2 id={titleId} className="truncate text-[14px] font-extrabold text-ink">
            {title}
          </h2>
          <InfoToggle label={title} open={tip.open} controls={tip.id} onToggle={tip.toggle} />
        </div>
        <p className="text-[12.5px] whitespace-nowrap text-muted min-[1100px]:w-[170px]">
          받은 {unit} <b className="text-[14px] font-extrabold text-ink tabular-nums">{progress.fetched.toLocaleString()}</b>
          <span className="tabular-nums"> / {progress.total.toLocaleString()}곳</span>
        </p>
        <div className="flex min-w-[140px] flex-1 items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#eef2f8]" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`받은 ${unit} 비율`}>
            <div className="h-full rounded-full bg-brand-sky transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <b className="w-10 text-right text-[12.5px] font-bold text-ink tabular-nums">{percent}%</b>
        </div>
        <p className="flex flex-wrap gap-x-3 text-[12px] whitespace-nowrap text-faint min-[1100px]:w-[430px]">
          <span>
            번호 있는 {unit} <span className="font-semibold text-muted tabular-nums">{progress.withPhone.toLocaleString()}곳</span>
          </span>
          {extra?.(progress)}
          <span>
            마지막 <span className="font-semibold text-muted">{when(progress.lastFetchedAt)}</span>
          </span>
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {running && (
            <button type="button" className={smallButtonClass} onClick={() => (stop.current = true)}>
              멈추기
            </button>
          )}
          <button type="button" className={smallPrimaryButtonClass} disabled={running} onClick={run}>
            {running ? "받는 중…" : progress.total === 0 ? firstLabel : progress.fetched < progress.total ? "이어 받기" : "다시 받기"}
          </button>
        </div>
      </div>
      {/* (i)를 누르면 블록 안에 펼쳐지는 설명(2026-12-10 담당자 요청: 떠 있는 상자 대신) */}
      <InfoPanel id={tip.id} open={tip.open} lead={description} lines={info ?? []} onClose={tip.close} />
      {progress.isSample && <p className="mt-2 rounded-md bg-[#fff7e0] px-3 py-1.5 text-[12px] text-[#7a5200]">{sampleNote}</p>}
      {message && (
        <p aria-live="polite" className="mt-2 border-t border-line pt-2 text-[12px] text-muted">
          {message}
        </p>
      )}
    </section>
  );
}

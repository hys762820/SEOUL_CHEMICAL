"use client";

// 관리자 모드 [오늘 배송] · [내일 배송]: 기사님들이 어디쯤인지 지켜보는 화면 (배송 당일 사무실에 띄워 둔다). 내일은 보낸 노선·출발 예정을 미리 본다.
// 위 = 확인 필요 · 배송 중 · 출발 전 (명) · 끝난 노선 (개, 누르면 [배차 이력]). 가운데 = 기사 한 명에 한 줄 (먼저 출발하는 노선부터):
// 이름·상태 | 지금 노선(안 끝난 첫 노선)의 아파트 칸 → 다음 노선 | 지금 위치. 노선이 끝나면 [배차 이력]로 가고 다음 노선이 나온다.
// 줄을 누르면 아래에 곳마다 표 · 대신 입력. 오른쪽 = [기사님 알림] · [고객 문자] 탭 (2026-12-11, 섞지 않고 탭으로).
// 링크 만들기·카톡 복사·기사 바꾸기는 배차 화면 [확정 목록]에서만 한다. 여기는 지켜보기와 대신 입력만.
// 20초마다 새로 읽는다 (그때 못 보낸 다음 차례 문자 · 늦음 경고도 서버에서 확인).

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { DIALOG_OVERLAY } from "@/lib/shared/dialog-style";
import { createClient } from "@supabase/supabase-js";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";
import { OFFICE_CHANNEL, OFFICE_EVENT } from "../_lib/office-channel";
import { ackPlaceCheck, loadOffice, makeDayLink, officeFinishAll, officePress, officeRemoveStop } from "../link-actions";
import { distText } from "../_lib/place-check";
import { hhmm, isCancelled } from "../_lib/driver-core";
import { driverLinkBase, driverPath, linkMessage, MSG_KIND_LABEL, type OfficeLinkView, type OfficeState } from "../_lib/driver-view";

import { boardLine, messageState, messageTo, MSG_STATE_LABEL, type BoardLine, type Dot, type MsgState } from "../_lib/driver-board";
import { PhotoButton } from "./photo-viewer";
import { badge, btn } from "./ui";

/** 기사 구분 색 (빨강 · 분홍은 '문제'로 보여서 뺌) */
const DRIVER_COLORS = ["#1971c2", "#2f9e44", "#7048e8", "#0c8599", "#f08c00", "#5c940d", "#3b5bdb", "#862e9c"];

const POLL_MS = 20_000;
/** 순번 → ①②… */
const circled = (n: number) => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`);
const t = (ms: number | null | undefined) => (ms == null ? "-" : hhmm(ms));
const ACK_KEY = "delivery-alert-ack";

/** red 늦음·못 내림·⚠ 알림·보낸 뒤 바뀜 · yellow 확인 필요·시간 지남·자동 완료 · moving 배송 중 · before 출발 전 · done 끝남 */
type Level = "red" | "yellow" | "moving" | "before" | "done";
const LEVEL_STYLE: Record<Level, { card: string; bar: string; tag: string; tagCls: string }> = {
  red: { card: "border-red-200 bg-red-50", bar: "bg-red-700", tag: "문제", tagCls: "bg-red-700 text-white" },
  yellow: { card: "border-[#f5d48a] bg-[#fff8e6]", bar: "bg-[#e0a100]", tag: "확인 필요", tagCls: "bg-[#f5d48a] text-[#5c3d00]" },
  moving: { card: "border-line bg-white", bar: "bg-[#1f7ae0]", tag: "배송 중", tagCls: "bg-[#e7f0fd] text-[#1f5fbf]" },
  before: { card: "border-line bg-white", bar: "bg-[#c5ccd6]", tag: "출발 전", tagCls: "bg-line-soft text-muted" },
  done: { card: "border-line bg-canvas", bar: "bg-[#2f9e44]", tag: "끝남", tagCls: "bg-[#e6f6ec] text-[#1e7a3c]" },
};

const STATUS: Record<OfficeLinkView["stops"][number]["status"], { label: string; cls: string }> = {
  pending: { label: "대기", cls: badge.neutral },
  arrived: { label: "도착", cls: badge.info },
  done: { label: "완료", cls: badge.ok },
  failed: { label: "못 내림", cls: badge.blocked },
};

type Group = {
  key: string;
  truckId: string | null;
  name: string;
  ton: number;
  phone: string | null;
  /** 그날 노선 (출발 예정 순) */
  trips: OfficeLinkView[];
  /** 지금 노선: 안 끝난 첫 노선, 다 끝났으면 마지막 */
  cur: OfficeLinkView;
  curIndex: number;
  line: BoardLine;
  /** 운행마다 (trips 와 같은 순서) */
  lines: BoardLine[];
  level: Level;
  warn: number;
  changed: boolean;
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function TodayBoard({
  date,
  dayWord,
  title,
  topNote,
  changedOf,
  onShowDone,
  sample = false,
}: {
  /** [임시] 관리자 모드 [샘플] 칸: 🎲 샘플 시험 기사만 */
  sample?: boolean;
  date: string;
  /** "오늘" / "내일" */
  dayWord: string;
  /** 제목 자리 (관리자 모드 · 탭) */
  title: React.ReactNode;
  /** 맨 위 안내 (확정했는데 아직 링크 안 만든 노선). 링크 목록을 받아 그린다 */
  topNote?: (links: OfficeLinkView[]) => React.ReactNode;
  /** 보낸 뒤 배차에서 바뀐 링크면 true */
  changedOf?: (l: OfficeLinkView, links: OfficeLinkView[]) => boolean;
  /** 끝난 노선은 [배차 이력] 탭에서 본다 */
  onShowDone: () => void;
}) {
  const [state, setState] = useState<OfficeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [acked, setAcked] = useState<number[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(window.localStorage.getItem(ACK_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const [notiOn, setNotiOn] = useState(false);
  // 기사마다 가야 할 곳을 처음부터 다 펼쳐 둔다. 접은 기사만 기억
  const [closedKeys, setClosedKeys] = useState<string[]>([]);
  const [alertWho, setAlertWho] = useState("");
  // 오른쪽 칸 탭 · 펼친 고객 문자
  const [sideTab, setSideTab] = useState<"alerts" | "sms">("alerts");
  const [openMsg, setOpenMsg] = useState<number | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const lastSeen = useRef<number | null>(null);
  const audio = useRef<AudioContext | null>(null);

  const beep = (warn: boolean) => {
    const a = audio.current;
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = warn ? 880 : 660;
    g.gain.value = 0.08;
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + (warn ? 0.35 : 0.15));
  };

  const reload = useCallback(async () => {
    const r = await loadOffice(date, sample).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "읽지 못했습니다" }));
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    setState(r.state);
    // 새 ⚠ 알림만 PC 알림창 + 소리 (처음 읽을 때는 안 울림)
    const maxId = r.state.alerts.reduce((m, a) => Math.max(m, a.id), 0);
    if (lastSeen.current == null || maxId < lastSeen.current) {
      lastSeen.current = maxId;
      return;
    }
    const fresh = r.state.alerts.filter((a) => a.id > lastSeen.current!).reverse();
    lastSeen.current = maxId;
    for (const a of fresh.filter((x) => x.level === "warn").slice(-3)) {
      beep(true);
      if ("Notification" in window && Notification.permission === "granted")
        new Notification("확인 필요", { body: `${t(a.at)}  ${a.text}`, tag: `a${a.id}`, requireInteraction: true });
    }
  }, [date, sample]);

  // 기사님이 버튼을 누르면 서버가 '바뀜' 신호를 보낸다 (Supabase 실시간, 날짜만). 받으면 바로 새로 읽는다 (2초에 한 번까지).
  // 신호가 끊겨도 아래 20초마다 읽기는 그대로라 놓치지 않는다
  useEffect(() => {
    const sb = createClient(getSupabaseUrl(), getSupabasePublishableKey(), { auth: { persistSession: false } });
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ch = sb
      .channel(OFFICE_CHANNEL)
      .on("broadcast", { event: OFFICE_EVENT }, (m) => {
        if ((m.payload as { date?: string } | undefined)?.date !== date) return;
        clearTimeout(timer);
        timer = setTimeout(
          () => {
            last = Date.now();
            void reload();
          },
          Math.max(300, 2000 - (Date.now() - last)),
        );
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      void sb.removeChannel(ch);
    };
  }, [date, reload]);

  useEffect(() => {
    lastSeen.current = null;
    const tickLoad = () => {
      if (document.visibilityState === "visible") void reload();
    };
    tickLoad();
    const id = setInterval(tickLoad, POLL_MS);
    document.addEventListener("visibilitychange", tickLoad);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tickLoad);
    };
  }, [reload]);

  async function enableNoti() {
    if ("Notification" in window) await Notification.requestPermission();
    audio.current ??= new AudioContext();
    await audio.current.resume();
    beep(false);
    setNotiOn("Notification" in window && Notification.permission === "granted");
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      await reload();
    }
  }

  const links = state?.links ?? [];
  const now = state?.now ?? 0;
  const warnOpen = (state?.alerts ?? []).filter((a) => a.level === "warn" && !acked.includes(a.id));
  // 기사님 알림: 빠른 시각이 위, 새 알림은 아래에 붙는다. 새 알림이 오면 맨 아래(가장 최근)로 내려 둔다
  const alertBox = useRef<HTMLDivElement>(null);
  const alertCount = state?.alerts.length ?? 0;
  // 고객 문자 (기사 링크 문자는 뺀다). 최근이 위. 못 보낸 것은 탭 옆 빨간 숫자
  const smsList = (state?.messages ?? []).filter((m) => m.kind !== "link").sort((x, y) => y.at - x.at || y.id - x.id);
  const smsFail = smsList.filter((m) => messageState(m) === "fail").length;
  useEffect(() => {
    const box = alertBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [alertCount]);

  // 기사 한 명에 한 줄. 지금 노선(안 끝난 첫 노선)만 보이고, 끝난 노선은 [배차 이력]로 간다
  const all: Group[] = [];
  for (const l of links) {
    const key = l.truckId ?? l.driver;
    const g = all.find((x) => x.key === key);
    if (g) g.trips.push(l);
    else all.push({ key, truckId: l.truckId, name: l.driver, ton: l.ton, phone: l.driverPhone, trips: [l] } as Group);
  }
  for (const g of all) {
    g.trips.sort((a, b) => a.plannedStart - b.plannedStart);
    const i = g.trips.findIndex((l) => !l.allDone);
    g.curIndex = i < 0 ? g.trips.length - 1 : i;
    g.cur = g.trips[g.curIndex];
    g.line = boardLine(g.cur, now, g.curIndex === g.trips.length - 1);
    g.lines = g.trips.map((l, i) => (l === g.cur ? g.line : boardLine(l, now, i === g.trips.length - 1)));
    const tokens = new Set(g.trips.map((l) => l.token));
    g.warn = warnOpen.filter((a) => tokens.has(a.token)).length;
    g.changed = g.trips.some((l) => changedOf?.(l, links));
    const k = g.line.status.kind;
    g.level =
      i < 0
        ? "done"
        : g.warn > 0 || g.changed || k === "late" || k === "fail"
          ? "red"
          : k === "check" || k === "overdue" || k === "auto"
            ? "yellow"
            : g.cur.departedAt != null
              ? "moving"
              : "before";
  }
  // 먼저 출발하는(한) 노선부터
  const startOf = (g: Group) => g.cur.departedAt ?? g.cur.plannedStart;
  // 오른쪽 칸 [모든 기사 ▾]: 고른 기사님의 운행 기록만
  const whoHas = (token: string) => !alertWho || !!all.find((g) => g.key === alertWho)?.trips.some((l) => l.token === token);
  const groups = all.filter((g) => g.level !== "done").sort((a, b) => startOf(a) - startOf(b) || a.name.localeCompare(b.name));
  const doneTrips = all.flatMap((g) => g.trips.flatMap((l, i) => (l.allDone ? [`${g.name} ${i + 1}번째 운행`] : [])));
  const count = (lv: Level) => groups.filter((g) => g.level === lv).length;

  // 기사님이 순서를 바꾼 알림 ('○○ 기사님 배차가 수정됐습니다'): 위에 따로 띠로, [확인]까지 남는다
  const changedByDriver = warnOpen.filter((a) => a.text.includes("배차가 수정됐습니다"));
  const ackIds = (ids: number[]) => {
    const next = [...acked, ...ids].slice(-300);
    setAcked(next);
    window.localStorage.setItem(ACK_KEY, JSON.stringify(next));
  };

  const ack = (g: Group) => {
    const tokens = new Set(g.trips.map((l) => l.token));
    const ids = warnOpen.filter((a) => tokens.has(a.token)).map((a) => a.id);
    const next = [...acked, ...ids].slice(-300);
    setAcked(next);
    window.localStorage.setItem(ACK_KEY, JSON.stringify(next));
  };

  function press(l: OfficeLinkView, seq: number, type: "arrive" | "leave" | "fail", apt: string) {
    const label = { arrive: "도착", leave: "출발", fail: "못 내림" }[type];
    let reason: string | null = null;
    if (type === "fail") {
      reason = window.prompt(`${apt} 못 내린 이유`);
      if (reason === null) return;
    } else if (!window.confirm(`${apt}: 전화로 확인한 대로 [${label}] 처리할까요?`)) return;
    void run(async () => {
      const r = await officePress(l.token, type, seq, reason);
      if (!r.ok) setNotice(r.error);
    });
  }

  /** [빼기]: 일정이 바뀐 곳. 기사님 화면과 모든 기록에서 지우고(처음부터 없던 것처럼), 그곳은 배차 대기 목록으로 돌아간다 */
  function cancelStop(l: OfficeLinkView, seq: number, apt: string) {
    if (
      !window.confirm(
        `${apt}을(를) 이 운행에서 뺄까요?\n\n기사님 화면에서 바로 사라지고, 배차 이력·알림 등 이 곳 기록도 남지 않습니다.\n이 곳은 배차 대기 목록으로 돌아가 다른 날 다시 배차할 수 있습니다.\n\n이미 실은 물건은 창고로 되돌려야 하는지 따로 챙겨 주세요.`,
      )
    )
      return;
    void run(async () => {
      const r = await officeRemoveStop(l.token, seq);
      if (!r.ok) setNotice(r.error);
      else setNotice(r.notice ?? `${apt}: 뺐습니다. 배차 대기 목록으로 돌아갔습니다.`);
    });
  }

  /** 시간이 지났는데 기록이 없는 노선: 남은 곳을 모두 끝남으로 */
  function finishAll(l: OfficeLinkView) {
    const left = l.stops.filter((s) => s.status !== "done" && s.status !== "failed").length;
    if (!window.confirm(`${l.driver} 운행의 남은 ${left}곳을 모두 끝남으로 처리할까요?\n\n기사님이 버튼을 깜빡한 경우에 씁니다. 아파트 담당자 문자는 보내지 않습니다.`)) return;
    void run(async () => {
      const r = await officeFinishAll(l.token);
      setNotice(r.ok ? "끝남으로 처리함" : r.error);
    });
  }

  /** 기사 하루 링크 다시 복사 (잃어버렸다고 할 때) */
  /** [기사 화면 보기]: 기사님이 실제로 받는 하루 링크로 연다 (오늘 일정 · 운행 여러 개 그대로). 못 만들면 이 운행 링크 */
  async function previewDay(g: Group) {
    const r = g.truckId ? await makeDayLink(date, g.truckId).catch(() => null) : null;
    setPreview(driverPath(r && r.ok ? r.token : g.cur.token));
  }

  async function copyDayLink(g: Group) {
    if (!g.truckId) return setNotice("기사 정보가 없습니다");
    const r = await makeDayLink(date, g.truckId);
    if (!r.ok) return setNotice(r.error);
    const url = `${driverLinkBase(window.location.origin)}${driverPath(r.token)}`;
    const ok = await copyText(linkMessage({ company: state?.company ?? "", driver: g.name, url, deliveryDate: date, today: state?.today ?? date }));
    setNotice(ok ? "링크 복사됨 · 카톡에 붙여 넣기" : "복사 실패");
  }

  const toggle = (key: string) => {
    setClosedKeys((x) => (x.includes(key) ? x.filter((k) => k !== key) : [...x, key]));
    setNotice(null);
  };
  const isOpen = (key: string) => !closedKeys.includes(key);
  const warnCount = count("red") + count("yellow");

  return (
    <section className="flex h-[calc(100dvh-112px)] min-h-[480px] flex-col overflow-hidden rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="m-0 text-card font-bold text-ink">{title}</h2>
        <span className="ml-auto flex items-center gap-2">
          {/* 20초마다 저절로 새로 읽는다. 시각(↻)을 누르면 바로 */}
          {state && (
            <button type="button" onClick={() => void reload()} className="cursor-pointer rounded px-1.5 py-0.5 text-body text-muted hover:bg-canvas hover:text-ink" title="20초마다 저절로 새로 읽습니다. 누르면 지금 바로">
              {t(state.now)} 기준 ↻
            </button>
          )}
          <button type="button" className={btn.secondary} onClick={() => void enableNoti()}>
            {notiOn ? "PC 알림 켜짐" : "PC 알림 켜기"}
          </button>
        </span>
      </div>

      {state && all.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { label: "확인 필요", n: warnCount, unit: "명", cls: warnCount ? "border-red-200 bg-red-50 text-red-700" : "border-line bg-canvas text-muted" },
              { label: "배송 중", n: groups.filter((g) => g.cur.departedAt != null).length, unit: "명", cls: "border-line bg-canvas text-[#1f5fbf]" },
              { label: "출발 전", n: groups.filter((g) => g.cur.departedAt == null).length, unit: "명", cls: "border-line bg-canvas text-ink" },
            ] as const
          ).map((c) => (
            <div key={c.label} className={`flex items-baseline gap-2 rounded-card border px-4 py-2 ${c.cls}`}>
              <span className="text-body font-semibold">{c.label}</span>
              <b className="ml-auto text-num tabular-nums">{c.n}</b>
              <span className="text-body">{c.unit}</span>
            </div>
          ))}
          <button type="button" onClick={onShowDone} className="flex cursor-pointer items-baseline gap-2 rounded-card border border-line bg-canvas px-4 py-2 text-left text-[#1e7a3c] hover:border-brand-sky" title="끝난 운행은 [배차 이력] 탭에 있습니다">
            <span className="text-body font-semibold">끝난 운행 →</span>
            <b className="ml-auto text-num tabular-nums">{doneTrips.length}</b>
            <span className="text-body">개</span>
          </button>
        </div>
      )}
      {error && (
        <p className={`mb-3 ${NOTICE_ERROR}`}>
          <WarnIcon />
          <span>{error}</span>
        </p>
      )}
      {/* 도착 위치가 주소와 먼 곳: 화면 가운데 빨간 알림. [확인]을 눌러야 사라진다 (DB 에 남아 다른 컴퓨터에서도 같음) */}
      {(state?.placeAlerts.length ?? 0) > 0 && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="alertdialog" aria-modal="true" aria-labelledby="place-title">
          <div className="w-full max-w-[520px] rounded-2xl border-4 border-red-700 bg-white p-6 shadow-2xl">
            <h2 id="place-title" className="m-0 flex items-center gap-2 text-card font-bold text-red-700">
              도착 위치가 주소와 다릅니다
            </h2>
            <ul className="mt-4 mb-0 max-h-[50vh] list-none space-y-2 overflow-auto p-0">
              {state!.placeAlerts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 rounded-xl bg-red-50 px-4 py-3">
                  <div className="min-w-0 flex-1 text-body text-[#7f1d1d]">
                    <p className="m-0">
                      <b className="text-card">{a.driver}</b> 기사님 · <b>{a.apt}</b>
                    </p>
                    <p className="m-0 mt-0.5">
                      {t(a.at)} 도착 누름 · 주소와 <b>{distText(a.distM)}</b> 떨어짐 <span className="text-body opacity-80">(기준 {distText(a.limitM).replace("약 ", "")})</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`${btn.primary} shrink-0`}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const r = await ackPlaceCheck(a.id);
                        if (!r.ok) setNotice(r.error);
                      })
                    }
                  >
                    확인
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 mb-0 text-sub text-muted">기사님께 전화로 실제 위치를 확인하세요. 주소가 틀렸으면 이력관리에서 고쳐 주세요.</p>
          </div>
        </div>
      )}
      {changedByDriver.length > 0 && (
        <div className="mb-3 rounded-lg border-2 border-[#f5b48a] bg-[#fff4ed] px-4 py-2.5 text-body" role="alert">
          {changedByDriver.map((a) => (
            <p key={a.id} className="m-0 flex flex-wrap items-center gap-2 py-0.5">
              <b className="text-[#9a3412]">{t(a.at)}</b>
              <span className={a.text.includes("약속 놓칠 수 있음") ? "font-bold text-red-700" : "font-semibold text-ink"}>{a.text}</span>
              <button type="button" className={`${btn.small} ml-auto`} onClick={() => ackIds([a.id])}>
                확인
              </button>
            </p>
          ))}
        </div>
      )}
      {state && topNote?.(links)}

      {!state && !error && <p className="py-10 text-center text-body text-muted">불러오는 중…</p>}
      {state && !all.length && (
        <div className="pt-[22vh] pb-14 text-center">
          <p className="text-card font-bold text-ink">배차 없음</p>
          <p className="mt-1 text-body text-muted">{dayWord} 기사님께 보낸 운행이 없습니다.</p>
        </div>
      )}

      {state && all.length > 0 && (
        <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:grid-rows-[minmax(0,1fr)]">
          {/* 기사 한 명에 한 줄 (누르면 아래로 펼침) */}
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto pr-1">
            {groups.map((g) => (
              <DriverRow
                key={g.key}
                g={g}
                color={DRIVER_COLORS[all.indexOf(g) % DRIVER_COLORS.length]}
                open={isOpen(g.key)}
                busy={busy}
                notice={isOpen(g.key) ? notice : null}
                onToggle={() => toggle(g.key)}
                onAck={() => ack(g)}
                onPress={press}
                onCancel={cancelStop}
                onFinishAll={finishAll}
                onCopyLink={() => void copyDayLink(g)}
                onPreview={() => void previewDay(g)}
              />
            ))}
            {!groups.length && <p className="py-10 text-center text-body font-semibold text-[#1e7a3c]">{dayWord} 운행이 모두 끝났습니다.</p>}
            {doneTrips.length > 0 && (
              <p className="m-0 flex min-h-10 flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-4 py-2 text-sub text-muted">
                ✓ 끝난 운행 {doneTrips.length}개 ({doneTrips.join(" · ")})
                <button type="button" className={`${btn.small} ml-auto`} onClick={onShowDone}>
                  배송 완료에서 보기
                </button>
              </p>
            )}
          </div>

          {/* 오른쪽 칸: [기사님 알림] · [고객 문자] 탭 (섞으면 보기 어려워 탭으로, 2026-12-11) */}
          <div className="flex min-h-0 flex-col gap-3">
            <div className="flex min-h-0 flex-1 flex-col rounded-card border border-line p-3">
              <div className="mb-2 flex items-center gap-1 border-b border-line" role="tablist" aria-label="알림 · 문자">
                {(
                  [
                    ["alerts", "기사님 알림", warnOpen.length, badge.blocked],
                    ["sms", "고객 문자", smsFail, badge.blocked],
                  ] as const
                ).map(([id, label, n, cls]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={sideTab === id}
                    onClick={() => setSideTab(id)}
                    className={`-mb-px flex cursor-pointer items-center gap-1.5 border-b-2 px-2 py-1.5 text-body font-bold ${sideTab === id ? "border-brand-navy text-ink" : "border-transparent text-muted hover:text-brand-navy"}`}
                    title={id === "sms" ? "빨간 숫자 = 못 보낸 문자" : undefined}
                  >
                    {label}
                    {n > 0 && <span className={cls}>{n}</span>}
                  </button>
                ))}
                {all.length > 1 && (
                  <select className="mb-1 ml-auto max-w-[140px] rounded-md border border-line bg-white px-2 py-0.5 text-body font-normal" value={alertWho} onChange={(e) => setAlertWho(e.target.value)} aria-label="기사별">
                    <option value="">모든 기사</option>
                    {all.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {sideTab === "alerts" ? (
              <div ref={alertBox} className="min-h-0 flex-1 overflow-y-auto">
                {state.alerts
                  .filter((a) => whoHas(a.token))
                  .sort((x, y) => x.at - y.at || x.id - y.id)
                  .map((a) => {
                  const on = a.level === "warn" && !acked.includes(a.id);
                  const who = links.find((l) => l.token === a.token)?.driver;
                  return (
                    <div key={a.id} className={`border-b border-dashed border-line-soft py-1.5 text-body ${on ? "font-semibold text-red-700" : "text-ink"}`}>
                      <b className="mr-1.5 tabular-nums text-brand-navy">{t(a.at)}</b>
                      {/* 알림 글이 이미 기사 이름으로 시작하면 이름을 또 붙이지 않는다 ('김OO 김OO 출발' 방지) */}
                      {who && !a.text.startsWith(who) && <span className="mr-1 text-muted">{who}</span>}
                      {a.text}
                    </div>
                  );
                })}
                {!state.alerts.length && <p className="py-4 text-center text-sub text-muted">아직 알림이 없습니다. 기사님이 출발·도착·완료를 누르면 여기에 뜹니다.</p>}
              </div>
              ) : (
              // 고객 문자: 최근이 위. 줄을 누르면 번호 끝자리 · 기사 · 문자 전체
              <div className="min-h-0 flex-1 overflow-y-auto">
                {smsList
                  .filter((m) => whoHas(m.token))
                  .map((m) => {
                    const st = messageState(m);
                    const to = messageTo(m.toLabel);
                    const open = openMsg === m.id;
                    const who = links.find((l) => l.token === m.token)?.driver;
                    return (
                      <div key={m.id} className="border-b border-line-soft">
                        <button type="button" className="flex w-full cursor-pointer items-baseline gap-2 py-1.5 text-left text-sub hover:bg-canvas" onClick={() => setOpenMsg(open ? null : m.id)} aria-expanded={open}>
                          <b className="tabular-nums text-brand-navy">{t(m.at)}</b>
                          <span className="min-w-0 flex-1 truncate">
                            <span className="font-semibold text-ink">{to.apt}</span>
                            <span className="text-muted"> · {MSG_KIND_LABEL[m.kind]}</span>
                          </span>
                          <span className={`flex-none ${MSG_STATE_CLS[st]}`}>{MSG_STATE_LABEL[st]}</span>
                        </button>
                        {open && (
                          <div className="mb-2 rounded-md bg-canvas px-2.5 py-2 text-sub leading-relaxed text-ink">
                            <div>
                              <b>받는 번호</b> {to.tail ? `끝자리 ${to.tail}` : "없음"}
                              {who && <span className="text-muted"> · {who}</span>}
                            </div>
                            {(st === "fail" || st === "nonum") && m.result && (
                              <div className="text-red-700">
                                <b>사유</b> {m.result}
                              </div>
                            )}
                            <div className="whitespace-pre-line">
                              <b>내용</b> {m.text}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                {!smsList.length && <p className="py-4 text-center text-sub text-muted">아직 보낸 고객 문자가 없습니다. 기사님이 창고나 앞 곳에서 출발하면 여기에 뜹니다.</p>}
              </div>
              )}
            </div>
          </div>
        </div>
      )}
      {preview && <PhonePreview path={preview} onClose={() => setPreview(null)} />}
    </section>
  );
}

const CHIP: Record<Dot, string> = {
  done: "border-[#b7e4c7] bg-[#e6f6ec] text-[#1e7a3c]",
  here: "border-[#1f7ae0] bg-[#1f7ae0] text-white",
  moving: "border-[#1f7ae0] bg-white text-[#1f7ae0] ring-2 ring-[#1f7ae0]/25",
  left: "border-line bg-white text-ink",
  failed: "border-red-200 bg-red-50 text-red-700",
  skipped: "border-line bg-canvas text-faint line-through",
};
/** 고객 문자 상태 표시 */
const MSG_STATE_CLS: Record<MsgState, string> = {
  sent: "rounded bg-[#e6f6ec] px-1.5 py-0.5 text-sub font-bold text-[#1e7a3c]",
  mock: "rounded bg-line-soft px-1.5 py-0.5 text-sub font-bold text-muted",
  fail: "rounded bg-red-50 px-1.5 py-0.5 text-sub font-bold text-red-700",
  optout: "rounded bg-[#fff4db] px-1.5 py-0.5 text-sub font-bold text-[#8a5a00]",
  nonum: "rounded bg-line-soft px-1.5 py-0.5 text-sub font-bold text-muted",
};
const CHIP_TAG: Record<Dot, string> = { done: "✓", here: "도착", moving: "가는 중", left: "", failed: "못 내림", skipped: "빠짐" };

/** 기사 한 줄: 이름·상태 | 1노선 아파트 칸 → 창고 → 2노선 … | 지금 위치. 누르면 아래에 곳마다 표 */
function DriverRow({
  g,
  color,
  open,
  busy,
  notice,
  onToggle,
  onAck,
  onPress,
  onCancel,
  onFinishAll,
  onCopyLink,
  onPreview,
}: {
  g: Group;
  /** 기사 색 (배차 결과 지도와 같은 차례) */
  color: string;
  open: boolean;
  busy: boolean;
  notice: string | null;
  onToggle: () => void;
  onAck: () => void;
  onPress: (l: OfficeLinkView, seq: number, type: "arrive" | "leave" | "fail", apt: string) => void;
  onCancel: (l: OfficeLinkView, seq: number, apt: string) => void;
  onFinishAll: (l: OfficeLinkView) => void;
  onCopyLink: () => void;
  onPreview: () => void;
}) {
  const st = LEVEL_STYLE[g.level];
  const multi = g.trips.length > 1;
  const last = g.trips[g.trips.length - 1];
  // 처음엔 지금 하는 운행만, [전체 운행 보기]를 누르면 그날 운행 모두
  const [allTrips, setAllTrips] = useState(false);
  const problem = g.level === "red" || g.level === "yellow" ? (g.changed ? "보낸 뒤 운행 바뀜" : g.line.status.kind !== "ok" ? g.line.status.text : `알림 ${g.warn}건`) : null;
  // 문제 있는 기사는 테두리를 굵게 (빨강 · 노랑)
  const frame = g.level === "red" ? "border-2 border-red-700" : g.level === "yellow" ? "border-2 border-[#e0a100]" : "border border-line";
  return (
    <div className={`shrink-0 rounded-xl bg-white shadow-sm ${frame}`} style={{ borderLeft: `5px solid ${color}` }}>
      {/* 머리줄 한 줄: 이름 · 톤 · 상태 | 출발 → 복귀 (접으면 갈 곳) | 지금 어디 */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1.5 rounded-t-xl px-4 py-3 hover:bg-canvas"
      >
        <span className="flex items-center gap-2">
          <span className="text-faint">{open ? "▾" : "▸"}</span>
          <span className="size-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
          <b className="text-card text-ink">{g.name}</b>
          <span className="text-body text-muted">
            {g.ton}톤 · {g.line.done}/{g.line.total}곳
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-body font-bold ${st.tagCls}`}>{st.tag}</span>
        </span>
        {/* 출발 · 복귀 시각 (한 번만) + 출발했으면 지금 어디 */}
        <span className="text-body font-semibold text-ink tabular-nums">
          {/* 운행 몇 번째인지: 시각과 떨어진 작은 칸 */}
          {multi && (
            <span className="mr-2.5 inline-block rounded-md border border-line bg-canvas px-2 py-0.5 align-middle text-body font-bold text-muted">
              운행 {g.curIndex + 1}/{g.trips.length}
            </span>
          )}
          {hhmm(g.cur.departedAt ?? g.cur.plannedStart)} {g.cur.departedAt ? "출발" : "출발 예정"} → {hhmm(last.endAt)}{" "}
          {/* 마지막 운행 끝 = 퇴근 (창고로 안 돌아옴) */}
          {g.level === "done" ? "끝" : "끝 예정"}
          {g.line.where && g.line.status.kind !== "overdue" && <span className="font-normal text-muted"> · {g.line.where}</span>}
        </span>
        {/* 접었을 때만 갈 곳 (펼치면 아래 표에 있음) */}
        {!open && (
          <span className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-hidden">
            {g.line.dots.map((d, i) => (
              <span key={i} title={d.apt} className={`inline-flex max-w-[180px] min-w-[60px] shrink items-center gap-1 rounded-md border px-2 py-0.5 text-body font-semibold whitespace-nowrap ${CHIP[d.kind]}`}>
                <span className="shrink-0 tabular-nums">{i + 1}</span>
                <span className="truncate">{d.apt}</span>
                {CHIP_TAG[d.kind] && <span className="shrink-0 text-body">{CHIP_TAG[d.kind]}</span>}
              </span>
            ))}
          </span>
        )}
        {/* 문제 있을 때만 오른쪽 빨간 글자 */}
        {problem && (
          <span className="ml-auto min-w-0 truncate text-right text-body font-bold text-red-700" title={g.line.status.kind === "overdue" ? g.line.where : undefined}>
            {g.line.status.kind === "overdue" ? g.line.where : problem}
          </span>
        )}
      </div>

      {open && (
        <div className="border-t border-line-soft px-4 pt-2.5 pb-3">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-body">
            {g.phone && <span className="font-semibold text-ink tabular-nums">{g.phone}</span>}
            {!g.cur.hasPhone && <span className="text-body text-[#8a5a00]">휴대폰 없음 · 확인 없이 열리는 링크</span>}
            {g.changed && (
              <span className="font-semibold text-red-700">
                보낸 뒤 운행이 바뀜 · {g.cur.departedAt ? "바뀐 곳만 [⋯] → [빼기]" : "배차 화면 [확정 목록]에서 [기사님 화면 업데이트]"}
              </span>
            )}
            {notice && <span className="font-semibold text-brand-navy">{notice}</span>}
            <span className="ml-auto flex items-center gap-1.5">
              {g.warn > 0 && (
                <button type="button" className={btn.small} onClick={onAck}>
                  알림 확인함
                </button>
              )}
              {g.line.status.kind === "overdue" && (
                <button type="button" className={btn.small} disabled={busy} onClick={() => onFinishAll(g.cur)}>
                  다 끝남으로 처리
                </button>
              )}
              <button type="button" className={btn.small} onClick={onCopyLink}>
                링크 다시 복사
              </button>
              <button type="button" className={btn.small} onClick={onPreview}>
                기사 화면 보기
              </button>
            </span>
          </div>
          {/* 지금 운행만 (누르면 그날 운행 모두 · 끝난 운행은 흐리게) */}
          {g.trips.map((l, i) => (allTrips || i === g.curIndex) && (
            <div key={l.token} className={l.allDone ? "opacity-60" : ""}>
              <StopsTable
                title={
                  // 운행이 하나면 '운행 · 운행 중' 대신 '운행 중'
                  !multi && !l.allDone && i === g.curIndex && l.departedAt
                    ? "운행 중"
                    : `${multi ? `${i + 1}번째 운행` : "운행"}${l.allDone ? " ✓ 끝" : i === g.curIndex ? (l.departedAt ? " · 운행 중" : "") : ""}`
                }
                now={i === g.curIndex && !l.allDone}
                color={color}
                l={l}
                line={g.lines[i]}
                busy={busy}
                onPress={onPress}
                onCancel={onCancel}
              />
            </div>
          ))}
          {multi && (
            <button
              type="button"
              onClick={() => setAllTrips((x) => !x)}
              className="mt-1 w-full cursor-pointer rounded-md border border-dashed border-line py-2 text-body font-semibold text-muted hover:bg-canvas hover:text-ink"
            >
              {allTrips ? "▴ 지금 운행만 보기" : `▾ 전체 운행 보기 (${g.trips.length}개)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** [⋯] 대신 입력: 누르면 도착 · 출발 · 못 내림 · 빼기 (평소에는 버튼 하나) */
function RowMenu({ disabled, items }: { disabled: boolean; items: { label: string; danger?: boolean; title?: string; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest("[data-row-menu]") && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <span className="relative" data-row-menu>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="대신 입력"
        title="기사님이 버튼을 깜빡했을 때 전화로 확인하고 대신 누르세요"
        className="cursor-pointer rounded-md border border-line bg-white px-2.5 py-0.5 text-card leading-none font-bold text-muted hover:bg-canvas disabled:opacity-40"
      >
        ⋯
      </button>
      {open && (
        <span className="absolute top-full right-0 z-20 mt-1 flex min-w-[150px] flex-col rounded-lg border border-line bg-white p-1 shadow-lg">
          <span className="px-2.5 py-1 text-sub text-muted">대신 입력</span>
          {items.map((x) => (
            <button
              key={x.label}
              type="button"
              title={x.title}
              onClick={() => (setOpen(false), x.onClick())}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-left text-body font-semibold hover:bg-canvas ${x.danger ? "text-red-700" : "text-ink"}`}
            >
              {x.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

function StopsTable({
  title,
  now,
  color,
  l,
  line,
  busy,
  onPress,
  onCancel,
}: {
  title: string;
  /** 지금 하는 운행 */
  now: boolean;
  color: string;
  l: OfficeLinkView;
  line: BoardLine;
  busy: boolean;
  onPress: (l: OfficeLinkView, seq: number, type: "arrive" | "leave" | "fail", apt: string) => void;
  onCancel: (l: OfficeLinkView, seq: number, apt: string) => void;
}) {
  const th = "border-b border-line px-2 py-1.5 font-semibold";
  return (
    <div className="mb-3 last:mb-0">
      {/* 운행 머리 (기사 색 연하게) */}
      <p className="m-0 flex flex-wrap items-center gap-x-3 rounded-md bg-canvas px-2.5 py-1.5 text-body text-muted">
        <b className="flex items-center gap-1.5 text-body text-ink">
          {now && <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />}
          {title}
        </b>
        {/* '○○ 창고에서 출발' (여러 곳이면 'A ① → B ②에서 싣고 출발', 창고마다 싣는 배달지 번호) */}
        {l.loads.length > 0 && (
          <span className="text-body tabular-nums">
                        {l.loads.map((p, i) => (
              <Fragment key={i}>
                {i > 0 && " → "}
                <b className="text-ink">{p.name}</b>
                {l.loads.length > 1 && p.nums.length > 0 && ` ${p.nums.map(circled).join("")}`}
              </Fragment>
            ))}
            {l.loads.length > 1 ? "에서 싣고 " : "에서 "}
            {/* 지금 운행의 출발 시각은 기사 머리줄에 있으니 다른 운행만 적는다 */}
            {!now && `${t(l.departedAt ?? l.plannedStart)} `}
            출발{l.departedAt ? "함" : ""}
          </span>
        )}
      </p>
      <table className="w-full table-fixed border-collapse text-body">
        <colgroup>
          <col className="w-9" />
          <col />
          <col className="w-[130px]" />
          <col className="w-[120px]" />
          <col className="w-[160px]" />
          <col className="w-[52px]" />
        </colgroup>
        <thead>
          <tr className="text-left text-body text-muted">
            <th className={th}>#</th>
            <th className={th}>아파트</th>
            <th className={th}>도착 예정</th>
            <th className={th}>상태</th>
            <th className={th}>사진</th>
            <th className={th} />
          </tr>
        </thead>
        <tbody>
          {l.stops.map((s, i) => {
            const open = s.status === "pending" || s.status === "arrived";
            const cancelled = s.status === "failed" && isCancelled(s.failReason);
            const st = cancelled ? { label: "빠짐", cls: badge.neutral } : STATUS[s.status];
            const dot = line.dots[i]?.kind ?? "left";
            const td = "border-b border-line-soft px-2 py-2.5 align-top";
            return (
              <tr key={s.seq} className={dot === "here" || dot === "moving" ? "bg-[#f3f8ff]" : ""}>
                {/* 지금 가는 순서 (기사님이 바꿨으면 바뀐 순서) */}
                <td className={`${td} font-bold tabular-nums text-muted`}>{i + 1}</td>
                <td className={td}>
                  <b className="block truncate text-card" title={s.apt}>
                    {s.apt}
                  </b>
                  <span className="mt-0.5 block truncate text-body text-muted" title={`${s.items}${s.place ? ` · ${s.place}` : ""}`}>
                    {s.items}
                    {s.place ? ` · ${s.place}` : ""}
                  </span>
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <b className="tabular-nums">{open ? t(s.eta) : "-"}</b>
                  {s.promise && (
                    <div className={`mt-0.5 text-body ${s.promiseLate && open && !s.lateOk ? "font-bold text-red-700" : "text-muted"}`}>
                      약속 {s.promise}
                      {s.lateOk ? ` 넘김 · ${s.lateOk}` : s.promiseLate && open ? " 넘김" : ""}
                    </div>
                  )}
                </td>
                <td className={td}>
                  <span className={`${st.cls} text-body whitespace-nowrap`}>
                    {dot === "moving" ? "가는 중" : st.label}
                    {s.status === "arrived" && ` ${t(s.arrivedAt)}`}
                    {s.status === "done" && ` ${t(s.doneAt)}${s.doneAuto ? " (자동)" : ""}`}
                  </span>
                  {s.failReason && <div className="mt-0.5 text-body text-muted">{cancelled ? "일정 변경으로 뺌" : s.failReason}</div>}
                  {s.late && <div className="mt-0.5 text-body font-bold text-red-700">{s.late}</div>}
                </td>
                {/* 도착지 사진: 도착했거나 끝난 곳만 */}
                <td className={td}>
                  {s.arrivedAt != null || s.status === "done" || (s.status === "failed" && !cancelled) ? (
                    <PhotoButton token={l.token} seq={s.seq} apt={s.apt} count={s.photos} noPhotoReason={s.noPhotoReason} />
                  ) : (
                    <span className="text-muted">-</span>
                  )}
                </td>
                <td className={`${td} text-right`}>
                  {open && (
                    <RowMenu
                      disabled={busy}
                      items={[
                        ...(s.status === "pending" ? [{ label: "도착", onClick: () => onPress(l, s.seq, "arrive", s.apt) }] : []),
                        { label: "출발 (완료)", onClick: () => onPress(l, s.seq, "leave", s.apt) },
                        { label: "못 내림", danger: true, onClick: () => onPress(l, s.seq, "fail", s.apt) },
                        // 빼기: 아직 도착 전인 곳만 (도착한 곳은 [못 내림] · [출발]로). 기사님 화면과 기록에서 지우고 대기 목록으로
                        ...(s.status === "pending"
                          ? [{ label: "빼기", danger: true, title: "일정이 바뀌어 이 곳은 안 감 (기사님 화면에서 바로 사라지고 대기 목록으로)", onClick: () => onCancel(l, s.seq, s.apt) }]
                          : []),
                      ]}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** [기사 화면 보기]: 휴대폰 크기(390×844) 틀 안에 기사 화면을 띄운다 */
function PhonePreview({ path, onClose }: { path: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="flex max-h-full flex-col items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex w-[390px] items-center justify-between text-body text-white">
          <span>휴대폰 화면 (390 × 844)</span>
          <span className="flex gap-2">
            <a href={path} target="_blank" rel="noreferrer" className="underline">
              새 탭
            </a>
            <button type="button" className="cursor-pointer underline" onClick={onClose}>
              닫기
            </button>
          </span>
        </div>
        <div className="overflow-hidden rounded-[36px] border-[10px] border-[#1d1d1f] bg-white shadow-2xl">
          <iframe
            src={path}
            title="기사 화면 미리보기"
            className="block h-[844px] max-h-[calc(100vh-80px)] w-[390px]"
            // 휴대폰처럼 스크롤 막대를 숨긴다 (같은 사이트라 안에 스타일을 넣을 수 있음). 스크롤은 그대로 됨
            onLoad={(e) => {
              const doc = e.currentTarget.contentDocument;
              if (!doc || doc.getElementById("phone-preview-noscroll")) return;
              const st = doc.createElement("style");
              st.id = "phone-preview-noscroll";
              st.textContent = "*{scrollbar-width:none}*::-webkit-scrollbar{display:none}";
              doc.head.appendChild(st);
            }}
          />
        </div>
      </div>
    </div>
  );
}

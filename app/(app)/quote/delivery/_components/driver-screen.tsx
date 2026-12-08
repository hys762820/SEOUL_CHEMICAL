"use client";

// 기사 화면 (휴대폰). 앱 틀(메뉴) 위를 화면 전체로 덮는다.
// 버튼 흐름: [TMAP으로 안내](첫 곳이면 이때 출발로 기록) → [도착] → [출발 · 다음 곳 안내] … → [출발 · 창고로]. [출발] 버튼은 없음 (2026-12-08)
// 위치는 수집하지 않는다. TMAP 에 넘기는 것은 아파트(목적지) 좌표뿐이다.

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { driverCheckPin, driverLoad, driverPress, type DriverButton, type LateStop } from "@/app/(driver)/quote/delivery/d/[token]/actions";
import { hhmm, isCancelled } from "../_lib/driver-core";
import type { DriverStopView, DriverView } from "../_lib/driver-view";

type Coord = { lat: number; lng: number };
type Point = Coord & { name: string };

const t = (ms: number | null) => (ms == null ? "-" : hhmm(ms));
/** 늦는 시간 글자: 75 → '1시간 15분', 40 → '40분' */
const lateText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ""}` : `${Math.max(1, Math.round(min))}분`);

/** 대략 어디인지만: 시도는 빼고 시·구·길 이름까지 (번지·괄호 뺌). 예: "경기도 용인시 기흥구 구갈로 12" → "용인시 기흥구 구갈로" */
function shortAddr(addr: string): string {
  const words = addr.replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter(Boolean);
  if (/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)/.test(words[0] ?? "")) words.shift();
  const out: string[] = [];
  for (const w of words) {
    if (/^\d/.test(w)) break;
    out.push(w);
    if (/(로|길)$/.test(w) || out.length >= 3) break;
  }
  return out.join(" ");
}

export function DriverShell({ message, children }: { message?: string; children?: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f1f4f8] text-[17px] text-[#14202e]">
      {message ? <p className="px-5 py-20 text-center font-semibold text-[#b91c1c]">{message}</p> : children}
    </div>
  );
}

// 휴대폰 뒷자리: 이 휴대폰에 한 번 기억 (날짜·운행 링크가 바뀌어도 다시 안 물음). 예전에 토큰별로 기억한 값도 읽는다.
// 틀리면(다른 기사 번호 등) 서버가 막고 다시 묻는다.
const PIN_KEY = "delivery-driver-pin";
const pinKey = (token: string) => `${PIN_KEY}:${token}`;
const PIN_EVENT = "delivery-driver-pin";
function usePin(token: string): [string | null, (v: string | null) => void] {
  const pin = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      window.addEventListener(PIN_EVENT, cb);
      return () => {
        window.removeEventListener("storage", cb);
        window.removeEventListener(PIN_EVENT, cb);
      };
    },
    () => window.localStorage.getItem(PIN_KEY) ?? window.localStorage.getItem(pinKey(token)),
    () => null,
  );
  const set = (v: string | null) => {
    if (v) window.localStorage.setItem(PIN_KEY, v);
    else {
      window.localStorage.removeItem(PIN_KEY);
      window.localStorage.removeItem(pinKey(token));
    }
    window.dispatchEvent(new Event(PIN_EVENT));
  };
  return [pin, set];
}

const noop = () => () => {};
const useInKakao = () => useSyncExternalStore(noop, () => /KAKAOTALK/i.test(navigator.userAgent), () => false);

/** TMAP 길안내 (설계서 5-4): 새 형식 + 옛 형식을 같이. 출발지 = 앞 배송지(첫 곳은 창고) */
function tmapUrl(goal: Point, start: Point | null): string {
  const n = encodeURIComponent(goal.name);
  let u = `tmap://route?goalname=${n}&goalx=${goal.lng}&goaly=${goal.lat}&rGoName=${n}&rGoX=${goal.lng}&rGoY=${goal.lat}`;
  if (start) {
    const s = encodeURIComponent(start.name);
    u += `&startname=${s}&startx=${start.lng}&starty=${start.lat}&rStName=${s}&rStX=${start.lng}&rStY=${start.lat}`;
  }
  return u;
}
const tmapSearchUrl = (name: string) => `tmap://search?name=${encodeURIComponent(name)}`;
const go = (url: string) => window.location.assign(url);

const TAG: Record<DriverStopView["status"], string> = {
  pending: "bg-[#e8eef5]",
  arrived: "bg-[#dbeafe] text-[#1d4ed8]",
  done: "bg-[#dcfce7] text-[#166534]",
  failed: "bg-[#fee2e2] text-[#b91c1c]",
};

const bigBtn = "cursor-pointer rounded-[10px] px-2 py-[15px] text-center font-bold disabled:opacity-50";
const smallBtn = "flex-1 cursor-pointer rounded-[10px] bg-[#eef2f6] px-1.5 py-[11px] text-center text-[15px] font-bold";

/** 하루 링크로 열었을 때: 하루 링크 토큰, 지금 몇 번째 노선인지 */
export type DayTrip = { day: string; n: number; total: number; hasNext: boolean };

export function DriverScreen({ token, initial, coords, depot, trip }: { token: string; initial: DriverView; coords: Record<number, Coord | null>; depot: Point; trip?: DayTrip }) {
  const [view, setView] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = usePin(trip?.day ?? token);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  // 순서를 바꾸면 약속에 늦는 곳이 생길 때: 늦는 곳 · 예상 시각, [원하는 대로 가기]를 누르면 다시 (force)
  const [askLate, setAskLate] = useState<{ items: LateStop[]; go: () => void } | null>(null);
  const inKakao = useInKakao();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = (msg: string, ms = 2500) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  };

  // 30초마다, 화면으로 돌아올 때마다 새로 고침
  useEffect(() => {
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await driverLoad(token).catch(() => null);
      if (!r) return;
      if (r.ok) setView(r.view);
      // 하루 링크: 노선이 바뀌어 새 노선 링크가 생겼으면 다시 열어 새 노선을 보여 준다
      else if (trip) window.location.reload();
      else setError(r.error);
    };
    const id = setInterval(load, 30_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, [token, trip]);

  // 하루 링크: 이 노선이 끝나면 3초 뒤 다음 노선으로
  const goNext = !!trip?.hasNext && view.allDone;
  useEffect(() => {
    if (!goNext) return;
    const id = setTimeout(() => window.location.reload(), 3000);
    return () => clearTimeout(id);
  }, [goNext]);

  const needPin = view.pinRequired && !pin;

  async function press(button: DriverButton, seq: number | null, reason?: string): Promise<boolean> {
    // 뒷자리를 아직 안 넣었으면 화면 전체 입력 창이 떠 있다
    if (needPin) return false;
    setBusy(true);
    try {
      const r = await driverPress(token, button, seq, reason ?? null, pin);
      if (r.ok) {
        setView(r.view);
        // 출발이 눌렸다는 걸 알 수 있게 (운행마다 출발할 때)
        if (button === "depart") say("오늘도 안전 운전하세요!", 3000);
        return true;
      }
      if (r.confirm && seq != null) {
        setAskLate({ items: r.confirm, go: () => void press(button, seq, "force").then((ok) => ok && say("순서를 바꿨어요 · 사무실에 알렸어요", 3000)) });
        return false;
      }
      if (r.pin) {
        setPin(null);
        setPinError(r.error);
      } else if (r.expired) setError(r.error);
      else say(r.error);
      return false;
    } catch {
      say("인터넷 연결을 확인하세요");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitPin() {
    const v = pinInput.replace(/\D/g, "");
    if (v.length !== 4) {
      setPinError("4자리를 입력하세요");
      return;
    }
    const r = await driverCheckPin(token, v).catch(() => ({ ok: false as const, error: "인터넷 연결을 확인하세요" }));
    if (!r.ok) {
      setPinError(r.error);
      return;
    }
    setPin(v);
    setPinInput("");
    setPinError(null);
    say("확인됐습니다");
  }

  const pointOf = (s: DriverStopView): Point | null => {
    const c = coords[s.seq];
    return c ? { name: s.apt, ...c } : null;
  };
  const startOf = (s: DriverStopView): Point | null => {
    const i = view.stops.findIndex((x) => x.seq === s.seq);
    return i > 0 ? pointOf(view.stops[i - 1]) : depot;
  };

  /** 기록은 보내 두고(기다리지 않음) TMAP 을 바로 연다 */
  function openTmap(goal: Point | null, name: string, start: Point | null) {
    go(goal ? tmapUrl(goal, start) : tmapSearchUrl(name));
    setTimeout(() => {
      if (document.visibilityState === "visible") say("TMAP이 안 열리면 [주소 복사] 후 TMAP에 붙여 넣으세요");
    }, 2000);
  }


  /** 접힌 카드를 누름: 그곳을 다음 곳으로 (순서 바꿈). 지금 곳에서 하차 중이면 그 다음으로 */
  async function pick(s: DriverStopView) {
    if (busy) return;
    if (await press("pick", s.seq)) {
      say(`다음 곳: ${s.apt}`, 3000);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function nav(s: DriverStopView, search = false) {
    if (needPin) {
      // 뒷자리 입력 창이 화면 전체에 떠 있다
      return;
    }
    // [출발] 버튼은 없다: 첫 [TMAP으로 안내]가 출발 (서버가 출발로 기록 · 사무실 알림 · 아파트 출발 안내)
    const first = !view.departedAt;
    void press("nav", s.seq).then((ok) => ok && first && say("오늘도 안전 운전하세요!", 3000));
    if (search) go(tmapSearchUrl(s.apt));
    else openTmap(pointOf(s), s.apt, startOf(s));
  }

  function leave(s: DriverStopView, next: DriverStopView | undefined) {
    if (needPin) {
      // 뒷자리 입력 창이 화면 전체에 떠 있다
      return;
    }
    void press("leave", s.seq);
    const from = pointOf(s);
    if (next) openTmap(pointOf(next), next.apt, from);
    else openTmap(depot, depot.name, from);
  }

  async function copyAddr(s: DriverStopView) {
    try {
      await navigator.clipboard.writeText(s.addr);
      say("주소를 복사했습니다");
    } catch {
      window.prompt("주소를 길게 눌러 복사하세요", s.addr);
    }
  }

  function fail(s: DriverStopView) {
    if (needPin) {
      // 뒷자리 입력 창이 화면 전체에 떠 있다
      return;
    }
    const reason = window.prompt("못 내린 이유 (예: 관리소 부재, 진입 불가, 하차 장소 없음)");
    if (reason !== null) void press("fail", s.seq, reason);
  }

  if (error) return <DriverShell message={error} />;

  const cur = view.stops.findIndex((x) => x.current);
  const pendingAfter = (i: number) => view.stops.slice(i + 1).find((x) => x.status === "pending");
  const nextOfCurrent = cur >= 0 ? pendingAfter(cur) : undefined;

  return (
    <DriverShell>
      <header className="sticky top-0 z-[2] bg-[#0b2540] px-4 py-3.5 text-white">
        <h1 className="m-0 text-[19px] font-bold">
          {view.driver} 기사님 · {view.ton}톤
          {trip && trip.total > 1 && <span className="ml-2 rounded-full bg-white/20 px-2 py-0.5 text-[14px]">운행 {trip.n}/{trip.total}</span>}
        </h1>
        <p className="mt-1 text-[14px] opacity-80">
          {view.departedAt ? `출발 ${t(view.departedAt)}` : `배송지 ${view.stops.length}곳 · 출발 예정 ${t(view.plannedStart)}`} · 창고 복귀 예정 {t(view.returnAt)}
        </p>
        {/* 출발지 여러 곳: 이 운행은 어느 창고에서 싣는지 */}
        {view.depotName && !view.departedAt && <p className="mt-1.5 inline-block rounded-md bg-white/15 px-2 py-0.5 text-[15px] font-bold">📦 {view.depotName}에서 싣기</p>}
      </header>
      <main className="p-3">
        {/* 순서를 바꾸면 약속에 늦는 곳이 생길 때: 기사님이 고른다 (바꾸면 기사님 판단으로 기록 · 사무실 알림) */}
        {askLate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" role="dialog" aria-modal="true" aria-labelledby="late-title">
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl">
              <h2 id="late-title" className="m-0 text-[22px] font-extrabold text-[#b91c1c]">
                ⚠ 약속 시간에 늦어요
              </h2>
              <ul className="mt-3 mb-0 list-none space-y-2 p-0">
                {askLate.items.slice(0, 2).map((x) => (
                  <li key={x.apt} className="rounded-xl bg-[#fff1f0] px-3.5 py-2.5">
                    <b className="block text-[19px] leading-snug">{x.apt}</b>
                    <span className="mt-1 grid grid-cols-[3em_1fr] gap-y-0.5 text-[17px]">
                      <span className="text-[#5b6b7c]">약속</span>
                      <b>{x.promise}</b>
                      <span className="text-[#5b6b7c]">예상</span>
                      <span>
                        <b>{x.eta}</b> <b className="ml-1 text-[#b91c1c]">{lateText(x.lateMin)} 늦음</b>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {askLate.items.length > 2 && <p className="mt-2 text-[16px] font-bold text-[#5b6b7c]">외 {askLate.items.length - 2}곳 더</p>}
              <p className="mt-3 text-[17px] font-semibold">이 순서로 가면 늦어요. 그래도 갈까요?</p>
              <div className="mt-4 flex gap-2">
                <button type="button" className={`${bigBtn} flex-1 bg-[#eef2f6] text-[18px]`} onClick={() => setAskLate(null)}>
                  원래대로
                </button>
                <button
                  type="button"
                  className={`${bigBtn} flex-1 bg-[#c2410c] text-[18px] text-white`}
                  onClick={() => {
                    const go = askLate.go;
                    setAskLate(null);
                    go();
                  }}
                >
                  그래도 가기
                </button>
              </div>
            </div>
          </div>
        )}
        {/* 휴대폰 뒷자리: 링크를 열면 먼저 화면 전체에 (이 휴대폰에서 처음 한 번만, 맞으면 기억) */}
        {needPin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b2540]/90 p-5" role="dialog" aria-modal="true" aria-labelledby="pin-title">
            <form
              className="w-full max-w-[340px] rounded-2xl bg-white p-6 text-center shadow-xl"
              onSubmit={(e) => {
                e.preventDefault();
                void submitPin();
              }}
            >
              <h2 id="pin-title" className="m-0 text-[22px] font-bold">
                {view.driver} 기사님 확인
              </h2>
              <p className="mt-2 text-[16px] leading-snug text-[#374151]">
                기사님 <b>휴대폰 뒷자리 4자리</b>를 넣어 주세요.
                <br />
                <span className="text-[14px] text-[#6b7280]">처음 한 번만 넣으면 됩니다.</span>
              </p>
              <input
                id="pin"
                autoFocus
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                aria-label="휴대폰 뒷자리 4자리"
                className="mt-4 w-full rounded-xl border-2 border-[#c8d2dd] px-2 py-3 text-center text-[30px] font-bold tracking-[12px] focus:border-[#1f7ae0] focus:outline-none"
              />
              {pinError && <p className="mt-2 text-[15px] font-semibold text-[#b91c1c]">{pinError}</p>}
              <button type="submit" className={`${bigBtn} mt-4 w-full bg-[#0b2540] py-4 text-[20px] text-white`}>
                확인
              </button>
            </form>
          </div>
        )}
        {inKakao && (
          <div className="mb-3 rounded-[10px] border border-[#f0c75e] bg-[#fff4d6] px-3 py-2.5 text-[14px]">
            TMAP이 안 열리면 →{" "}
            <a className="font-bold text-[#0b5cad]" href={`kakaotalk://web/openExternal?url=${encodeURIComponent(typeof window === "undefined" ? "" : window.location.href)}`}>
              외부 브라우저로 열기
            </a>
          </div>
        )}
        {/* [출발] 버튼 대신: 첫 곳 [TMAP으로 안내]를 누르면 출발로 기록된다 */}
        {!view.departedAt && (
          <p className="mb-3 rounded-[10px] bg-[#e8f1fd] px-3 py-2.5 text-center text-[15px] font-semibold text-[#0b2540]">
            출발할 때 첫 곳 <b>[TMAP으로 안내]</b>를 누르세요
          </p>
        )}

        {view.stops.map((s, i) => {
          const open = s.status === "pending" || s.status === "arrived";
          // 사무실이 뺀 곳 (출발 뒤 일정이 바뀜)
          const cancelled = s.status === "failed" && isCancelled(s.failReason);
          const tag =
            s.status === "pending"
              ? "대기"
              : s.status === "arrived"
                ? `도착 ${t(s.arrivedAt)}`
                : s.status === "done"
                  ? `완료 ${t(s.doneAt)}${s.doneAuto ? " (자동)" : ""}`
                  : cancelled
                    ? "빠짐"
                    : "못 내림";
          // 지금 곳에서 [도착]을 안 눌렀을 때만 (도착했으면 [출발 · 다음 곳 안내]를 쓴다)
          const isNext = !s.current && s.seq === nextOfCurrent?.seq && view.stops[cur]?.status === "pending";
          // 아직 안 간 뒤 곳은 접어 두고, 누르면 그곳이 다음 곳이 된다 (순서 바꿈)
          const folded = s.status === "pending" && !s.current;
          return (
            <Fragment key={s.seq}>
            <div
              className={`mb-2.5 rounded-xl bg-white p-3.5 ${s.current ? "border-2 border-[#1f7ae0] shadow-[0_2px_10px_rgba(31,122,224,.15)]" : "border border-[#dde3ea]"} ${open ? "" : "opacity-55"} ${folded ? "cursor-pointer active:bg-[#eef4ff]" : ""}`}
              {...(folded
                ? {
                    role: "button",
                    tabIndex: 0,
                    "aria-label": `${s.apt} 먼저 가기`,
                    onClick: () => void pick(s),
                    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && void pick(s),
                  }
                : {})}
            >
              <div className="flex items-center gap-2">
                <div className="grid size-7 flex-none place-items-center rounded-full bg-[#0b2540] text-[15px] font-bold text-white">{i + 1}</div>
                <div className="flex-1 text-[19px] font-bold">{s.apt}</div>
                <span className={`rounded-full px-2 py-0.5 text-[13px] whitespace-nowrap ${cancelled ? "bg-[#e5e7eb] text-[#374151]" : TAG[s.status]}`}>{tag}</span>
              </div>
              {/* 지하 하차: 잘 보이게 띠로 (혼자 가는 운행) */}
              {open && s.place === "지하" && (
                <div className="mt-2 rounded-lg bg-[#c2410c] px-3 py-2 text-[16px] font-bold text-white">⚠️ 지하 하차 · 혼자 가는 운행</div>
              )}
              {folded ? (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[15px] text-[#5b6b7c]">
                  {/* 접힌 곳은 대략 위치와 약속 시간만 (어림 도착 시각은 지금 갈 곳 카드에만) */}
                  <span className="min-w-0">
                    <span className="block truncate">{shortAddr(s.addr)}</span>
                    {s.promise && (
                      <span className={`font-bold ${s.promiseLate ? "text-[#b91c1c]" : "text-[#b45309]"}`}>
                        약속 {s.promise}
                        {s.promiseLate && " · ⚠ 늦을 수 있음"}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-bold text-[#1f7ae0]">눌러서 먼저 가기 ›</span>
                </div>
              ) : open ? (
                <div className="mt-2 space-y-1 text-[15px] leading-normal">
                  <div>
                    <b className="inline-block min-w-16 font-medium text-[#5b6b7c]">주소</b>
                    {s.addr}
                  </div>
                  <div>
                    <b className="inline-block min-w-16 font-medium text-[#5b6b7c]">품목</b>
                    {s.items}
                  </div>
                  <div>
                    <b className="inline-block min-w-16 font-medium text-[#5b6b7c]">하차</b>
                    <span className={s.place === "지하" ? "font-bold text-[#b45309]" : ""}>
                      {s.place}
                      {s.tonbag ? " · 톤백" : ""}
                      {s.method ? ` · ${s.method}` : ""}
                    </span>
                  </div>
                  {s.contact && (
                    <div>
                      <b className="inline-block min-w-16 font-medium text-[#5b6b7c]">담당</b>
                      {s.contact}
                    </div>
                  )}
                  <div>
                    <b className="inline-block min-w-16 font-medium text-[#5b6b7c]">도착 예정</b>
                    {t(s.eta)}
                    {s.promise && <span className="font-bold text-[#b45309]"> · 약속 {s.promise}</span>}
                  </div>
                </div>
              ) : (
                s.failReason && <div className={`mt-2 text-[15px] ${cancelled ? "font-bold" : ""}`}>{cancelled ? "일정이 바뀌어 이 곳은 안 가도 됩니다." : s.failReason}</div>
              )}

              {s.current && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {s.status === "pending" ? (
                    <>
                      <button type="button" className={`${bigBtn} col-span-2 bg-[#1f7ae0] text-[18px] text-white`} onClick={() => nav(s)}>
                        TMAP으로 안내
                      </button>
                      <button type="button" disabled={busy} className={`${bigBtn} col-span-2 bg-[#e0ecff] text-[#1d4ed8]`} onClick={() => void press("arrive", s.seq)}>
                        도착
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} className={`${bigBtn} col-span-2 bg-[#16a34a] text-[18px] text-white`} onClick={() => leave(s, pendingAfter(i))}>
                      {pendingAfter(i) ? "출발 · 다음 곳 안내" : "출발 · 창고로"}
                    </button>
                  )}
                  {s.status === "pending" && (
                    <div className="col-span-2 flex gap-2">
                      <button type="button" className={smallBtn} onClick={() => nav(s, true)}>
                        목적지 안 잡히면: TMAP 검색으로 열기
                      </button>
                    </div>
                  )}
                  <div className="col-span-2 flex gap-2">
                    <button type="button" className={smallBtn} onClick={() => void copyAddr(s)}>
                      주소 복사
                    </button>
                    {s.tel && (
                      <a className={smallBtn} href={`tel:${s.tel.replace(/[^\d+]/g, "")}`}>
                        현장 전화
                      </a>
                    )}
                    <button type="button" className={`${smallBtn} border border-[#f3b4b4] bg-white text-[#b91c1c]`} onClick={() => fail(s)}>
                      못 내림
                    </button>
                  </div>
                </div>
              )}
              {isNext && (
                <div className="mt-3">
                  <button
                    type="button"
                    className={`${bigBtn} w-full bg-[#5b8fd6] text-white`}
                    onClick={(e) => {
                      e.stopPropagation();
                      nav(s);
                    }}
                  >
                    다음 곳 TMAP 안내 <small className="font-normal">(앞 배송지는 완료 처리)</small>
                  </button>
                </div>
              )}
            </div>
            {s.restAfter && (
              <div className="mb-2.5 rounded-xl border border-dashed border-[#c9d3de] bg-[#f6f8fa] px-3.5 py-2.5 text-[15px] text-[#3d4b5c]">
                <b>휴식</b> {t(s.restAfter.from)} ~ {t(s.restAfter.to)} <span className="text-[13px] text-[#5b6b7c]">(여기 하차 뒤 · 식사 포함)</span>
              </div>
            )}
            </Fragment>
          );
        })}
        {view.allDone &&
          (goNext && trip ? (
            <div className="px-2.5 py-8 text-center font-bold text-[#166534]">
              {trip.n}번째 운행 끝! 잠시 뒤 {trip.n + 1}번째 운행이 나옵니다.
              <button type="button" className="mt-3 block w-full cursor-pointer rounded-[10px] bg-[#0b2540] px-4 py-3 text-white" onClick={() => window.location.reload()}>
                {trip.n + 1}번째 운행 보기
              </button>
            </div>
          ) : (
            <div className="px-2.5 py-8 text-center font-bold text-[#166534]">오늘 배송 끝! 창고로 복귀하세요.</div>
          ))}
      </main>
      <footer className="px-4 pt-2 pb-8 text-center text-[12px] text-[#6b7a8a]">
        버튼 누른 시각만 기록합니다. 위치는 수집하지 않습니다.
        <br />
        링크는 {view.deliveryDate.slice(5).replace("-", "/")} 밤 만료됩니다.
      </footer>
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[5] -translate-x-1/2 rounded-full bg-[#14202e] px-4 py-2.5 text-[14px] whitespace-nowrap text-white">{toast}</div>
      )}
    </DriverShell>
  );
}

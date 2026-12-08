"use client";

// 기사 화면 (휴대폰). 앱 틀(메뉴) 위를 화면 전체로 덮는다.
// 버튼 흐름: [출발](창고) → [TMAP으로 안내] → [도착] → [출발 · 다음 곳 안내] … → [출발 · 창고로]
// 위치는 수집하지 않는다. TMAP 에 넘기는 것은 아파트(목적지) 좌표뿐이다.

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { driverCheckPin, driverLoad, driverPress, type DriverButton } from "@/app/(driver)/quote/delivery/d/[token]/actions";
import { hhmm, isCancelled } from "../_lib/driver-core";
import type { DriverStopView, DriverView } from "../_lib/driver-view";

type Coord = { lat: number; lng: number };
type Point = Coord & { name: string };

const t = (ms: number | null) => (ms == null ? "-" : hhmm(ms));

export function DriverShell({ message, children }: { message?: string; children?: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f1f4f8] text-[17px] text-[#14202e]">
      {message ? <p className="px-5 py-20 text-center font-semibold text-[#b91c1c]">{message}</p> : children}
    </div>
  );
}

// 휴대폰 뒷자리: 이 브라우저에 토큰별로 기억
const pinKey = (token: string) => `delivery-driver-pin:${token}`;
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
    () => window.localStorage.getItem(pinKey(token)),
    () => null,
  );
  const set = (v: string | null) => {
    if (v) window.localStorage.setItem(pinKey(token), v);
    else window.localStorage.removeItem(pinKey(token));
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
  const [pinOpen, setPinOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const inKakao = useInKakao();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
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
    if (needPin) {
      setPinOpen(true);
      return false;
    }
    setBusy(true);
    try {
      const r = await driverPress(token, button, seq, reason ?? null, pin);
      if (r.ok) {
        setView(r.view);
        return true;
      }
      if (r.pin) {
        setPin(null);
        setPinError(r.error);
        setPinOpen(true);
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
    setPinOpen(false);
    setPinInput("");
    setPinError(null);
    say("확인됐습니다. 버튼을 다시 눌러 주세요");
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

  function nav(s: DriverStopView, search = false) {
    if (needPin) {
      setPinOpen(true);
      return;
    }
    void press("nav", s.seq);
    if (search) go(tmapSearchUrl(s.apt));
    else openTmap(pointOf(s), s.apt, startOf(s));
  }

  function leave(s: DriverStopView, next: DriverStopView | undefined) {
    if (needPin) {
      setPinOpen(true);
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
      setPinOpen(true);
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
          {trip && trip.total > 1 && <span className="ml-2 rounded-full bg-white/20 px-2 py-0.5 text-[14px]">{trip.n}/{trip.total}회전</span>}
        </h1>
        <p className="mt-1 text-[14px] opacity-80">
          {view.departedAt ? `출발 ${t(view.departedAt)}` : `배송지 ${view.stops.length}곳 · 출발 예정 ${t(view.plannedStart)}`} · 창고 복귀 예정 {t(view.returnAt)}
        </p>
      </header>
      <main className="p-3">
        {needPin && (
          <div className="mb-3 rounded-[10px] border border-[#f0c75e] bg-[#fff4d6] px-3 py-2.5 text-[14px]">
            버튼을 누르려면 기사님 휴대폰 뒷자리 4자리를 한 번 입력하세요.
            {!pinOpen && (
              <button type="button" className="ml-2 cursor-pointer font-bold text-[#0b5cad] underline" onClick={() => setPinOpen(true)}>
                입력
              </button>
            )}
          </div>
        )}
        {pinOpen && needPin && (
          <form
            className="mb-3 flex flex-wrap items-center gap-2 rounded-[10px] border border-[#dde3ea] bg-white p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submitPin();
            }}
          >
            <label className="text-[15px] font-semibold" htmlFor="pin">
              휴대폰 뒷자리
            </label>
            <input
              id="pin"
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
              className="w-24 rounded-md border border-[#c8d2dd] px-2 py-2 text-center text-[20px] tracking-[6px]"
            />
            <button type="submit" className="cursor-pointer rounded-md bg-[#0b2540] px-4 py-2 font-bold text-white">
              확인
            </button>
            {pinError && <p className="w-full text-[14px] font-semibold text-[#b91c1c]">{pinError}</p>}
          </form>
        )}
        {inKakao && (
          <div className="mb-3 rounded-[10px] border border-[#f0c75e] bg-[#fff4d6] px-3 py-2.5 text-[14px]">
            TMAP이 안 열리면 →{" "}
            <a className="font-bold text-[#0b5cad]" href={`kakaotalk://web/openExternal?url=${encodeURIComponent(typeof window === "undefined" ? "" : window.location.href)}`}>
              외부 브라우저로 열기
            </a>
          </div>
        )}
        {!view.departedAt && (
          <button type="button" disabled={busy} className={`${bigBtn} mb-3 w-full bg-[#0b2540] py-[18px] text-[20px] text-white`} onClick={() => void press("depart", null)}>
            출발
          </button>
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
          return (
            <Fragment key={s.seq}>
            <div
              className={`mb-2.5 rounded-xl bg-white p-3.5 ${s.current ? "border-2 border-[#1f7ae0] shadow-[0_2px_10px_rgba(31,122,224,.15)]" : "border border-[#dde3ea]"} ${open ? "" : "opacity-55"}`}
            >
              <div className="flex items-center gap-2">
                <div className="grid size-7 flex-none place-items-center rounded-full bg-[#0b2540] text-[15px] font-bold text-white">{s.seq}</div>
                <div className="flex-1 text-[19px] font-bold">{s.apt}</div>
                <span className={`rounded-full px-2 py-0.5 text-[13px] whitespace-nowrap ${cancelled ? "bg-[#e5e7eb] text-[#374151]" : TAG[s.status]}`}>{tag}</span>
              </div>
              {open ? (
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
                  <button type="button" className={`${bigBtn} w-full bg-[#5b8fd6] text-white`} onClick={() => nav(s)}>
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
              {trip.n}회전 끝! 잠시 뒤 {trip.n + 1}회전이 나옵니다.
              <button type="button" className="mt-3 block w-full cursor-pointer rounded-[10px] bg-[#0b2540] px-4 py-3 text-white" onClick={() => window.location.reload()}>
                {trip.n + 1}회전 보기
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

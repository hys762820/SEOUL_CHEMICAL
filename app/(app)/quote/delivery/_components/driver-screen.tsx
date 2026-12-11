"use client";

// 기사 화면 (휴대폰). 앱 틀(메뉴) 위를 화면 전체로 덮는다.
// 버튼 흐름: (오늘 일정 → [시작하기]) → 창고 [안내](출발 기록 안 함) → [다 실었어요 · 첫 배송지로 출발](이때 출발로 기록 · 첫 곳 TMAP, 2026-12-10. 창고 없는 운행은 첫 곳 [TMAP으로 안내]) → [도착] → [출발 · 다음 곳 안내] … → [출발 · 창고로]. [출발] 버튼은 없음 (2026-12-08)
// 위치는 수집하지 않는다. TMAP 에는 목적지 좌표만 넘긴다 (출발지는 TMAP 이 지금 폰 위치로 잡는다).

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { driverCheckPin, driverConsent, driverLoad, driverNoPhoto, driverPhoto, driverPress, driverStopPhotos, driverWeighPhoto, type DriverButton, type LateStop } from "@/app/(driver)/quote/delivery/d/[token]/actions";
import { hhmm, isCancelled, NO_PHOTO_REASONS } from "../_lib/driver-core";
import type { DayPlanTrip, DriverStopView, DriverView } from "../_lib/driver-view";
import type { Here } from "../_lib/place-check";
import { callableNumber } from "../_lib/phone";

type Coord = { lat: number; lng: number };
type Point = Coord & { name: string };

const t = (ms: number | null) => (ms == null ? "-" : hhmm(ms));
/** 순번 → ①②… */
const circled = (n: number) => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`);
/**
 * 사진을 휴대폰에서 줄인다 (긴 변 1280px · JPEG, 서버로 보내는 크기를 1MB 안으로).
 * 아래에 어디서 · 언제 찍었는지 글자 띠를 넣는다 (아파트 · 주소 · 날짜 시각 · 기사님). GPS 위치는 받지 않는다
 */
async function shrinkPhoto(file: File, stamp: string[]): Promise<Blob> {
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, c.width, c.height);
    // 글자 띠 (반투명 검정 · 흰 글자). 첫 줄은 굵게
    const lines = stamp.filter(Boolean);
    if (lines.length) {
      const size = Math.max(16, Math.round(c.width * 0.034));
      const pad = Math.round(size * 0.6);
      const band = pad * 2 + lines.length * size * 1.35;
      g.fillStyle = "rgba(0,0,0,0.55)";
      g.fillRect(0, c.height - band, c.width, band);
      g.fillStyle = "#fff";
      g.textBaseline = "top";
      lines.forEach((t, i) => {
        g.font = `${i === 0 ? "bold " : ""}${size}px sans-serif`;
        let s = t;
        while (s.length > 4 && g.measureText(s).width > c.width - pad * 2) s = s.slice(0, -2);
        g.fillText(s === t ? t : `${s}…`, pad, c.height - band + pad + i * size * 1.35);
      });
    }
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.72));
    return blob ?? file;
  } catch {
    return file;
  }
}

/** 못 내린 이유 (버튼). 회사가 자주 쓰는 말로 바꾸면 된다 */
const FAIL_REASONS = ["관리소에 사람이 없어요", "차가 못 들어가요", "내릴 곳이 없어요", "받는 분이 거절했어요", "기타"] as const;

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

// 휴대폰 뒷자리: 이 휴대폰에 **기사마다** 한 번 기억 (날짜·운행 링크가 바뀌어도 그 기사는 다시 안 물음, 다른 기사 링크는 물음).
// 화면을 열 때 기억한 값이 맞는지 한 번 확인하고, 틀리면(번호가 바뀜 등) 다시 묻는다.
const PIN_KEY = "delivery-driver-pin";
const pinKey = (driver: string) => `${PIN_KEY}@${driver}`;
const PIN_EVENT = "delivery-driver-pin";
function usePin(driver: string): [string | null, (v: string | null) => void] {
  const pin = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      window.addEventListener(PIN_EVENT, cb);
      return () => {
        window.removeEventListener("storage", cb);
        window.removeEventListener(PIN_EVENT, cb);
      };
    },
    () => window.localStorage.getItem(pinKey(driver)),
    () => null,
  );
  const set = (v: string | null) => {
    if (v) window.localStorage.setItem(pinKey(driver), v);
    else window.localStorage.removeItem(pinKey(driver));
    window.dispatchEvent(new Event(PIN_EVENT));
  };
  return [pin, set];
}

const noop = () => () => {};
const useInKakao = () => useSyncExternalStore(noop, () => /KAKAOTALK/i.test(navigator.userAgent), () => false);

/** TMAP 길안내 (설계서 5-4): 새 형식 + 옛 형식을 같이. 목적지만 넘긴다 → 출발지는 TMAP 이 지금 폰 위치로 (집 · 창고 어디서 눌러도 맞다) */
function tmapUrl(goal: Point): string {
  const n = encodeURIComponent(goal.name);
  return `tmap://route?goalname=${n}&goalx=${goal.lng}&goaly=${goal.lat}&rGoName=${n}&rGoX=${goal.lng}&rGoY=${goal.lat}`;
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

export function DriverScreen({
  token,
  initial,
  coords,
  depot,
  loads = [],
  dayPlan = [],
  trip,
  lastTrip = true,
  checkPlace = false,
  askConsent = false,
}: {
  token: string;
  initial: DriverView;
  coords: Record<number, Coord | null>;
  depot: Point;
  /** 싣는 창고 (들르는 순서: 출발 창고 → 들러 싣는 창고). items: 여기서 실을 품목 글. coord 가 없으면 이름으로 TMAP 검색 */
  loads?: { name: string; coord: Coord | null; seqs: number[]; items?: string[] }[];
  /** 오늘 일정 (하루 운행 전부). 출발 전이면 처음에 보여 준다 */
  dayPlan?: DayPlanTrip[];
  trip?: DayTrip;
  /** 그 기사님의 그날 마지막 운행: 마지막 곳 하차 뒤 창고로 안 가고 퇴근 (회사 답 2026-12-09) */
  lastTrip?: boolean;
  /** 도착 위치 확인 켜짐 + 동의함: [도착] 누를 때 폰 위치를 한 번 받아 보낸다 (place-check.ts) */
  checkPlace?: boolean;
  /** 도착 위치 확인 켜짐인데 아직 동의 안 함: 위치정보 수집 동의 확인 화면 */
  askConsent?: boolean;
}) {
  const [view, setView] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 창고가 둘 이상일 때 [여기 다 실음 · 다음 창고로]를 누른 창고 수 (이 폰 화면에만, 새로고침하면 처음 창고부터)
  const [loadedDepots, setLoadedDepots] = useState(0);
  const [pin, setPin] = usePin(initial.driver);
  // 기억해 둔 뒷자리가 아직 맞는지 열 때 한 번 확인 (틀리면 다시 묻는다)
  const pinChecked = useRef(false);
  useEffect(() => {
    if (pinChecked.current || !initial.pinRequired || !pin) return;
    pinChecked.current = true;
    void driverCheckPin(token, pin)
      .then((r) => !r.ok && setPin(null))
      .catch(() => {});
  });
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  // 순서를 바꾸면 약속에 늦는 곳이 생길 때: 늦는 곳 · 예상 시각, [원하는 대로 가기]를 누르면 다시 (force)
  // [못 내림]: 이유를 버튼으로 고른다 (타자 없음)
  const [askFail, setAskFail] = useState<{ seq: number; apt: string } | null>(null);
  const [askLate, setAskLate] = useState<{ items: LateStop[]; go: () => void } | null>(null);
  // 도착 위치가 주소와 멂 (서버가 알려 준 글). [확인]으로 닫음
  const [away, setAway] = useState<string | null>(null);
  // 위치정보 수집 동의: [동의합니다] → 이때부터 위치 확인, [나중에] → 그날은 다시 안 묻고 위치도 안 읽음
  const [placeOn, setPlaceOn] = useState(checkPlace);
  const [consent, setConsent] = useState<"ask" | "done" | "later">(askConsent ? "ask" : "done");
  // 오늘 일정: 출발 전에 열면 먼저 보여 주고 [시작하기]로 닫는다. 위 [오늘 일정]으로 다시 본다
  const [showDay, setShowDay] = useState(!initial.departedAt && dayPlan.length > 0);
  const LATER_KEY = "delivery.consentLater";
  useEffect(() => {
    // 오늘 [나중에]를 눌렀으면 다시 안 묻는다 (localStorage 는 브라우저에서만 읽힘)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (askConsent && window.localStorage.getItem(LATER_KEY) === initial.deliveryDate) setConsent("later");
  }, [askConsent, initial.deliveryDate]);
  const [consentBusy, setConsentBusy] = useState(false);
  async function agree() {
    setConsentBusy(true);
    try {
      const r = await driverConsent(token, pin);
      if (r.ok) {
        setConsent("done");
        setPlaceOn(true);
        say("동의했어요", 2500);
      } else if (r.pin) {
        setPin(null);
        setPinError(r.error);
      } else say(r.error, 4000);
    } catch {
      say("인터넷 연결을 확인하세요");
    } finally {
      setConsentBusy(false);
    }
  }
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

  // 도착지 사진 (피드백 6-4): [📷 도착]을 누르면 카메라. 사진을 올려야 도착. 안 찍고 닫거나 사진 없이 다음 곳으로 가면 askPhoto 창
  const photoInput = useRef<HTMLInputElement>(null);
  const photoFor = useRef<{ seq: number; arrive: boolean; after?: () => void } | null>(null);
  const [askPhoto, setAskPhoto] = useState<{ seq: number; apt: string; arrive: boolean; after?: () => void } | null>(null);
  // 방금 올린 사진 (곳마다 · 이 화면에서 바로 보이게, 휴대폰 안 미리 보기) · 크게 보기
  const [thumbs, setThumbs] = useState<Record<number, string[]>>({});
  const [bigPhotos, setBigPhotos] = useState<{ urls: string[]; i: number } | null>(null);
  /** 그 곳 사진 크게 보기: 이 화면에서 올린 것이 있으면 그것, 없으면 서버에서 */
  async function showPhotos(seq: number) {
    const mine = thumbs[seq];
    if (mine?.length) return setBigPhotos({ urls: mine, i: mine.length - 1 });
    const r = await driverStopPhotos(token, seq).catch(() => null);
    if (r?.ok && r.urls.length) setBigPhotos({ urls: r.urls, i: r.urls.length - 1 });
    else say(r && !r.ok ? r.error : "사진을 읽지 못했습니다");
  }
  // 도착 위치 확인: [도착]을 누른 순간 위치를 한 번 받기 시작한다 (사진 찍는 동안 받아 둠). 못 받으면 null
  const hereRef = useRef<Promise<Here | null> | null>(null);
  function grabHere(): Promise<Here | null> {
    if (!placeOn || typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
    return new Promise((done) =>
      navigator.geolocation.getCurrentPosition(
        (p) => done({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        () => done(null),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      ),
    );
  }
  /** 받아 둔 위치 (아직이면 몇 초만 더 기다림) */
  async function hereNow(): Promise<Here | null> {
    if (!placeOn) return null;
    const p = hereRef.current ?? grabHere();
    hereRef.current = null;
    return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
  }
  /** 카메라 열기. arrive = 찍으면 도착으로 기록, after = 다 되면 이어서 할 일 (다음 곳 안내 등) */
  function takePhoto(seq: number, arrive: boolean, after?: () => void) {
    if (needPin || busy) return;
    if (arrive) hereRef.current = grabHere();
    photoFor.current = { seq, arrive, after };
    const el = photoInput.current;
    if (!el) return;
    el.value = "";
    el.click();
  }
  async function onPhoto(file: File | undefined) {
    const f = photoFor.current;
    if (!f) return;
    const apt = view.stops.find((s) => s.seq === f.seq)?.apt ?? "";
    // 계근표 사진 (관공서, seq 0): 안 찍고 닫으면 그대로 (출발 버튼이 계속 막혀 있음)
    if (f.seq === 0 && !file) return void (photoFor.current = null);
    if (!file) {
      // 카메라를 그냥 닫음: 도착하려던 거면 사진 없이 갈지 묻는다
      if (f.arrive || f.after) setAskPhoto({ seq: f.seq, apt, arrive: f.arrive, after: f.after });
      return;
    }
    setBusy(true);
    say("사진 올리는 중…", 10000);
    try {
      const st = view.stops.find((s) => s.seq === f.seq);
      const now = new Date();
      const when = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const small = await shrinkPhoto(file, f.seq === 0 ? ["계근표", view.depotName ?? "", `${when} · ${view.driver} 기사님`] : [st?.apt ?? "", st?.addr ?? "", `${when} · ${view.driver} 기사님`]);
      const form = new FormData();
      form.set("file", new File([small], "photo.jpg", { type: "image/jpeg" }));
      const r = f.seq === 0 ? await driverWeighPhoto(token, form, pin) : await driverPhoto(token, f.seq, form, pin, f.arrive, f.arrive ? await hereNow() : null);
      if (!r.ok) {
        if (r.pin) {
          setPin(null);
          setPinError(r.error);
        } else say(r.error, 4000);
        return;
      }
      setView(r.view);
      if (r.away) setAway(r.away);
      // 올린 사진을 그 자리에서 바로 보여 준다
      const url = URL.createObjectURL(small);
      setThumbs((t) => ({ ...t, [f.seq]: [...(t[f.seq] ?? []), url] }));
      say(f.seq === 0 ? "계근표 사진 올림 · 이제 출발할 수 있어요" : f.arrive ? "사진 올림 · 도착" : "사진 올림", 2500);
      photoFor.current = null;
      if (f.after) setTimeout(f.after, 0);
    } catch {
      say("인터넷 연결을 확인하세요");
    } finally {
      setBusy(false);
    }
  }
  // 카메라를 그냥 닫으면 'cancel' (지원하는 휴대폰 브라우저)
  useEffect(() => {
    const el = photoInput.current;
    if (!el) return;
    const onCancel = () => void onPhoto(undefined);
    el.addEventListener("cancel", onCancel);
    return () => el.removeEventListener("cancel", onCancel);
  });
  /** 사진 없이 진행 (이유 버튼) */
  async function noPhoto(reason: string) {
    const a = askPhoto;
    if (!a) return;
    setAskPhoto(null);
    setBusy(true);
    try {
      const r = await driverNoPhoto(token, a.seq, reason, pin, a.arrive, a.arrive ? await hereNow() : null);
      if (!r.ok) return say(r.error, 4000);
      setView(r.view);
      if (r.away) setAway(r.away);
      if (a.after) setTimeout(a.after, 0);
    } catch {
      say("인터넷 연결을 확인하세요");
    } finally {
      setBusy(false);
    }
  }
  /** 도착한 곳인데 사진도 이유도 없으면 다음으로 가기 전에 묻는다 */
  const needPhoto = (s: DriverStopView | undefined) => !!s && s.arrivedAt != null && s.photos === 0 && !s.noPhotoReason;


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

  /** typed: 4자리를 다 넣는 순간 바로 확인할 때 그 값 */
  async function submitPin(typed?: string) {
    const v = (typed ?? pinInput).replace(/\D/g, "");
    if (v.length !== 4) {
      setPinError("4자리를 입력하세요");
      return;
    }
    setPinError("확인 중…");
    const r = await driverCheckPin(token, v).catch(() => ({ ok: false as const, error: "인터넷 연결을 확인하세요" }));
    if (!r.ok) {
      // 틀리면 칸을 비워 바로 다시 누를 수 있게
      setPinInput("");
      setPinError(`${r.error} · 다시 눌러 주세요`);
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
  /** 창고로 안내: 길만 알려 주고 출발로 기록하지 않는다 (다 싣고 [다 실었어요 · 첫 배송지로 출발]이 출발) */
  function navLoad(i: number) {
    if (needPin) return;
    const p = loads[i];
    openTmap(p.coord ? { name: p.name, ...p.coord } : null, p.name);
  }

  /** 기록은 보내 두고(기다리지 않음) TMAP 을 바로 연다 */
  function openTmap(goal: Point | null, name: string) {
    go(goal ? tmapUrl(goal) : tmapSearchUrl(name));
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

  /** 관공서 운행인데 계근표 사진을 아직 안 올림 → 출발 막힘 */
  const weighNeeded = view.gov && !view.departedAt && !view.weighPhotos;
  function nav(s: DriverStopView, search = false) {
    if (needPin) {
      // 뒷자리 입력 창이 화면 전체에 떠 있다
      return;
    }
    // 하차 중인 곳에서 사진 없이 다른 곳으로 가려 하면 먼저 사진 (또는 이유)
    const here = view.stops.find((x) => x.status === "arrived" && x.seq !== s.seq);
    if (needPhoto(here)) return setAskPhoto({ seq: here!.seq, apt: here!.apt, arrive: false, after: () => nav(s, search) });
    // 관공서: [계근표 사진 찍고 출발] → 사진을 올리면 이어서 출발 (TMAP 안내)
    if (weighNeeded) return takePhoto(0, false, () => depart(s, search));
    depart(s, search);
  }
  /** 첫 [TMAP으로 안내] = 출발 */
  function depart(s: DriverStopView, search: boolean) {
    // [출발] 버튼은 없다: 첫 [TMAP으로 안내]가 출발 (서버가 출발로 기록 · 사무실 알림 · 아파트 출발 안내)
    const first = !view.departedAt;
    void press("nav", s.seq).then((ok) => ok && first && say("오늘도 안전 운전하세요!", 3000));
    if (search) go(tmapSearchUrl(s.apt));
    else openTmap(pointOf(s), s.apt);
  }

  function leave(s: DriverStopView, next: DriverStopView | undefined) {
    if (needPin) {
      // 뒷자리 입력 창이 화면 전체에 떠 있다
      return;
    }
    if (needPhoto(s)) return setAskPhoto({ seq: s.seq, apt: s.apt, arrive: false, after: () => leave(s, next) });
    void press("leave", s.seq);
    if (next) openTmap(pointOf(next), next.apt);
    // 마지막 운행의 마지막 곳: 퇴근이라 길 안내를 열지 않는다
    else if (!lastTrip) openTmap(depot, depot.name);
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
    setAskFail({ seq: s.seq, apt: s.apt });
  }

  if (error) return <DriverShell message={error} />;

  const cur = view.stops.findIndex((x) => x.current);
  const pendingAfter = (i: number) => view.stops.slice(i + 1).find((x) => x.status === "pending");
  const nextOfCurrent = cur >= 0 ? pendingAfter(cur) : undefined;
  // 창고에서 싣는 운행은 출발 전 [다 실었어요 · 첫 배송지로 출발] 하나로 출발한다 (첫 곳 카드의 출발 버튼은 숨김)
  const loadGate = !view.departedAt && loads.length > 0;
  const firstStop = cur >= 0 ? view.stops[cur] : undefined;

  // 관공서 계근표 사진: 창고에서 다 싣고 찍는다 (찍어야 출발)
  const weighBox = weighNeeded ? (
    <p className="mt-3 mb-0 rounded-[10px] bg-[#fff4cc] px-3 py-2.5 text-center text-[15px] font-bold whitespace-nowrap text-[#7a5a00]">계근 후 계근표 사진 찍고 출발</p>
  ) : (
    <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-[#9fd8b4] bg-[#eefaf2] px-3.5 py-3">
      {(thumbs[0] ?? []).slice(-1).map((u) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={u} src={u} alt="계근표 사진" className="size-12 rounded-md border border-[#9fd8b4] object-cover" />
      ))}
      <span className="flex-1 text-[17px] font-bold text-[#166534]">계근표 사진 ✓</span>
      <button type="button" className="cursor-pointer rounded-[10px] bg-white px-3 py-2 text-[15px] font-bold text-[#166534]" onClick={() => takePhoto(0, false)}>
        다시 찍기
      </button>
    </div>
  );

  return (
    <DriverShell>
      <header className="sticky top-0 z-[2] bg-[#0b2540] px-4 py-3.5 text-white">
        <h1 className="m-0 text-[19px] font-bold">
          {view.driver} 기사님 · {view.ton}톤
          {trip && trip.total > 1 && <span className="ml-2 rounded-full bg-white/20 px-2 py-0.5 text-[14px]">운행 {trip.n}/{trip.total}</span>}
        </h1>
        <p className="mt-1 text-[14px] opacity-80">
          {view.departedAt ? `출발 ${t(view.departedAt)}` : `배송지 ${view.stops.length}곳 · 출발 예정 ${t(view.plannedStart)}`}
          {/* 다음 운행이 있을 때만 창고 복귀 (마지막 운행 뒤에는 바로 퇴근) */}
          {!lastTrip && ` · 창고 복귀 예정 ${t(view.returnAt)}`}
        </p>
        {dayPlan.length > 0 && (
          <button type="button" className="mt-1.5 cursor-pointer rounded-md bg-white/15 px-2.5 py-1 text-[15px] font-bold" onClick={() => setShowDay(true)}>
            오늘 일정
          </button>
        )}
      </header>
      {/* 관공서 운행: 맨 위 띠 (계근표 사진 꼭). 출발하면 안 보임 */}
      {view.gov && !view.departedAt && (
        <div className="bg-[#1b2f5e] px-4 py-2.5 text-center text-[18px] font-extrabold text-white">관공서 · 계근표 사진 꼭 찍기</div>
      )}
      <main className="p-3">
        {/* 못 내린 이유: 버튼으로 고른다 (어르신이 타자 안 치게) */}
        {askFail && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" role="dialog" aria-modal="true" aria-labelledby="fail-title">
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl">
              <h2 id="fail-title" className="m-0 text-[22px] font-extrabold text-[#b91c1c]">
                못 내린 이유를 골라 주세요
              </h2>
              <p className="mt-1 text-[16px] text-[#5b6b7c]">{askFail.apt}</p>
              <div className="mt-4 space-y-2">
                {FAIL_REASONS.map((x) => (
                  <button
                    key={x}
                    type="button"
                    disabled={busy}
                    className={`${bigBtn} w-full bg-[#eef2f6] py-3.5 text-[18px]`}
                    onClick={() => {
                      const a = askFail;
                      setAskFail(null);
                      void press("fail", a.seq, x);
                    }}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <button type="button" className={`${bigBtn} mt-3 w-full border border-[#c8d2dd] bg-white py-3 text-[17px] text-[#374151]`} onClick={() => setAskFail(null)}>
                취소
              </button>
            </div>
          </div>
        )}
        {/* 사진 크게 보기 (누르면 닫힘) */}
        {bigPhotos && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-3" onClick={() => setBigPhotos(null)} role="dialog" aria-modal="true" aria-label="사진 보기">
            {/* eslint-disable-next-line @next/next/no-img-element -- 휴대폰 안 미리 보기 · 1시간 쓰는 비공개 주소 */}
            <img src={bigPhotos.urls[bigPhotos.i]} alt="올린 사진" className="max-h-[78vh] max-w-full rounded-lg object-contain" />
            <div className="mt-3 flex items-center gap-3 text-[17px] font-bold text-white" onClick={(e) => e.stopPropagation()}>
              {bigPhotos.urls.length > 1 && (
                <>
                  <button type="button" disabled={bigPhotos.i === 0} className="cursor-pointer rounded-lg bg-white/20 px-4 py-2 disabled:opacity-30" onClick={() => setBigPhotos({ ...bigPhotos, i: bigPhotos.i - 1 })}>
                    ‹ 앞
                  </button>
                  <span>
                    {bigPhotos.i + 1} / {bigPhotos.urls.length}
                  </span>
                  <button type="button" disabled={bigPhotos.i === bigPhotos.urls.length - 1} className="cursor-pointer rounded-lg bg-white/20 px-4 py-2 disabled:opacity-30" onClick={() => setBigPhotos({ ...bigPhotos, i: bigPhotos.i + 1 })}>
                    다음 ›
                  </button>
                </>
              )}
              <button type="button" className="cursor-pointer rounded-lg bg-white px-5 py-2 text-[#0b2540]" onClick={() => setBigPhotos(null)}>
                닫기
              </button>
            </div>
          </div>
        )}
        {/* 사진 찍기 (숨긴 파일 칸 · 휴대폰에서는 바로 카메라) */}
        <input ref={photoInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} />
        {/* 사진을 안 찍었을 때: 다시 찍기 · 못 찍는 이유 (버튼만, 타자 없음) */}
        {askPhoto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" role="dialog" aria-modal="true" aria-labelledby="photo-title">
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl">
              <h2 id="photo-title" className="m-0 text-[22px] font-extrabold">
                사진을 안 찍으셨어요
              </h2>
              <p className="mt-1 text-[16px] text-[#5b6b7c]">{askPhoto.apt}</p>
              <button
                type="button"
                className={`${bigBtn} mt-4 w-full bg-[#1f7ae0] py-5 text-[20px] text-white`}
                onClick={() => {
                  const a = askPhoto;
                  setAskPhoto(null);
                  takePhoto(a.seq, a.arrive, a.after);
                }}
              >
                사진 찍기
              </button>
              <p className="mt-4 mb-2 text-[16px] font-semibold">못 찍는 이유를 골라 주세요</p>
              <div className="space-y-2">
                {NO_PHOTO_REASONS.map((x) => (
                  <button key={x} type="button" className={`${bigBtn} w-full bg-[#eef2f6] py-3 text-[17px]`} onClick={() => void noPhoto(x)}>
                    {x}
                  </button>
                ))}
              </div>
              <button type="button" className="mt-3 w-full cursor-pointer py-2 text-[15px] text-[#5b6b7c] underline" onClick={() => setAskPhoto(null)}>
                닫기
              </button>
            </div>
          </div>
        )}
        {/* 순서를 바꾸면 약속에 늦는 곳이 생길 때: 기사님이 고른다 (바꾸면 기사님 판단으로 기록 · 사무실 알림) */}
        {showDay && !needPin && consent !== "ask" && <DayPlanSheet plan={dayPlan} driver={view.driver} nowTrip={trip?.n ?? 1} onClose={() => setShowDay(false)} />}
        {consent === "ask" && !needPin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" role="dialog" aria-modal="true" aria-labelledby="consent-title">
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl">
              <h2 id="consent-title" className="m-0 text-[22px] font-extrabold text-[#1f3a5f]">
                위치정보 수집 동의
              </h2>
              <p className="mt-3 text-[18px] leading-snug font-bold">회사에서 받은 「위치정보 수집 동의서」 내용에 동의합니다.</p>
              <ul className="mt-3 mb-0 list-none space-y-1 p-0 text-[16px] text-[#5b6b7c]">
                <li>· [도착]을 누를 때만 위치를 확인해요</li>
                <li>· 위치는 저장하지 않아요</li>
                <li>· 동의하지 않아도 배송은 그대로 해요</li>
              </ul>
              <button type="button" className={`${bigBtn} mt-4 w-full bg-[#1f3a5f] text-[18px] text-white`} disabled={consentBusy} onClick={() => void agree()}>
                {consentBusy ? "기록하는 중…" : "동의합니다"}
              </button>
              <button
                type="button"
                className={`${bigBtn} mt-2 w-full bg-[#eef2f6] text-[17px]`}
                disabled={consentBusy}
                onClick={() => {
                  window.localStorage.setItem(LATER_KEY, initial.deliveryDate);
                  setConsent("later");
                }}
              >
                나중에
              </button>
            </div>
          </div>
        )}
        {away && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" role="alertdialog" aria-modal="true" aria-labelledby="away-title">
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl">
              <h2 id="away-title" className="m-0 text-[22px] font-extrabold text-[#b91c1c]">
                위치 확인
              </h2>
              <p className="mt-3 rounded-xl bg-[#fff1f0] px-3.5 py-3 text-[18px] leading-snug font-bold text-[#7f1d1d]">{away}</p>
              <p className="mt-3 text-[16px] text-[#5b6b7c]">도착은 기록했고 사무실에 알렸어요. 주소가 맞는지 확인해 주세요.</p>
              <button type="button" className={`${bigBtn} mt-4 w-full bg-[#1f3a5f] text-[18px] text-white`} onClick={() => setAway(null)}>
                확인
              </button>
            </div>
          </div>
        )}
        {askLate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" role="dialog" aria-modal="true" aria-labelledby="late-title">
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl">
              <h2 id="late-title" className="m-0 text-[22px] font-extrabold text-[#b91c1c]">
                약속 시간에 늦어요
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
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b2540]/90 p-4" role="dialog" aria-modal="true" aria-labelledby="pin-title">
            {/* 화면 안 숫자판 (휴대폰 자판을 안 띄움 · 아이폰도 바로 누름). 4자리를 다 누르면 바로 확인 */}
            <div className="w-full max-w-[340px] rounded-2xl bg-white p-5 text-center shadow-xl">
              <h2 id="pin-title" className="m-0 text-[22px] font-bold">
                {view.driver} 기사님 확인
              </h2>
              <p className="mt-1.5 text-[16px] leading-snug text-[#374151]">
                기사님 <b>휴대폰 뒷자리 4자리</b>를 눌러 주세요.
                <br />
                <span className="text-[14px] text-[#6b7280]">처음 한 번만 넣으면 됩니다.</span>
              </p>
              {/* 넣은 숫자 4칸 */}
              <div className="mt-4 flex justify-center gap-2.5" aria-label={`휴대폰 뒷자리 ${pinInput.length}자리 넣음`}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`grid size-14 place-items-center rounded-xl border-2 text-[30px] font-bold ${i === pinInput.length ? "border-[#1f7ae0]" : "border-[#c8d2dd]"}`}
                  >
                    {pinInput[i] ?? ""}
                  </span>
                ))}
              </div>
              {pinError && <p className="mt-2 text-[15px] font-semibold text-[#b91c1c]">{pinError}</p>}
              {/* 숫자판 */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "지우기", "0", "확인"].map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (k === "지우기") return setPinInput(pinInput.slice(0, -1));
                      if (k === "확인") return void submitPin();
                      if (pinInput.length >= 4) return;
                      const v = pinInput + k;
                      setPinInput(v);
                      setPinError(null);
                      // 4자리를 다 누르면 [확인]을 안 눌러도 바로
                      if (v.length === 4) void submitPin(v);
                    }}
                    className={`cursor-pointer rounded-xl py-3.5 font-bold active:scale-95 disabled:opacity-50 ${
                      k === "확인" ? "bg-[#0b2540] text-[18px] text-white" : k === "지우기" ? "bg-[#eef2f6] text-[16px] text-[#374151]" : "bg-[#f1f4f8] text-[26px] text-ink"
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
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
        {/* 출발 전: 창고도 배송지처럼 카드 (2026-12-10). 지금 실을 창고 카드만 열고, 마지막 창고의 [다 실었어요 · 첫 배송지로 출발]이 출발.
            창고 [TMAP으로 안내]는 길만 (출발로 안 침). 관공서는 마지막 버튼이 [다 실었어요 · 계근표 사진 찍고 출발] */}
        {loadGate &&
          loads.map((l, i) => {
            const done = i < loadedDepots;
            const here = i === Math.min(loadedDepots, loads.length - 1);
            const last = i === loads.length - 1;
            return (
              <div
                key={`load-${i}`}
                className={`mb-2.5 rounded-xl bg-white p-3.5 ${here ? "border-2 border-[#1f7ae0] shadow-[0_2px_10px_rgba(31,122,224,.15)]" : "border border-[#dde3ea]"} ${done ? "opacity-55" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <div className="grid size-7 flex-none place-items-center rounded-full bg-[#0b2540] text-[15px] text-white">🏭</div>
                  <div className="flex-1 text-[19px] font-bold">{l.name}</div>
                  <span className={`rounded-full px-2 py-0.5 text-[13px] whitespace-nowrap ${done ? "bg-[#dcfce7] text-[#166534]" : "bg-[#fff4cc] text-[#7a5a00]"}`}>
                    {done ? "다 실음" : loads.length > 1 ? `상차 ${i + 1}` : "상차"}
                  </span>
                </div>
                {(l.items ?? []).length > 0 && (
                  <div className="mt-2 flex gap-1 text-[17px] leading-[1.6]">
                    <b className="inline-block min-w-16 flex-none font-medium text-[#5b6b7c]">실을 것</b>
                    <span>
                      {(l.items ?? []).map((it, k) => (
                        <span key={k} className="block">
                          {it}
                        </span>
                      ))}
                    </span>
                  </div>
                )}
                {here && (
                  <>
                    {view.gov && last && weighBox}
                    <div className="mt-3 grid gap-2">
                      <button type="button" className={`${bigBtn} bg-[#e0ecff] text-[18px] text-[#1d4ed8]`} onClick={() => navLoad(i)}>
                        TMAP으로 안내 <small className="font-semibold">(창고)</small>
                      </button>
                      {last ? (
                        firstStop && (
                          <button
                            type="button"
                            disabled={busy}
                            className={`${bigBtn} text-[19px] ${weighNeeded ? "border-2 border-[#d4a017] bg-[#ffd84d] text-[#3d2c00]" : "bg-[#1f7ae0] text-white"}`}
                            onClick={() => nav(firstStop)}
                          >
                            ✅ 다 실었어요 · {weighNeeded ? "계근표 사진 찍고 출발" : "첫 배송지로 출발"}
                          </button>
                        )
                      ) : (
                        <button type="button" className={`${bigBtn} bg-[#1f7ae0] text-[19px] text-white`} onClick={() => setLoadedDepots(i + 1)}>
                          ✅ 여기 다 실음 · 다음 창고로
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        {/* 관공서인데 싣는 창고 정보가 없는 옛 링크: 계근표 칸만 따로 */}
        {view.gov && !view.departedAt && loads.length === 0 && <section className="mb-3 rounded-xl border border-[#dde3ea] bg-white p-3.5">{weighBox}</section>}
        {/* 창고 없는 운행: 첫 곳 [TMAP으로 안내]가 출발 */}
        {!view.departedAt && loads.length === 0 && !weighNeeded && (
          <p className="mb-3 rounded-[10px] bg-[#e8f1fd] px-3 py-2.5 text-center text-[15px] font-semibold text-[#0b2540]">
            출발할 때 첫 곳 <b>[TMAP으로 안내]</b>를 누르세요 (이때 출발 알림이 가요)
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
              className={`mb-2.5 rounded-xl bg-white p-3.5 ${s.current && !loadGate ? "border-2 border-[#1f7ae0] shadow-[0_2px_10px_rgba(31,122,224,.15)]" : "border border-[#dde3ea]"} ${open ? "" : "opacity-55"} ${folded ? "cursor-pointer active:bg-[#eef4ff]" : ""}`}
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
                <div className="mt-2 rounded-lg bg-[#c2410c] px-3 py-2 text-[16px] font-bold text-white">지하 하차 · 혼자 가는 운행</div>
              )}
              {folded ? (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[15px] text-[#5b6b7c]">
                  {/* 접힌 곳은 대략 위치와 약속 시간만 (어림 도착 시각은 지금 갈 곳 카드에만) */}
                  <span className="min-w-0">
                    <span className="block truncate">{shortAddr(s.addr)}</span>
                    {s.promise && (
                      <span className={`font-bold ${s.promiseLate ? "text-[#b91c1c]" : "text-[#b45309]"}`}>
                        약속 {s.promise}
                        {s.promiseLate && " · 늦을 수 있음"}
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

              {s.current && !loadGate && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {s.status === "pending" ? (
                    <>
                      {weighNeeded ? (
                        // 관공서 출발 전: 계근표 사진을 찍으면 바로 출발 (TMAP 안내)
                        <button type="button" disabled={busy} className={`${bigBtn} col-span-2 border-2 border-[#d4a017] bg-[#ffd84d] text-[19px] text-[#3d2c00]`} onClick={() => nav(s)}>
                          계근표 사진 찍고 출발
                        </button>
                      ) : (
                        <>
                          <button type="button" className={`${bigBtn} col-span-2 bg-[#1f7ae0] text-[18px] text-white`} onClick={() => nav(s)}>
                            TMAP으로 안내
                          </button>
                          <button type="button" disabled={busy} className={`${bigBtn} col-span-2 bg-[#e0ecff] text-[19px] text-[#1d4ed8]`} onClick={() => takePhoto(s.seq, true)}>
                            도착 <small className="font-semibold">(사진 찍기)</small>
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                    {/* 도착한 곳: 사진 몇 장 · 더 찍기 */}
                    <div className="col-span-2 flex items-center gap-2">
                      {s.photos ? (
                        <button type="button" className="flex flex-1 cursor-pointer items-center gap-1.5 text-left" onClick={() => void showPhotos(s.seq)}>
                          {/* 방금 올린 사진은 작은 사진으로 */}
                          {(thumbs[s.seq] ?? []).slice(-3).map((u) => (
                            // eslint-disable-next-line @next/next/no-img-element -- 휴대폰 안 미리 보기 (blob 주소)
                            <img key={u} src={u} alt="올린 사진" className="size-11 rounded-md border border-[#9fd8b4] object-cover" />
                          ))}
                          <span className="text-[15px] font-bold text-[#166534]">사진 {s.photos}장 · 보기</span>
                        </button>
                      ) : (
                        <span className="flex-1 text-[15px] font-bold text-[#b91c1c]">{s.noPhotoReason ? `사진 없음 · ${s.noPhotoReason}` : "사진 없음"}</span>
                      )}
                      <button type="button" disabled={busy} className={`${smallBtn} flex-none px-4`} onClick={() => takePhoto(s.seq, false)}>
                        사진 더 찍기
                      </button>
                    </div>
                    <button type="button" disabled={busy} className={`${bigBtn} col-span-2 bg-[#16a34a] text-[18px] text-white`} onClick={() => leave(s, pendingAfter(i))}>
                      {pendingAfter(i) ? "출발 · 다음 곳 안내" : lastTrip ? "하차 완료 · 퇴근" : "출발 · 창고로"}
                    </button>
                    </>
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
                    {/* 현장 전화: 걸 수 있는 번호일 때만. 없거나 잘못된 번호면 '연락처 없음' + 사무실 번호 */}
                    {callableNumber(s.tel) ? (
                      <a className={smallBtn} href={`tel:${callableNumber(s.tel)}`}>
                        📞 현장 전화
                      </a>
                    ) : view.officeTel ? (
                      <a className={`${smallBtn} border border-[#f5c76a] bg-[#fff8e6] text-[#8a5a00]`} href={`tel:${view.officeTel}`} title="현장 연락처가 없거나 걸 수 없는 번호예요">
                        연락처 없음 · 📞 사무실에 묻기
                      </a>
                    ) : (
                      <span className={`${smallBtn} border border-[#f5c76a] bg-[#fff8e6] text-[#8a5a00]`}>연락처 없음 · 사무실에 물어보세요</span>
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
            <div className="px-2.5 py-8 text-center font-bold text-[#166534]">오늘 배송 끝! 수고하셨습니다.</div>
          ))}
      </main>
      <div className="pb-8" />
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[5] -translate-x-1/2 rounded-full bg-[#14202e] px-4 py-2.5 text-[14px] whitespace-nowrap text-white">{toast}</div>
      )}
    </DriverShell>
  );
}

/** 오늘 일정 한 장: 운행마다 창고 → 배송지 → 복귀/퇴근, 사이 쉬는 시간. 시각은 예상 */
function DayPlanSheet({ plan, driver, nowTrip, onClose }: { plan: DayPlanTrip[]; driver: string; nowTrip: number; onClose: () => void }) {
  const row = "flex items-start gap-2.5 py-1.5";
  const time = "w-[52px] flex-none text-[16px] text-[#5b6b7c] tabular-nums";
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#f1f4f8]" role="dialog" aria-modal="true" aria-labelledby="day-title">
      <div className="mx-auto max-w-[520px] p-4 pb-28">
        <h2 id="day-title" className="m-0 text-[22px] font-extrabold text-[#0b2540]">
          오늘 일정
        </h2>
        <p className="mt-1 text-[15px] text-[#5b6b7c]">
          {driver} 기사님 · 운행 {plan.length}번 · 시각은 예상이에요
        </p>
        {plan.map((tr, ti) => {
          const prev = plan[ti - 1];
          const last = ti === plan.length - 1;
          return (
            <section key={tr.n} className={`mt-3 rounded-xl border bg-white p-3.5 ${tr.n === nowTrip ? "border-2 border-[#1f7ae0]" : "border-[#dde3ea]"} ${tr.done ? "opacity-55" : ""}`}>
              <h3 className="m-0 text-[17px] font-bold">
                {tr.n}번째 운행{tr.n === nowTrip && !tr.done && <span className="ml-2 rounded-full bg-[#1f7ae0] px-2 py-0.5 text-[13px] text-white">지금</span>}
                {tr.done && <span className="ml-2 text-[14px] text-[#5b6b7c]">끝남</span>}
              </h3>
              {prev && tr.start > prev.back && (
                <div className={`${row} text-[16px]`}>
                  <span className={time}>{t(prev.back)}</span>
                  <span>창고에서 싣고 쉬기 ~{t(tr.start)}</span>
                </div>
              )}
              {tr.loads.length === 0 ? (
                <div className={`${row} text-[17px]`}>
                  <span className={time}>{t(tr.start)}</span>
                  <span>창고에서 싣고 출발</span>
                </div>
              ) : (
                tr.loads.map((l, i) => (
                  <div key={i} className={`${row} text-[17px]`}>
                    <span className={time}>{i === 0 ? t(tr.start) : ""}</span>
                    <span>
                      <b>{l.name}</b>
                      {l.items.length > 0 && <span className="block text-[15px] text-[#5b6b7c]">{l.items.join(", ")}</span>}
                    </span>
                  </div>
                ))
              )}
              {tr.stops.map((s, i) => (
                <Fragment key={i}>
                  <div className={`${row} text-[17px]`}>
                    <span className={time}>{t(s.eta)}</span>
                    <span>
                      <b className="mr-1">{circled(i + 1)}</b>
                      {s.apt}
                    </span>
                  </div>
                  {s.restAfter && (
                    <div className={`${row} text-[16px]`}>
                      <span className={time}>{t(s.restAfter.from)}</span>
                      <span>쉬기 ~{t(s.restAfter.to)}</span>
                    </div>
                  )}
                </Fragment>
              ))}
              <div className={`${row} text-[16px] text-[#5b6b7c]`}>
                <span className={time}>{last ? "" : t(tr.back)}</span>
                <span>{last ? "배송 끝나면 퇴근" : "↩ 창고 도착"}</span>
              </div>
            </section>
          );
        })}
      </div>
      <div className="fixed inset-x-0 bottom-0 bg-white/95 p-3 shadow-[0_-2px_10px_rgba(0,0,0,.08)]">
        <button type="button" className={`${bigBtn} mx-auto block w-full max-w-[520px] bg-[#1f7ae0] text-[19px] text-white`} onClick={onClose}>
          시작하기
        </button>
      </div>
    </div>
  );
}

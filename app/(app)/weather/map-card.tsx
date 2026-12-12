"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { maxCells, regionInfo, slotLevel, strongerWarn, warnName, type Cell, type Level, type RegionInfo, type SnowWarn } from "@/lib/weather/engine";
import { fmt, lvText } from "@/lib/weather/forecast";
import { CODE, KOREA, LOFF } from "@/lib/weather/korea-map";
import { sigMatch } from "@/lib/weather/recipients";
import { SIGUNGU } from "@/lib/weather/sigungu-map";
import { KINDS, type RecipientKind } from "@/lib/weather/types";
import { GROUP_OF, SGG_Z, SIG_GROUPS, pickLabels } from "./sigungu-layer";
import { Flake } from "./previews";
import { useWeather } from "./store";
import { kmaTimeText, slotText } from "./_lib/display";

const LVC = ["#F3F5F8", "#B9D3F4", "#4A86DC", "#1F2A5C"]; // weather.css의 --lv0~3과 같은 값 (지역 타일 등)
/**
 * 지도 색 (팀 기준 2026-12-04): 눈 강수확률 60~69% 옅은 파랑 → 70% 이상 진한 파랑 → 대설 특보 남색. 60% 미만은 색 없음.
 * 단계(0~3)는 알림 설정의 기준(내부 알림 60% · 발송 준비 70%)을 따른다. 지역 타일과 같은 색(LVC)
 */
const shade = (lv: number) => ({ fill: LVC[lv], dark: lv >= 2 });
/** 지도 좌표(korea-map.ts와 같은 투영). 독도 = 동도·서도 가운데, 울릉도 = 섬 가운데 */
/**
 * 지도 그림 손질 (그림에서만. 지역 판단·예보·수신처는 그대로, 2026-12-04):
 * - 서쪽 먼 섬(인천 백령·대청 쪽, 전남 가거·흑산 쪽)은 그리지 않는다
 * - 울릉도·독도는 실제 위치(동해 먼 곳) 대신 남해 쪽 빈 자리(ISLE_AT)에 모아 그린다
 */
const ULL_FROM = { x: 545.2, y: 182.6 }; // 원래 울릉도 가운데
/**
 * 제주·울릉도·독도를 점선 네모 하나(ISLE_BOX)에 모아 육지 오른쪽 아래(경남·부산 아래 바다)에 그린다 (그림 위치만, 2026-12-05).
 * 예보 값·색·클릭(지역 창)·말풍선은 원래 시·도(제주 / 경북) 그대로다.
 */
const ISLE_BOX = { x: 310, y: 476, w: 132, h: 54 };
const JEJU_FROM = { x: 172.9, y: 564.6 }; // 원래 제주 왼쪽 위
const JEJU_MOVE = { dx: ISLE_BOX.x + 8 - JEJU_FROM.x, dy: ISLE_BOX.y + 9 - JEJU_FROM.y };
// 울릉도·독도는 점선 네모에서 빼서 실제 높이(울진 앞바다)에 두되, 한반도 동해안 바로 옆으로 당겨 그린다 (그림 위치만, 2026-12-05)
const ISLE_AT = { x: 430, y: 177 }; // 옮겨 그릴 울릉도 가운데
const ULL_MOVE = { dx: ISLE_AT.x - ULL_FROM.x, dy: ISLE_AT.y - ULL_FROM.y };
const subBox = (p: string) => {
  const n = [...p.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((a) => [+a[1], +a[2]]);
  return { x0: Math.min(...n.map((a) => a[0])), x1: Math.max(...n.map((a) => a[0])) };
};
const SHAPES = KOREA.f.map((f) => {
  const keep: string[] = [],
    moved: string[] = [];
  for (const sp of f.d.split("Z").filter((x) => x.trim())) {
    const b = subBox(sp);
    if ((f.c === "23" && b.x1 < 70) || (f.c === "36" && b.x1 < 120)) continue; // 서쪽 먼 섬
    if (f.c === "37" && b.x0 > 500) moved.push(sp + "Z"); // 울릉도
    else keep.push(sp + "Z");
  }
  return { ...f, d: keep.join(""), moved: moved.join("") };
});
const ULL_D = SHAPES.find((f) => f.c === "37")?.moved ?? "";
const DOKDO = { x: ISLE_AT.x + 16, y: ISLE_AT.y + 7 };
/** 처음 화면에 다 들어와야 하는 범위: 육지(서쪽 먼 섬 뺌) + 섬 상자, 둘레 여백 10 */
const CONTENT = { x: 125, y: 60, w: 330, h: 480 };
const ZMAX = 6;
/** 눈 내리기: 화면을 열 때 10초. 위치·속도는 매번 같게(서버·브라우저 그림이 같도록) 번호로 정한다 */
const FLAKES = Array.from({ length: 42 }, (_, i) => ({ left: (i * 37) % 100, delay: ((i * 53) % 40) / 10, dur: 4 + ((i * 29) % 30) / 10, size: 3 + ((i * 17) % 4) }));
type View = { z: number; cx: number | null; cy: number | null };
type Box = { x: number; y: number; w: number; h: number };
/** 지금 보이는 범위: 전국 범위(b)를 z배 확대, 가운데(cx,cy). 전국 밖으로는 나가지 않게 가운데를 묶는다 */
const viewOf = (b: Box, v: View) => {
  const w = b.w / v.z,
    h = b.h / v.z;
  const hold = (c: number, lo: number, len: number, vis: number) => Math.min(lo + len - vis / 2, Math.max(lo + vis / 2, c));
  const cx = hold(v.cx ?? b.x + b.w / 2, b.x, b.w, w),
    cy = hold(v.cy ?? b.y + b.h / 2, b.y, b.h, h);
  return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
};
/** f배 확대·축소. (fx,fy) = 지금 화면에서 고정할 점의 비율 위치(마우스 자리, 버튼은 가운데) */
const zoomed = (b: Box, v: View, f: number, fx = 0.5, fy = 0.5): View => {
  const nz = Math.min(ZMAX, Math.max(1, v.z * f));
  if (nz === v.z) return v;
  if (nz <= 1) return { z: 1, cx: null, cy: null };
  const cur = viewOf(b, v),
    ax = cur.x + fx * cur.w,
    ay = cur.y + fy * cur.h;
  return { z: nz, cx: ax + (cur.cx - ax) * (v.z / nz), cy: ay + (cur.cy - ay) * (v.z / nz) };
};
/** 강설 기간 안에서 눈 강수확률이 가장 높은 반나절 칸 (같으면 앞쪽) */
const peakSlot = (cells: { p: number }[], ev: { start: number; end: number }) => {
  let best = ev.start;
  for (let i = ev.start; i <= ev.end; i++) if (cells[i] && cells[i].p > cells[best].p) best = i;
  return best;
};
/** 단계 문구를 보일지: 내부 알림(60%)·발송 준비(70%)는 보이지 않게 함(색으로 구분). 없음·대설 특보만 글자로 */
const showsLv = (l: number) => l !== 1 && l !== 2;
const ULLEUNG = ISLE_AT;

/** 대설 특보 배지: 대설주의보 / 대설경보 (해제는 별도 표시) */
export function WarnBadge({ w }: { w: SnowWarn | null }) {
  if (!w) return null;
  if (w.status === "off")
    return (
      <span className="wbadge off" title={`기상청 대설 특보 해제 · ${kmaTimeText(w.issuedAt)} 발표`}>
        특보 해제
      </span>
    );
  return (
    <span className={`wbadge ${w.level}`} title={`기상청 ${warnName(w)} · ${kmaTimeText(w.issuedAt)} 발표`}>
      {/* 대설경보는 대설경보, 대설주의보는 대설주의보로 (2026-12-08, 지도 이름표와 같은 이름) */}
      {warnName(w)}
    </span>
  );
}

/** 강설 예보 지도 카드: 시간대 이동 · 재생 · 7일 타임라인 · 지도 · 선택 지역 상세 */
/**
 * summary: 지도 카드 위쪽에 놓는 숫자 칩 줄 (강설 예보 알림 화면이 넘겨줌)
 * timeSlot: ‹ 보는 시간 ›을 그릴 자리(페이지 제목 줄 가운데). 넘기지 않으면 지도 카드 제목 줄에 그린다. null이면 자리가 생길 때까지 기다린다
 * stamp: 지도 왼쪽 아래에 놓는 '발표 기준' 글자 (2026-12-09)
 */
export function MapCard({ summary, timeSlot, stamp }: { summary?: React.ReactNode; timeSlot?: HTMLElement | null; stamp?: React.ReactNode } = {}) {
  const W = useWeather();
  const { regions, byKey, rules, cal, win } = W;
  // 처음 보는 시간대는 오늘(지금이 오후면 오늘 오후). ‹ ›·날짜 달력·재생·7일 보기로 바꾼다
  const todaySlot = (new Date(W.data.now).getUTCHours() + 9) % 24 >= 12 ? 1 : 0;
  // 시점(slot·moved)은 store에 둔다: 지역 창·수신처 보기가 같은 시점의 눈 강수확률을 쓴다
  const { mapSlot: slot, setMapSlot: setSlot, mapMoved: moved, setMapMoved: setMoved } = W;
  // 처음(날짜를 아직 안 옮김)에는 지도 색을 3일·7일 중 가장 높은 단계로 칠해 상세 창·알림과 맞춘다.
  // ‹ ›·달력·재생·7일 보기로 날짜를 옮기면 그 시간대로 칠한다
  const dateRef = useRef<HTMLInputElement>(null);
  const ymdIso = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
  /** 달력에서 고른 날짜로 이동 (오전·오후는 지금 보던 그대로) */
  const pickDate = (iso: string) => {
    const di = cal.days.findIndex((d) => ymdIso(d[3]) === iso);
    if (di < 0) return;
    setPlaying(false);
    setMoved(true);
    setSlot(di * 2 + (slot % 2));
  };
  const [playing, setPlaying] = useState(false);
  const [timeline, setTimeline] = useState(false);
  // g: 시·군·구 보기(2배 이상 확대)에서 마우스를 올린 시·군·구 묶음 키
  const [tip, setTip] = useState<{ k: string; g?: string; x: number; y: number; w: number; h: number } | null>(null);
  // 지역 알림창: 지도에서 지역을 누르면 지도를 흐리게 하고 가운데에 띄운다. ✕·바깥 클릭·Esc로 닫는다 (처음에는 닫힌 상태)
  const [detailOpen, setDetailOpen] = useState(false);
  // 시·군·구 보기에서 누른 시·군·구 묶음 키 (null = 시·도 알림창)
  const [selSig, setSelSig] = useState<string | null>(null);
  // 마우스 정보(말풍선) 자리 (2026-12-06): 서쪽 지역(LEFT_SIDE)은 커서 오른쪽, 나머지는 커서 왼쪽 = 늘 지도 가운데 쪽.
  // 알림창이 열려 있으면 (2026-12-07) 알림창 반대쪽: 왼쪽 알림창(서쪽 지역)이면 커서 오른쪽, 오른쪽 알림창이면 커서 왼쪽.
  // 그쪽에 말풍선이 다 들어갈 자리가 없으면 커서를 덮지 않게 커서 아래(아래도 모자라면 위)로 비켜 띄우고 꼬리는 숨긴다
  const tipToR = (k: string) => (detailOpen ? LEFT_SIDE.has(W.sel) : LEFT_SIDE.has(k));
  const tipRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    const w = el.offsetWidth,
      h = el.offsetHeight,
      toR = detailOpen ? LEFT_SIDE.has(W.sel) : LEFT_SIDE.has(tip.k);
    const want = toR ? tip.x + 22 : tip.x - w - 18;
    const fits = want >= 8 && want <= tip.w - w - 8;
    const left = Math.max(8, Math.min(tip.w - w - 8, want));
    const top = fits
      ? Math.max(8, Math.min(tip.h - h - 8, tip.y - h / 2))
      : Math.max(8, tip.y + 26 + h <= tip.h - 8 ? tip.y + 26 : tip.y - h - 20);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.setProperty("--ay", `${Math.max(10, Math.min(h - 24, tip.y - top - 7))}px`);
    el.style.setProperty("--tail", fits ? "block" : "none");
  }, [tip, detailOpen, W.sel]);
  const openRegion = (k: string) => {
    W.select(k);
    setSelSig(null);
    setTip(null);
    setDetailOpen(true);
  };
  /** 시·군·구 보기에서 시·군·구를 누르면 그 시·군·구 알림창 (2026-12-09) */
  const openSig = (k: string, gk: string) => {
    W.select(k);
    setSelSig(gk);
    setTip(null);
    setDetailOpen(true);
  };
  const closeDetail = () => setDetailOpen(false);
  useEffect(() => {
    if (!detailOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDetailOpen(false);
    // 지도 빈 곳을 누르면 닫는다. 다른 지역을 누르면 닫지 않고 그 지역 알림창으로 바로 바뀐다 (2026-12-06)
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !mapRef.current?.contains(t) || t.closest("#detail, .prov, .sgg, .isle, .km-zoom")) return;
      setDetailOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [detailOpen]);

  // ───── 지도 확대·축소·이동 (2026-12-05) ─────
  // 지도 칸 크기를 재서, 전국 범위를 칸 비율에 맞게 넓힌 것을 '전국'(처음 화면)으로 쓴다: 확대해도 칸 밖으로 잘리지 않는다
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapBox, setMapBox] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ z: 1, cx: null, cy: null });
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setMapBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ar = mapBox.w && mapBox.h ? mapBox.w / mapBox.h : CONTENT.w / CONTENT.h;
  const baseW = ar > CONTENT.w / CONTENT.h ? CONTENT.h * ar : CONTENT.w,
    baseH = ar > CONTENT.w / CONTENT.h ? CONTENT.h : CONTENT.w / ar;
  const base: Box = { x: CONTENT.x + CONTENT.w / 2 - baseW / 2, y: CONTENT.y + CONTENT.h / 2 - baseH / 2, w: baseW, h: baseH };
  const vb = viewOf(base, view);
  const baseRef = useRef(base);
  useEffect(() => {
    baseRef.current = base;
  });
  // 지도 위 휠: 마우스 자리를 기준으로 확대·축소 (페이지는 스크롤하지 않음)
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const svg = el.querySelector("svg");
      if (!svg) return;
      e.preventDefault();
      const rc = svg.getBoundingClientRect();
      setView((v) => zoomed(baseRef.current, v, e.deltaY < 0 ? 1.25 : 1 / 1.25, (e.clientX - rc.left) / rc.width, (e.clientY - rc.top) / rc.height));
      setTip(null);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  // 확대 중 끌어서 이동. 4px 넘게 움직였을 때만 끌기로 보고, 끈 뒤의 클릭(지역 창 열기)은 막는다
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  // 눈 예보가 있으면 화면을 열 때 10초 동안 눈이 내린다
  const hasSnow = regions.some((r) => r.info.max >= 1);
  const [snowing, setSnowing] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSnowing(false), 10000);
    return () => clearTimeout(t);
  }, []);

  // 재생: 0칸부터 13칸까지 0.85초마다 넘기고, 끝나면 처음으로 돌아간다.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (slot >= 13) {
        setPlaying(false);
        // 끝나면 지금 시간대로 돌아간다 (2026-12-12: 3일 최고값 보기는 없앰)
        setSlot(todaySlot);
      } else setSlot(slot + 1);
    }, 850);
    return () => clearTimeout(t);
  }, [playing, slot, todaySlot, setMoved, setSlot]);

  const stop = () => setPlaying(false);
  const step = (d: number) => {
    stop();
    setMoved(true);
    setSlot((s) => Math.max(0, Math.min(13, s + d)));
  };
  const play = () => {
    if (playing) return stop();
    setTimeline(true);
    setMoved(true);
    setSlot(0);
    setPlaying(true);
  };

  const out = slot >= win;
  const lvAt = (k: string, i: number) => slotLevel(byKey[k].cells[i], rules, byKey[k].warn);
  const span = Array.from({ length: win }, (_, i) => i); // 3일=6칸, 7일=14칸
  /** 지금 칠하는 단계·예보 칸: 처음은 기간 중 가장 높은 것, 날짜를 옮기면 그 시간대 */
  const lvNow = (k: string): Level => (moved ? lvAt(k, slot) : (Math.max(0, ...span.map((i) => lvAt(k, i))) as Level));
  const cellNow = (k: string) => (moved ? byKey[k].cells[slot] : span.map((i) => byKey[k].cells[i]).reduce((a, c) => (c.p > a.p ? c : a)));
  /**
   * 이름표 앞 날짜 (2026-12-07): 처음 화면(기간 중 가장 높은 값)에서는 그 값이 나오는 반나절을 '화 오후 75%'처럼 붙인다.
   * 대설 특보는 발효(없으면 발표) 날의 요일을 '월 대설특보'처럼 붙인다 (이미 발효 중이면 오늘). 날짜를 옮기면 그 반나절 값이라 붙이지 않는다
   */
  const peakWhenC = (cs: Cell[]) => {
    const i = span.reduce((a, j) => ((cs[j]?.p ?? 0) > (cs[a]?.p ?? 0) ? j : a), 0);
    return W.cal.halfShort(i);
  };
  const peakWhen = (k: string) => peakWhenC(byKey[k].cells);
  const warnDay = (k: string) => warnDayW(byKey[k].warn);
  const warnDayW = (w: SnowWarn | null) => {
    const ymd = (w?.effectiveAt ?? w?.issuedAt ?? "").slice(0, 8);
    const d = W.cal.days.findIndex((x) => x[3] === ymd);
    return W.cal.days[d > 0 ? d : 0][1];
  };
  // 지도 칸의 값 = W.pNow (지역 창·수신처 보기와 같은 함수). cellNow 는 말풍선의 강수 종류·시점에 쓴다
  const shadeOf = (k: string) => shade(lvNow(k));

  // ───── 시·군·구 보기 (2배 이상 확대, 2026-12-09) ─────
  // 시·군·구마다 자기 예보로 칠한다(구가 있는 시는 구마다). 이름표·알림창·말풍선은 시 하나로 묶는다(수원시 = 구 4개)
  const sggMode = view.z >= SGG_Z;
  const sigOf = (k: string, n: string) => W.agg[k]?.sigs.find((x) => x.name === n);
  const lvOfCells = (cells: Cell[], warn: SnowWarn | null): Level =>
    moved ? slotLevel(cells[slot], rules, warn) : (Math.max(0, ...span.map((i) => slotLevel(cells[i], rules, warn))) as Level);
  // 알림 대상 = 지역 알림창과 같은 기준(아직 승인 안 한 보낼 곳)을 시·군·구로 나눈 값
  const sendLists = new Map<string, ReturnType<typeof W.target>["list"]>();
  const sendList = (k: string, kd: RecipientKind) => {
    const key = `${k}|${kd}`;
    let l = sendLists.get(key);
    if (!l) {
      l = W.sendable(k, kd) && !W.isDone(k, kd, W.bstage) ? W.target(k, kd).list : [];
      sendLists.set(key, l);
    }
    return l;
  };
  const sigViews: SigView[] = sggMode
    ? SIG_GROUPS.flatMap((g) => {
        const ss = g.members.map((m) => sigOf(g.k, m.n)).filter((x) => !!x);
        if (!ss.length) return [];
        const cells = maxCells(ss.map((x) => x.cells));
        const warn = ss.reduce<SnowWarn | null>((w, x) => strongerWarn(w, x.warn), null);
        const names = new Set(ss.map((x) => x.name));
        const remain = Object.fromEntries(KINDS.map((kd) => [kd, sendList(g.k, kd).filter((r) => sigMatch(r.sigungu, names)).length])) as Record<RecipientKind, number>;
        const mv = g.k === "jeju" ? JEJU_MOVE : g.name === "울릉군" ? ULL_MOVE : { dx: 0, dy: 0 };
        return [{ gk: g.gk, k: g.k, label: g.dup ? `${byKey[g.k].n} ${g.name}` : g.name, cells, warn, info: regionInfo(cells, win, rules, warn, W.fromSlot), lv: lvOfCells(cells, warn), p: W.pNow(cells), remain, x: g.x + mv.dx, y: g.y + mv.dy, a: g.a }];
      })
    : [];
  const sigByKey = new Map(sigViews.map((v) => [v.gk, v]));
  const selG = sggMode && selSig ? (sigByKey.get(selSig) ?? null) : null;
  const sumRemain = (v: SigView) => v.remain.apt + v.remain.gov + v.remain.etc;
  /** 이름표 두 번째 줄: 시·도 이름표와 같은 규칙 (처음 화면은 '목 오후 75%' · '수 대설주의보', 날짜를 옮기면 값만) */
  const sigLine2 = (v: SigView) =>
    v.lv === 3 && v.warn
      ? { when: moved ? "" : warnDayW(v.warn), text: warnName(v.warn) }
      : v.p >= rules.pop1
        ? { when: moved ? "" : peakWhenC(v.cells), text: `${v.p}%` }
        : { when: "", text: "" };
  // 이름표는 60% 이상·대설 특보 시·군·구만. 겹치면 누른 곳 → 거래처(알림 대상) 있는 곳 → 특보 → 넓은 곳 순으로 자리를 잡고 나머지는 숨긴다
  const sigLabels = sggMode
    ? pickLabels(
        sigViews
          .filter((v) => v.lv >= 1)
          .sort((a, b) => Number(b.gk === selSig) - Number(a.gk === selSig) || Number(sumRemain(b) > 0) - Number(sumRemain(a) > 0) || Number(b.lv === 3) - Number(a.lv === 3) || b.a - a.a)
          .map((v) => {
            const l2 = sigLine2(v);
            return { gk: v.gk, x: v.x, y: v.y, l1: v.label, l2: `${l2.when} ${l2.text}`.trim() };
          }),
        view.z,
      )
    : new Set<string>();
  // 누른 시·군·구(구가 있는 시는 구 전부)를 맨 위에 그려 굵은 테두리가 가려지지 않게 한다
  const sigShapes = sggMode ? [...SIGUNGU].sort((a, b) => Number(GROUP_OF.get(`${a.k}|${a.n}`) === selG?.gk) - Number(GROUP_OF.get(`${b.k}|${b.n}`) === selG?.gk)) : [];
  const counts = Array.from({ length: 14 }, (_, i) => regions.filter((r) => lvAt(r.k, i) >= 2).length);
  const mx = Math.max(1, ...counts);
  const midSlot = regions.some((r) => r.cells[slot].src === "mid");
  // 화면 글자(UI 통일 3단계): '2026-12-11 (금) 오전'
  const slotTxtOf = (i: number) => slotText(cal.days[i >> 1][3], i % 2 === 1);
  const slotTxt = slotTxtOf(slot);

  // 선택 지역을 맨 위에 그려 테두리가 가려지지 않게 한다.
  const shapes = [...SHAPES].sort((a, b) => Number(CODE[a.c] === W.sel) - Number(CODE[b.c] === W.sel));
  // 말풍선: 시·군·구 보기에서는 그 시·군·구 묶음 값, 아니면 시·도 값
  const tipSig = tip?.g ? sigByKey.get(tip.g) : undefined;
  const tipReg = tip ? (tipSig ? { k: tip.k, n: tipSig.label, cells: tipSig.cells, warn: tipSig.warn, info: tipSig.info } : byKey[tip.k]) : null;
  const tipLv: Level = tipSig ? tipSig.lv : tip ? lvNow(tip.k) : 0;
  const tipCell = tipSig ? (moved ? tipSig.cells[slot] : span.map((i) => tipSig.cells[i]).reduce((a, c) => (c.p > a.p ? c : a))) : tipReg ? cellNow(tipReg.k) : undefined;
  const tipRemain = tipSig ? sumRemain(tipSig) : tip ? W.remainOf(tip.k) : 0;

  // ‹ 보는 시간 › (날짜를 누르면 달력). 강설 예보 알림 화면에서는 페이지 제목 줄 가운데에 그린다 (2026-12-09)
  const kmTime = (
    <div className="km-time">
      <button className="km-rnd" aria-label="이전 시간대" disabled={slot === 0} onClick={() => step(-1)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
      {/* 날짜를 누르면 달력이 열려 7일 안에서 날짜를 고른다 */}
      <button
        type="button"
        className="km-date"
        id="slotLbl"
        title="날짜를 눌러 달력에서 고르기"
        onClick={() => {
          const el = dateRef.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            el.focus();
          }
        }}
      >
        {slotTxt}
      </button>
      <input
        ref={dateRef}
        type="date"
        className="km-date-in"
        aria-label="날짜 고르기"
        tabIndex={-1}
        min={ymdIso(cal.days[0][3])}
        max={ymdIso(cal.days[cal.days.length - 1][3])}
        value={ymdIso(cal.days[slot >> 1][3])}
        onChange={(e) => pickDate(e.target.value)}
      />
      <button className="km-rnd" aria-label="다음 시간대" disabled={slot === 13} onClick={() => step(1)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );

  return (
    <div className="card">
      {/* 제목 줄: 왼쪽 '강설 예보 지도'(가장 크게) · (timeSlot이 없을 때만) 가운데 ‹ 보는 시간 › · 오른쪽 7일 재생 / 7일 보기 */}
      <div className="card-h km-head">
        <div className="km-title">
          <h2>
            <span className="wx-no">1</span>강설 예보 지도
          </h2>
        </div>
        {timeSlot === undefined ? kmTime : timeSlot && createPortal(kmTime, timeSlot)}
        <div className="km-ctrl">
          {/* 7일 재생은 '7일 보기'를 펼쳤을 때만 보인다 */}
          {timeline && (
            <button className={`km-play ${playing ? "on" : ""}`} id="kmPlay" title="7일 예보를 차례로 재생" onClick={play}>
              <i>
                {playing ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                )}
              </i>
              {playing ? `재생 중 ${slot + 1}/14` : "7일 재생"}
            </button>
          )}
          <button
            className={`km-link ${timeline ? "on" : ""}`}
            id="kmToggle"
            aria-expanded={timeline}
            onClick={() => {
              // 7일 보기를 접으면 재생 버튼도 사라지므로 재생 중이면 멈춘다
              if (timeline) stop();
              setTimeline(!timeline);
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
              <path d="M3.5 10h17M8 3v4M16 3v4" />
            </svg>
            7일 보기
            <svg className="tgl" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>
      <div className="km-sum">
        {summary}
        {/* 지도 색 설명 (2026-12-09 범례_02안): 116 아래 옅은 선 밑에 한 줄. '눈 강수확률' 묶음 | '특보' 묶음(남색 칸 + 경보·주의보 점). 자세한 뜻은 마우스를 올리면 보인다 */}
        <span className="km-legend km-legend-row">
          <span className="g">눈 강수확률</span>
          {[
            [LVC[1], `${rules.pop1}~${rules.pop2 - 1}%`, `내부 알림: 눈 강수확률 ${rules.pop1}~${rules.pop2 - 1}%`],
            [LVC[2], `${rules.pop2}% 이상`, `발송 준비: 눈 강수확률 ${rules.pop2}% 이상`],
          ].map(([bg, label, t]) => (
            <span key={label} title={t}>
              <i style={{ background: bg }} />
              {label}
            </span>
          ))}
          <span className="sep" />
          <span className="g">특보</span>
          <span title="대설 특보: 기상청 특보 (확률과 관계없이 발송 준비)">
            <i style={{ background: LVC[3] }} />
            대설 특보
          </span>
          <span title="대설경보 지역 (지도 이름표·목록의 분홍 점)">
            <b className="wdot w" />
            대설경보
          </span>
          <span title="대설주의보 지역 (지도 이름표·목록의 노랑 점)">
            <b className="wdot a" />
            대설주의보
          </span>
        </span>
      </div>

      <div className={`km-collapse ${timeline ? "open" : ""}`} id="kmCollapse">
        <div className="km-collapse-in">
          <div className="km-strip" id="kmStrip">
            {cal.days.map((d, di) => (
              <div className="km-day" key={di}>
                <div className={`dl2 ${di === 0 ? "today" : ""}`}>
                  {d[0]} {d[1]}
                </div>
                <div className="pair">
                  {[0, 1].map((h) => {
                    const i = di * 2 + h,
                      c = counts[i];
                    return (
                      <button
                        key={h}
                        className={`slot ${i === slot ? "on" : ""} ${i >= win ? "out" : ""}`}
                        title={`${slotTxtOf(i)} · 발송 준비 ${c}개 시·도`}
                        onClick={() => {
                          stop();
                          setMoved(true);
                          setSlot(i);
                        }}
                      >
                        <span className="c">{c || ""}</span>
                        <span className="fill" style={{ height: `${(c / mx) * 62}%` }} />
                        <span className={`h ${c ? "" : "z"}`}>{h ? "오후" : "오전"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card-b">
        <div className="kmtop" id="km">
          <div className={`km-map ${out ? "dim" : ""} ${detailOpen ? "ov-open" : ""} ${view.z > 1 ? "zoomed" : ""}`} id="kmMap" ref={mapRef}>
            <svg
              id="kmSvg"
              viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
              role="img"
              aria-label="대한민국 시·도별 강설 예보 지도 (울릉도·독도 포함)"
              style={{ "--kz": view.z } as React.CSSProperties}
              onPointerDown={(e) => {
                if (view.z <= 1) return;
                drag.current = { x: e.clientX, y: e.clientY, cx: vb.cx, cy: vb.cy, moved: false };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const dx = e.clientX - d.x,
                  dy = e.clientY - d.y;
                if (!d.moved && Math.hypot(dx, dy) < 4) return;
                if (!d.moved) {
                  d.moved = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                const rc = e.currentTarget.getBoundingClientRect();
                setView((v) => ({ ...v, cx: d.cx - (dx * vb.w) / rc.width, cy: d.cy - (dy * vb.h) / rc.height }));
                setTip(null);
              }}
              onPointerUp={() => {
                if (drag.current?.moved) dragged.current = true;
                drag.current = null;
              }}
              onClickCapture={(e) => {
                if (!dragged.current) return;
                dragged.current = false;
                e.stopPropagation();
              }}
            >
              <g>
                {/* 독도(경북 울릉군): 지도 자료에 없어 따로 그린다. 위치는 제주·울릉도 경계로 맞춘 같은 투영식으로 계산 (동도 131.87°E 37.24°N) */}
                <circle
                  className={`isle ${W.sel === "gyeongbuk" ? "sel" : ""}`}
                  cx={DOKDO.x}
                  cy={DOKDO.y}
                  r="2.6"
                  fill={shadeOf("gyeongbuk").fill}
                  onClick={() => openRegion("gyeongbuk")}
                  onMouseMove={(ev) => {
                    const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                    setTip({ k: "gyeongbuk", x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                  }}
                  onMouseLeave={() => setTip(null)}
                >
                  <title>독도 (경북 울릉군)</title>
                </circle>
                {/* 옮겨 그린 울릉도 (경북) */}
                <path
                  className={`prov ${W.sel === "gyeongbuk" ? "sel" : ""}`}
                  d={ULL_D}
                  transform={`translate(${ULL_MOVE.dx} ${ULL_MOVE.dy})`}
                  fill={shadeOf("gyeongbuk").fill}
                  onClick={() => openRegion("gyeongbuk")}
                  onMouseMove={(ev) => {
                    const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                    setTip({ k: "gyeongbuk", x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                  }}
                  onMouseLeave={() => setTip(null)}
                />
                {shapes.map((f) => {
                  const k = CODE[f.c];
                  return (
                    <path
                      key={f.c}
                      className={`prov ${k === W.sel ? "sel" : ""}`}
                      d={f.d}
                      transform={f.c === "39" ? `translate(${JEJU_MOVE.dx} ${JEJU_MOVE.dy})` : undefined}
                      fill={shadeOf(k).fill}
                      onClick={() => openRegion(k)}
                      onMouseMove={(ev) => {
                        const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                        setTip({ k, x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                      }}
                      onMouseLeave={() => setTip(null)}
                    />
                  );
                })}
              </g>
              {sggMode && (
                <>
                  {/* 시·군·구 보기: 시·군·구마다 자기 예보로 칠한다 (시·도 색 위에 덮음) */}
                  <g>
                    {sigShapes.map((sh) => {
                      const sig = sigOf(sh.k, sh.n);
                      const gk = GROUP_OF.get(`${sh.k}|${sh.n}`) ?? "";
                      const l = sig ? lvOfCells(sig.cells, sig.warn) : 0;
                      const mv = sh.k === "jeju" ? JEJU_MOVE : sh.n === "울릉군" ? ULL_MOVE : null;
                      return (
                        <path
                          key={`${sh.k}|${sh.n}`}
                          className={`sgg ${l === 3 ? "w" : ""}`}
                          d={sh.d}
                          transform={mv ? `translate(${mv.dx} ${mv.dy})` : undefined}
                          fill={shade(l).fill}
                          onClick={() => openSig(sh.k, gk)}
                          onMouseMove={(ev) => {
                            const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                            setTip({ k: sh.k, g: gk, x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                          }}
                          onMouseLeave={() => setTip(null)}
                        />
                      );
                    })}
                  </g>
                  {/* 시·도 경계는 굵게 덮어 어느 시·도인지 보이게 한다 */}
                  <g className="prov-ol" aria-hidden="true">
                    {shapes.map((f) => (
                      <path key={f.c} d={f.d} transform={f.c === "39" ? `translate(${JEJU_MOVE.dx} ${JEJU_MOVE.dy})` : undefined} />
                    ))}
                    <path d={ULL_D} transform={`translate(${ULL_MOVE.dx} ${ULL_MOVE.dy})`} />
                  </g>
                  {/* 누른 시·군·구 굵은 테두리 (구가 있는 시는 구 전부) */}
                  <g className="sgg-sel" aria-hidden="true">
                    {selG &&
                      sigShapes
                        .filter((sh) => GROUP_OF.get(`${sh.k}|${sh.n}`) === selG.gk)
                        .map((sh) => {
                          const mv = sh.k === "jeju" ? JEJU_MOVE : sh.n === "울릉군" ? ULL_MOVE : null;
                          return <path key={sh.n} className="sgg sel" d={sh.d} transform={mv ? `translate(${mv.dx} ${mv.dy})` : undefined} />;
                        })}
                  </g>
                </>
              )}
              <g>
                {!sggMode && KOREA.f.map((f) => {
                  const k = CODE[f.c],
                    o = LOFF[k] || [0, 0],
                    mv = f.c === "39" ? JEJU_MOVE : { dx: 0, dy: 0 },
                    lx = +(f.x + o[0] + mv.dx).toFixed(1),
                    ly = +(f.y + o[1] + mv.dy).toFixed(1);
                  const c = cellNow(k),
                    l = lvNow(k),
                    outside = !!o[2];
                  return (
                    <g key={f.c}>
                      {outside && (
                        <>
                          <line className="lead" x1={f.x} y1={f.y} x2={lx} y2={ly - 4} />
                          <circle className="dot" cx={f.x} cy={f.y} r="2.2" />
                        </>
                      )}
                      <text className={`lbl ${shadeOf(k).dark && !outside ? "inv" : ""}`} x={lx} y={ly} textAnchor="middle">
                        <tspan className="n" x={lx}>
                          {byKey[k].n}
                        </tspan>
                        <tspan className="p" x={lx} dy={14 / view.z}>
                          {/* 경보·주의보 색 점 (2026-12-09): 막대형 목록과 같은 표시. 경보 분홍 · 주의보 노랑 */}
                          {l === 3 && byKey[k].warn && <tspan className={`wdot ${byKey[k].warn!.level === "warning" ? "w" : "a"}`}>● </tspan>}
                          {!moved && (l === 3 || c.p >= 60) && <tspan className="pw">{l === 3 ? warnDay(k) : peakWhen(k)} </tspan>}
                          {l === 3 ? (byKey[k].warn ? warnName(byKey[k].warn) : "대설특보") : c.p >= 60 ? c.p + "%" : ""}
                        </tspan>
                      </text>
                    </g>
                  );
                })}
                {/* 시·군·구 이름표: 60% 이상·대설 특보만, 겹치는 것은 숨김 (더 확대하면 보임) */}
                {sggMode &&
                  sigViews
                    .filter((v) => sigLabels.has(v.gk))
                    .map((v) => {
                      const l2 = sigLine2(v);
                      return (
                        <text key={v.gk} className={`lbl ${v.lv === 3 ? "inv" : ""}`} x={v.x} y={v.y} textAnchor="middle">
                          <tspan className="n" x={v.x}>
                            {v.label}
                          </tspan>
                          <tspan className="p" x={v.x} dy={13 / view.z}>
                            {v.lv === 3 && v.warn && <tspan className={`wdot ${v.warn.level === "warning" ? "w" : "a"}`}>● </tspan>}
                            {l2.when && <tspan className="pw">{l2.when} </tspan>}
                            {l2.text}
                          </tspan>
                        </text>
                      );
                    })}
                {/* 섬 이름: 울릉도는 경북 경계 자료 안에 있고, 독도는 위에서 따로 그린 점 */}
                <text className="lbl isl" x={ULLEUNG.x} y={ULLEUNG.y - 9} textAnchor="middle">
                  <tspan className="n">울릉도</tspan>
                </text>
                <text className="lbl isl" x={DOKDO.x} y={DOKDO.y + 16} textAnchor="middle">
                  <tspan className="n">독도</tspan>
                </text>
              </g>
            </svg>
            {sggMode && (
              <div className="km-mode">
                <b>시·군·구 보기</b> · {view.z.toFixed(1)}배 확대 <span>(축소하면 시·도로 돌아감)</span>
              </div>
            )}
            {stamp && <div className="km-stamp">{stamp}</div>}
            {/* 확대·축소 버튼 한 묶음 (지도 위 휠로도 확대·축소, 확대 중에는 끌어서 이동). 끝까지 축소하면 처음 전국 화면 */}
            <div className="km-zoom">
              <button type="button" aria-label="확대" title="확대" disabled={view.z >= ZMAX} onClick={() => setView((v) => zoomed(base, v, 1.5))}>
                +
              </button>
              <button type="button" aria-label="축소" title="축소" disabled={view.z <= 1} onClick={() => setView((v) => zoomed(base, v, 1 / 1.5))}>
                −
              </button>
            </div>
            {snowing && hasSnow && (
              <div className="km-snow" aria-hidden="true">
                {FLAKES.map((fl, i) => (
                  <i key={i} style={{ left: `${fl.left}%`, width: fl.size, height: fl.size, animationDelay: `${fl.delay}s`, animationDuration: `${fl.dur}s` }} />
                ))}
              </div>
            )}
            {/* '발송 준비 n개 시·도 · 대설 특보 n곳' 칩은 뺐다(팀 요청). 72시간 밖·권역 예보 구간 안내만 남김 */}
            {(out || midSlot) && (
              <div className="km-slotbig" id="kmBig">
                <em>{out ? "3일 뒤 예보 · 미리 보기" : "권역 예보(중기예보) 구간"}</em>
              </div>
            )}
            <div
              ref={tipRef}
              className={`km-tip ${tip && tipToR(tip.k) ? "to-r" : "to-l"}`}
              id="kmTip"
              // 자리(left·top)와 꼬리 높이(--ay)는 위 useLayoutEffect 가 말풍선 크기를 재서 정한다
              style={{ opacity: tip ? 1 : 0 }}
            >
              {tipReg && tipCell && (
                <>
                  <b>{tipReg.n}</b>
                  {/* 내부 알림(60%)·발송 준비(70%) 문구는 빼고 없음·대설 특보만 */}
                  {!showsLv(tipLv) ? "" : ` · ${lvText(tipLv, rules)}`}
                  <br />
                  {moved ? slotTxt : slotTxtOf(Math.max(0, tipReg.cells.indexOf(tipCell)))}{" "}
                  {tipCell.p ? `눈 강수확률 ${tipCell.p}%` : tipCell.pAll ? `강수확률 ${tipCell.pAll}% (눈 아님)` : "강수 없음"}
                  {tipCell.sno ? ` · 신적설 ${tipCell.sno}` : ""}
                  {tipCell.src === "mid" ? " · 권역 예보" : ""}
                  {tipReg.info.ev && tipReg.info.ev.peak > 0 && (
                    <>
                      <br />
                      강설 예보 {cal.halfShort(tipReg.info.ev.start)} → {cal.halfShort(tipReg.info.ev.end)} · 최대 {tipReg.info.ev.peak}% (
                      {cal.halfShort(peakSlot(tipReg.cells, tipReg.info.ev))})
                    </>
                  )}
                  {tipReg.warn && (
                    <>
                      <br />
                      기상청 {tipReg.warn.status === "on" ? warnName(tipReg.warn) : "대설 특보 해제"} · {kmaTimeText(tipReg.warn.issuedAt)} 발표
                    </>
                  )}
                  <br />
                  {/* 실제로 보낼 곳 수(켜진 시·군·구 · 연락처 있음 · 수신거부 제외) = 지역 알림창의 '알림 대상'과 같은 값 */}
                  알림 대상 {fmt(tipRemain)}곳
                </>
              )}
            </div>
            {detailOpen && (
              <>
                <RegionDetail
                  onClose={closeDetail}
                  p={selG ? selG.p : W.pNow(byKey[W.sel].cells)}
                  when={moved ? slotTxt : `${win === 6 ? "3일" : "7일"} 중 가장 높은 값`}
                  sig={selG}
                  onBack={() => setSelSig(null)}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 지역 창. 눈 강수확률은 지도에 칠한 칸과 같은 값을 쓴다 (p): 처음은 기간 중 가장 높은 값, 날짜를 옮기면 그 시간대 값.
 * (예전에는 강설 기간 최고값이라 지도 '70%', 창 '90%'처럼 달랐다 — 2026-12-05 수정)
 */
/** 지역 알림창을 지도 왼쪽에 띄우는 서쪽 지역. 나머지(울릉도·독도가 속한 경북 포함)는 오른쪽 (2026-12-06) */
/** 시·군·구 보기의 시·군·구 묶음 값 (구가 있는 시는 구를 합친 값) */
type SigView = {
  gk: string;
  k: string;
  label: string;
  cells: Cell[];
  warn: SnowWarn | null;
  info: RegionInfo;
  lv: Level;
  p: number;
  remain: Record<RecipientKind, number>;
  x: number;
  y: number;
  a: number;
};
const LEFT_SIDE = new Set(["seoul", "incheon", "gyeonggi", "sejong", "chungnam", "jeonbuk", "gwangju", "jeonnam", "jeju"]);

/** sig: 시·군·구 보기에서 누른 시·군·구 (있으면 그 값으로 보이고, 맨 아래 '← 시·도 전체 보기'로 시·도 알림창으로 돌아간다) */
function RegionDetail({ onClose, p, when, sig = null, onBack }: { onClose: () => void; p: number; when: string; sig?: SigView | null; onBack?: () => void }) {
  const W = useWeather();
  const r = W.byKey[W.sel],
    inf = sig ? sig.info : r.info,
    warn = sig ? sig.warn : r.warn;
  // 알림 대상 = 아직 승인 안 한 보낼 곳 (묶음 발송의 '알림 대상'과 같은 값). 이미 승인한 곳은 '승인 완료'로 따로 보인다
  const ra = sig ? sig.remain.apt : W.remainOf(r.k, "apt"),
    rg = sig ? sig.remain.gov : W.remainOf(r.k, "gov"),
    re = sig ? sig.remain.etc : W.remainOf(r.k, "etc"),
    dn = sig ? 0 : W.doneOf(r.k);
  // 시·군·구에 보낼 곳이 없으면 누를 수 없게 '수신처 없음' (수신처 보기는 시·도 전체 목록을 연다)
  const drill =
    sig && ra + rg + re === 0 ? (
      <button className="btn btn-ghost drill" disabled>
        수신처 없음
      </button>
    ) : (
      <button className="btn btn-ghost drill" onClick={() => W.openDrawer(r.k)}>
        수신처 보기
      </button>
    );
  // 강설 예보가 아예 없는 지역(기간 내내 눈 강수확률 0%, 특보 없음): '강설 예보 없음'만 적는다
  const none = !inf.ev && inf.maxP === 0 && warn?.status !== "on";
  const ev = inf.ev;
  // 말풍선 꼬리: 누른 지역(지도에 칠한 모양 중 가장 큰 것)의 가운데 높이를 가리킨다. 창 위아래 끝은 넘지 않는다
  const boxRef = useRef<HTMLDivElement>(null);
  const tailRef = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const box = boxRef.current,
        tail = tailRef.current;
      const shapes = [...(box?.parentElement?.querySelectorAll<SVGGraphicsElement>(sig ? "svg .sgg.sel" : "svg .prov.sel") ?? [])].map((e) => e.getBoundingClientRect());
      if (!box || !tail || !shapes.length) return;
      const big = shapes.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
      const br = box.getBoundingClientRect(),
        k = br.height / box.offsetHeight || 1; // 창이 줄어 있으면(0.94배) 그만큼 되돌려 계산
      const y = (big.top + big.height / 2 - br.top) / k - 11;
      tail.style.top = `${Math.max(22, Math.min(box.offsetHeight - 44, y))}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  });
  return (
    <div ref={boxRef} className={`detail km-ov ${LEFT_SIDE.has(r.k) ? "ov-l" : "ov-r"}`} id="detail" role="dialog" aria-label="지역 알림">
      <svg ref={tailRef} className="km-ov-tail" width="12" height="22" aria-hidden="true">
        <path d="M-1 0 L11 11 L-1 22 Z" fill="#fff" />
        <path d="M-1 0 L11 11 L-1 22" fill="none" stroke="#DDE3EC" />
      </svg>
      <button type="button" className="x km-ov-x" aria-label="닫기" title="닫기 (Esc)" onClick={onClose}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <div className="dh">
        {/* 특보 배지(대설주의보·대설경보·특보 해제)는 지역 이름 바로 옆에 둔다 */}
        <span className="dh-l">
          <b>{sig ? sig.label : r.n}</b>
          {sig && !sig.label.startsWith(`${r.n} `) && <span className="dh-sido">{r.n}</span>}
          <WarnBadge w={warn} />
        </span>
        {/* 배지는 하나만: 특보(대설주의보·대설경보)가 발령 중이면 그 배지만, 아니면 단계 배지 */}
        <span className="dh-r">
          {/* '없음' 배지(강설 예보 없음 지역)는 보이지 않는다 (2026-12-05) */}
          {showsLv(inf.max) && inf.max !== 0 && warn?.status !== "on" && (
            <span className={`badge b${inf.max}`}>
              {inf.max === 3 && <Flake color="#fff" size={11} />}
              {lvText(inf.max, W.rules)}
            </span>
          )}
        </span>
      </div>
      {none ? (
        <div className="empty">강설 예보 없음</div>
      ) : (
        // 왼쪽 항목은 모든 지역에서 이 네 줄로 고정 (값이 없으면 '—'). 승인 완료·권역 예보는 알림 대상·신적설에 마우스를 올리면 보인다
        <dl className="dl">
          <dt>강설 기간</dt>
          <dd>{ev ? `${W.cal.halfShort(ev.start)} → ${W.cal.halfShort(ev.end)}` : "—"}</dd>
          <dt>눈 강수확률</dt>
          {/* 지도에 적힌 값과 같다. 60% 이상이면 '알림 대상'과 같은 파란색 */}
          <dd style={p >= W.rules.pop1 ? { color: "var(--blue)" } : undefined} title={when}>
            {p ? `${p}%` : "—"}
          </dd>
          <dt>기상청 신적설</dt>
          <dd title={ev?.mid ? "권역 예보(중기예보) 포함" : undefined}>{ev?.sno ?? "—"}</dd>
          <dt>알림 대상</dt>
          {/* 보이는 눈 강수확률이 발송 준비 기준(기본 70%) 미만이면 '—' (60~69%는 내부 알림만 · 대설 특보 지역은 그대로 곳 수) — 2026-12-07 */}
          {p < W.rules.pop2 && warn?.status !== "on" ? (
            <dd>—</dd>
          ) : (
            <dd
              style={{ color: "var(--blue)" }}
              title={`아직 승인 안 한 보낼 곳 · 아파트 ${fmt(ra)} · 관공서 ${fmt(rg)} · 기타 ${fmt(re)}${dn ? ` · 승인 완료 ${fmt(dn)}곳` : ""}`}
            >
              {fmt(ra + rg + re)}곳
            </dd>
          )}
        </dl>
      )}
      {drill}
      {sig && onBack && (
        <button type="button" className="btn btn-ghost km-ov-back" onClick={onBack}>
          ← {r.n} 전체 보기
        </button>
      )}
    </div>
  );
}

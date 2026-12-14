"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLng } from "../_lib/types";
import { DEPOT } from "../_lib/regions";

// 카카오맵에 창고, 배송지 번호, 차량별 노선을 그린다.
// 키: NEXT_PUBLIC_KAKAO_MAP_KEY (카카오 디벨로퍼스 JavaScript 키). JavaScript SDK 도메인에 이 사이트 주소가 등록돼 있어야 한다.

export type MapVehicle = {
  id: string;
  color: string;
  path: [number, number][];
  stops: { coord: LatLng; label: string; title: string }[];
};

/* eslint-disable @typescript-eslint/no-explicit-any -- 카카오맵 SDK 는 타입 정의를 주지 않는다 */
declare global {
  interface Window {
    kakao?: any;
  }
}

const KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
let loading: Promise<void> | null = null;

function loadKakao(): Promise<void> {
  if (window.kakao?.maps?.LatLng) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}&autoload=false`;
    s.async = true;
    s.onload = () => window.kakao.maps.load(() => resolve());
    s.onerror = () => {
      loading = null;
      reject(new Error("카카오맵을 불러오지 못했습니다. JavaScript 키와 SDK 도메인 등록을 확인해 주세요."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** 지도를 못 띄웠을 때 화면 문구 */
const MAP_FAIL = "지도를 불러오지 못했습니다. 배차는 그대로 쓸 수 있어요.";

type Placed = { x: number; y: number; w: number; h: number };
const hit = (a: Placed, b: Placed) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

/**
 * 이름표 겹침 풀기: 화면 위치(px)로 보고, 먼저 놓은 것(창고 → 번호 순)과 겹치면 가까운 빈자리로 조금 옮긴다.
 * 옮긴 이름표에는 원래 자리로 가는 얇은 선을 그려 어디인지 알 수 있게 한다. 지도를 움직이거나 확대할 때마다 다시.
 */
function spreadLabels(m: any, items: { el: HTMLElement; pos: any }[]) {
  const proj = m.getProjection();
  const placed: Placed[] = [];
  for (const it of items) {
    const p = proj.containerPointFromCoords(it.pos);
    const w = it.el.offsetWidth + 2;
    const h = it.el.offsetHeight + 2;
    let best = { dx: 0, dy: 0 };
    const free = (dx: number, dy: number) => !placed.some((b) => hit({ x: p.x + dx, y: p.y + dy, w, h }, b));
    if (!free(0, 0)) {
      search: for (let r = 1; r <= 6; r++) {
        for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
          const dx = (ax * (w + h)) / 2 * r * 0.6;
          const dy = ay * h * r * 0.9;
          if (free(dx, dy)) {
            best = { dx, dy };
            break search;
          }
        }
      }
    }
    placed.push({ x: p.x + best.dx, y: p.y + best.dy, w, h });
    it.el.style.transform = best.dx || best.dy ? `translate(${Math.round(best.dx)}px, ${Math.round(best.dy)}px)` : "";
    const lead = it.el.querySelector<HTMLElement>("[data-lead]");
    if (lead) {
      const len = Math.hypot(best.dx, best.dy);
      lead.style.display = len > 0 ? "block" : "none";
      lead.style.width = `${len}px`;
      lead.style.transform = `rotate(${(Math.atan2(-best.dy, -best.dx) * 180) / Math.PI}deg)`;
    }
  }
}

/** 옮겨졌을 때 원래 자리를 가리키는 선 (이름표 가운데에서 시작) */
function withLead(el: HTMLElement, color: string) {
  el.style.position = "relative";
  const lead = document.createElement("span");
  lead.dataset.lead = "";
  lead.style.cssText = `display:none;position:absolute;left:50%;top:50%;height:2px;background:${color};transform-origin:0 50%;z-index:-1;pointer-events:none`;
  el.appendChild(lead);
}

export function KakaoMap({
  depots,
  vehicles,
  focusId,
  onPickVehicle,
}: {
  /** 창고 (이름 표시). 비면 표시 없이 코드의 창고 자리를 처음 가운데로 */
  depots: { name: string; coord: LatLng }[];
  vehicles: MapVehicle[];
  focusId: string | null;
  onPickVehicle?: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const drawn = useRef<any[]>([]);
  // 겹침 풀기 대상 이름표 (놓는 순서 = 먼저 자리 잡는 순서)
  const labels = useRef<{ el: HTMLElement; pos: any }[]>([]);
  // 화면에는 담당자용 쉬운 말만. 원인(키 · SDK 도메인 등록)은 개발자 콘솔에 남긴다
  const [error, setError] = useState<string | null>(KEY ? null : MAP_FAIL);
  useEffect(() => {
    if (!KEY) console.warn("지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 없어 지도를 표시하지 않습니다.");
  }, []);
  const [ready, setReady] = useState(false);
  const pick = useRef(onPickVehicle);
  useEffect(() => {
    pick.current = onPickVehicle;
  });

  const center = depots[0]?.coord ?? DEPOT.coord;
  useEffect(() => {
    if (!KEY) return;
    let cancelled = false;
    loadKakao()
      .then(() => {
        if (cancelled || !box.current) return;
        const k = window.kakao.maps;
        map.current = new k.Map(box.current, { center: new k.LatLng(center.lat, center.lng), level: 9 });
        map.current.addControl(new k.ZoomControl(), k.ControlPosition.RIGHT);
        k.event.addListener(map.current, "idle", () => spreadLabels(map.current, labels.current));
        setReady(true);
      })
      .catch((e: Error) => {
        console.warn(e.message);
        if (!cancelled) setError(MAP_FAIL);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 가운데만 (창고가 바뀌어도 지도를 다시 만들지 않는다)
  }, []);

  useEffect(() => {
    if (!ready || !map.current) return;
    const k = window.kakao.maps;
    drawn.current.forEach((o) => o.setMap(null));
    drawn.current = [];
    labels.current = [];
    const bounds = new k.LatLngBounds();
    // 창고마다 이름표 (등록한 창고 자리)
    const depotPos = depots.map((d) => new k.LatLng(d.coord.lat, d.coord.lng));
    depots.forEach((d, i) => {
      bounds.extend(depotPos[i]);
      const el = document.createElement("div");
      el.textContent = `${d.name}`;
      el.style.cssText = "background:#1b2140;color:#fff;font:700 12px sans-serif;padding:4px 8px;border-radius:6px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);white-space:nowrap";
      withLead(el, "#1b2140");
      labels.current.push({ el, pos: depotPos[i] });
      const o = new k.CustomOverlay({ position: depotPos[i], content: el, zIndex: 10 });
      o.setMap(map.current);
      drawn.current.push(o);
    });

    const focusBounds = new k.LatLngBounds();
    for (const v of vehicles) {
      // 노선 하나를 고르면 그 노선만 그린다
      if (focusId !== null && focusId !== v.id) continue;
      const dim = false;
      const line = new k.Polyline({
        path: v.path.map(([lng, lat]) => new k.LatLng(lat, lng)),
        strokeWeight: dim ? 3 : 5,
        strokeColor: v.color,
        strokeOpacity: dim ? 0.15 : 0.85,
        strokeStyle: "solid",
      });
      line.setMap(map.current);
      k.event.addListener(line, "click", () => pick.current?.(v.id));
      drawn.current.push(line);
      for (const s of v.stops) {
        const pos = new k.LatLng(s.coord.lat, s.coord.lng);
        bounds.extend(pos);
        if (focusId === v.id) focusBounds.extend(pos);
        const el = document.createElement("div");
        el.title = s.title;
        el.textContent = s.label;
        el.style.cssText = `background:${v.color};color:#fff;font:700 11px sans-serif;min-width:22px;height:22px;padding:0 4px;border-radius:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);cursor:pointer;opacity:${dim ? 0.35 : 1}`;
        el.onclick = () => pick.current?.(v.id);
        withLead(el, v.color);
        labels.current.push({ el, pos });
        const o = new k.CustomOverlay({ position: pos, content: el, zIndex: dim ? 1 : 5 });
        o.setMap(map.current);
        drawn.current.push(o);
      }
    }
    if (focusId && !focusBounds.isEmpty()) {
      depotPos.forEach((p) => focusBounds.extend(p));
      map.current.setBounds(focusBounds);
    } else if (vehicles.length) {
      map.current.setBounds(bounds);
    }
    // 지도가 안 움직였으면 idle 이 안 오므로 한 번 직접 (이름표가 그려진 뒤 크기를 잰다)
    const t = window.setTimeout(() => spreadLabels(map.current, labels.current), 0);
    return () => window.clearTimeout(t);
  }, [ready, vehicles, focusId, depots]);

  return (
    <div className="relative h-full min-h-[480px] w-full overflow-hidden rounded-card border border-line bg-canvas">
      <div ref={box} className="absolute inset-0" />
      {error && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center text-body text-muted">{error}</p>}
    </div>
  );
}

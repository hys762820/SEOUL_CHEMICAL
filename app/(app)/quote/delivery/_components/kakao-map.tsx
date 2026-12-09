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
  const [error, setError] = useState<string | null>(KEY ? null : "지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 없어 지도를 표시하지 않습니다.");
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
        setReady(true);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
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
    const bounds = new k.LatLngBounds();
    // 창고마다 이름표 (등록한 창고 자리)
    const depotPos = depots.map((d) => new k.LatLng(d.coord.lat, d.coord.lng));
    depots.forEach((d, i) => {
      bounds.extend(depotPos[i]);
      const el = document.createElement("div");
      el.textContent = `🏭 ${d.name}`;
      el.style.cssText = "background:#1b2140;color:#fff;font:700 12px sans-serif;padding:4px 8px;border-radius:6px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);white-space:nowrap";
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
  }, [ready, vehicles, focusId, depots]);

  return (
    <div className="relative h-full min-h-[480px] w-full overflow-hidden rounded-lg border border-line bg-canvas">
      <div ref={box} className="absolute inset-0" />
      {error && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center text-[13px] text-muted">{error}</p>}
    </div>
  );
}

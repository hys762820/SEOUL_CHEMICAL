"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { REGION_META } from "@/lib/weather/forecast";
import type { Rules } from "@/lib/weather/settings";
import type { AlertRow } from "@/lib/weather/types";
import { ackAction, bellAction } from "../actions";
import { AlertText } from "../alert-text";
import "../weather.css";

/**
 * 기상알림 밖의 탭(시장동향·입찰·견적·배차 등)에도 같은 종 버튼과 내부 알림 목록을 보여 준다 (2026-12-05).
 * 모양·자리·문구는 기상 화면의 종(alert-popup.tsx)과 같다. 기상알림 화면 안에서는 그쪽 종이 보이므로 여기서는 그리지 않는다.
 * - 알림은 20초마다 서버에서 받아 온다 (bellAction · 로그인·허용 목록 확인)
 * - [확인]·[모두 확인]은 공동 확인 (기상 화면과 같은 ackAction)
 * - [발송 준비 열기]·[지역 보기]는 강설 예보 화면으로 이동한다
 */
const POLL_MS = 20_000;
const ORDER = Object.fromEntries(REGION_META.map((m, i) => [m.k, i]));
const rank = (a: AlertRow) => (a.source === "wrn" && a.level !== "off" ? 0 : a.level === "2" ? 1 : a.level === "off" ? 2 : 3);

export function GlobalBell() {
  const path = usePathname();
  const router = useRouter();
  const onWeather = path === "/weather" || path.startsWith("/weather/");
  const [data, setData] = useState<{ alerts: AlertRow[]; issuedLabel: string; rules: Rules } | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(() => new Set());
  const [folded, setFolded] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const d = await bellAction();
      if (d) setData(d);
    } catch {}
  }, []);
  useEffect(() => {
    if (onWeather) return;
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [onWeather, refresh]);

  if (onWeather || !data) return null;
  const list = data.alerts.filter((a) => !a.ackedBy && !hidden.has(a.id));
  if (!list.length) return null;
  const rows = [...list].sort((a, b) => rank(a) - rank(b) || (ORDER[a.regionKey] ?? 99) - (ORDER[b.regionKey] ?? 99));
  const need = rows.filter((a) => rank(a) < 2).length;

  const ack = async (ids: number[]) => {
    setHidden((h) => new Set([...h, ...ids]));
    await ackAction(ids);
    refresh();
  };

  return (
    <div className="wx">
      {folded ? (
        <button
          className="apop-bell"
          onClick={() => setFolded(false)}
          aria-label={`내부 알림 ${rows.length}건${need ? `, 승인 필요 ${need}건` : ""} 펼치기`}
          title={`내부 알림 ${rows.length}건${need ? ` · 승인 필요 ${need}` : ""}`}
        >
          {/* 2026-12-09 홈 대시보드와 맞춘 남색 선 종(기상 담당 허락, minji 변경). 예전 노란 칠 종은 뺐다 */}
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1f2a61" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 8.5a6 6 0 0 1 12 0c0 4.6 1.6 6.6 2.4 7.4a.6.6 0 0 1-.4 1.1H4a.6.6 0 0 1-.4-1.1C4.4 15.1 6 13.1 6 8.5z" />
            <path d="M10 20a2.2 2.2 0 0 0 4 0" />
          </svg>
          {need > 0 && <span className="apop-need">{need > 99 ? "99+" : need}</span>}
        </button>
      ) : (
        <div className="apop" role="alertdialog" aria-label="내부 알림">
          <div className="apop-h">
            <div className="apop-t">
              <b>🔔 내부 알림 {rows.length}건</b>
              <span className="apop-iss">{data.issuedLabel} 발표</span>
            </div>
            <div className="btns">
              <button className="mini" onClick={() => ack(rows.map((a) => a.id))}>
                모두 확인
              </button>
              <button className="x" aria-label="접기" title="접기 (확인하지 않고 작게)" onClick={() => setFolded(true)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>
          {rows.map((a) => {
            const prepare = rank(a) < 2;
            const cls = a.source === "wrn" ? (a.level === "off" ? "off" : "wrn") : `l${a.level}`;
            return (
              <div key={a.id} className={`apop-row ${cls}`}>
                <p>
                  <AlertText a={a} rules={data.rules} />
                </p>
                <div className="btns">
                  <button className="mini" onClick={() => ack([a.id])}>
                    확인
                  </button>
                  <button className={`mini ${prepare ? "go" : ""}`} onClick={() => router.push("/weather")}>
                    {prepare ? "발송 준비 열기" : "지역 보기"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

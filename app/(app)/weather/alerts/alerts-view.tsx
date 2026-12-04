"use client";

import { useState } from "react";
import { dateTxt, hm } from "@/lib/weather/forecast";
import type { AlertRow } from "@/lib/weather/types";
import { AlertText } from "../alert-text";
import { SampleToggle } from "../status-bar";
import { useWeather } from "../store";

type Tab = "all" | "todo" | "done";
/** 한 페이지에 보이는 알림 수 (발송 이력과 같음) */
const PER = 8;
const TABS: [Tab, string][] = [
  ["all", "전체"],
  ["done", "확인함"],
  ["todo", "확인 안 함"],
];

const when = (iso: string) => {
  const d = new Date(iso);
  return `${dateTxt(d)} ${hm(d)}`;
};

/** 내부 알림 기록: 최근 7일 알림 · 확인 여부 · 확인한 사람 · 확인 시각 */
export function AlertsView({ rows, error }: { rows: AlertRow[]; error: string | null }) {
  const W = useWeather();
  const [tab, setTab] = useState<Tab>("all");
  const [page, setPage] = useState(1);
  // 이 화면을 연 뒤 종 팝업에서 확인한 것도 바로 보이게, 지금 발표 알림은 화면 상태(20초마다 갱신)로 덮어쓴다
  const live = new Map(W.live.alerts.map((a) => [a.id, a]));
  const list = rows.map((a) => live.get(a.id) ?? a);
  const isDone = (a: AlertRow) => !!a.ackedBy;
  const pick = (t: Tab) => list.filter((a) => (t === "all" ? true : t === "done" ? isDone(a) : !isDone(a)));
  const all = pick(tab);
  const pages = Math.max(1, Math.ceil(all.length / PER)),
    pg = Math.min(page, pages);
  const view = all.slice((pg - 1) * PER, pg * PER);
  const from = all.length ? (pg - 1) * PER + 1 : 0,
    to = Math.min(all.length, pg * PER);

  return (
    <section>
      <div className="pagehead">
        <div>
          <h1>내부 알림</h1>
        </div>
        <div className="head-actions">
          <SampleToggle />
        </div>
      </div>
      <div className="card">
        <div className="card-b">
          {error && <div className="hint h-warn">알림 기록을 읽지 못했습니다: {error}</div>}
          <div className="htools">
            <div className="seg">
              {TABS.map(([k, l]) => (
                <button
                  key={k}
                  className={tab === k ? "on" : ""}
                  onClick={() => {
                    setTab(k);
                    setPage(1);
                  }}
                >
                  {l} <span className="tc">{pick(k).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="hist-wrap">
            <table className="hist">
              <thead>
                <tr>
                  <th style={{ width: 150 }}>뜬 시각</th>
                  <th>알림 내용</th>
                  <th style={{ width: 110 }}>확인 여부</th>
                  <th style={{ width: 200 }}>확인한 사람</th>
                  <th style={{ width: 150 }}>확인 시각</th>
                </tr>
              </thead>
              <tbody>
                {view.map((a) => (
                  <tr key={a.id}>
                    <td>{when(a.firstSeenAt)}</td>
                    <td>
                      <AlertText a={a} rules={W.rules} />
                    </td>
                    <td>{isDone(a) ? <span className="badge st-done">확인함</span> : <span className="badge st-next">확인 안 함</span>}</td>
                    <td>{a.ackedBy ?? "—"}</td>
                    <td>{a.ackedAt ? when(a.ackedAt) : "—"}</td>
                  </tr>
                ))}
                {!view.length && (
                  <tr>
                    <td colSpan={5} className="empty" style={{ textAlign: "center", padding: 28 }}>
                      {tab === "todo" ? "확인하지 않은 알림이 없습니다." : "최근 7일 동안 뜬 내부 알림이 없습니다."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="hpager">
            <span>
              알림 {all.length}건 중 {from}–{to}
            </span>
            <div>
              <button className="pg" disabled={pg <= 1} onClick={() => setPage(pg - 1)}>
                ‹
              </button>
              {Array.from({ length: pages }, (_, i) => i + 1).map((i) => (
                <button key={i} className={`pg ${i === pg ? "on" : ""}`} onClick={() => setPage(i)}>
                  {i}
                </button>
              ))}
              <button className="pg" disabled={pg >= pages} onClick={() => setPage(pg + 1)}>
                ›
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

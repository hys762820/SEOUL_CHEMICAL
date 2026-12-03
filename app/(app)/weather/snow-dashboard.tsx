"use client";

import { KINDS, type RecipientKind } from "@/lib/weather/types";
import { useRef, useState } from "react";
import { warnName } from "@/lib/weather/engine";
import { fmt } from "@/lib/weather/forecast";
import { Composer } from "./composer";
import { MapCard } from "./map-card";
import { RegionCard } from "./region-card";
import { useWeather } from "./store";

/** 강설 예보 알림 화면 (프로토타입 index.html의 '01 기상 알림' 부분과 같은 카드 순서) */
export function SnowDashboard() {
  const W = useWeather();
  const bundleRef = useRef<HTMLDivElement>(null);
  const [pulse, setPulse] = useState(0);
  const { regions, F } = W;

  const evRegs = regions.filter((r) => r.info.ev);
  const warnRegs = regions.filter((r) => r.warn?.status === "on");
  const bundles = regions.flatMap((r) => KINDS.filter((kd) => W.active(r.k, kd)).map((kd) => ({ r, kd, t: W.target(r.k, kd) })));
  const sum = (kd: RecipientKind) => bundles.filter((b) => b.kd === kd).reduce((a, b) => a + b.t.list.length, 0);
  const optout = bundles.reduce((a, b) => a + b.t.optout, 0);
  const pending = W.pendingToday();
  const w72 = W.win === 6;

  const gotoToday = () => {
    W.setPick(new Set(pending.map((p) => `${p.kind}|${p.k}`)));
    W.setTodayMode(true);
    setPulse((p) => p + 1);
    bundleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const names = (list: typeof regions) => list.map((r) => r.n).join("·");
  const warnTxt = warnRegs.map((r) => `${r.n} ${warnName(r.warn!)}`).join(", ");

  // 지도 카드 위쪽 숫자 칩 (예전 예보 요약 카드·숫자 카드 4개를 대신함). 자세한 내용은 마우스를 올리면 보인다.
  const summary = (
    <>
      <span className="kchip" title={names(evRegs) || "없음"}>
        {w72 ? "3일" : "7일"} 내 눈 예보 <b>{evRegs.length}</b>개 지역
      </span>
      <span className="kchip" title={warnTxt ? `${warnTxt} — 특보 문구 자동 추가` : "없음"}>
        대설 특보 <b>{warnRegs.length}</b>
        {warnTxt && <small> ({warnTxt})</small>}
      </span>
      <span className="kchip" title={`아파트 ${fmt(sum("apt"))} · 관공서 ${fmt(sum("gov"))} · 기타 ${fmt(sum("etc"))}${optout ? ` · 수신거부 제외 ${fmt(optout)}` : ""}`}>
        알림 대상 <b>{fmt(sum("apt") + sum("gov") + sum("etc"))}</b>곳
      </span>
      <button className="kchip warn" title="오늘 승인 대기 묶음을 묶음 발송에 담기 · 담당자 승인 후 발송" onClick={gotoToday}>
        오늘 승인 대기 <b>{pending.length}</b>건 ▸
      </button>
    </>
  );

  return (
    <section>
      <div className="pagehead">
        <div>
          <h1>강설 예보 알림</h1>
        </div>
        <div className="head-actions">
          <span className="sync">
            <i style={W.sample || F.error ? { background: "var(--amber)" } : undefined} />
            기상청 단기·중기예보 · {F.issuedLabel} 발표 기준{W.sample ? " (샘플)" : ""}
          </span>
          <div className="seg" id="winSeg">
            <button className={w72 ? "on" : ""} onClick={() => W.setWin(6)}>
              72시간
            </button>
            <button className={!w72 ? "on" : ""} onClick={() => W.setWin(14)}>
              7일
            </button>
          </div>
        </div>
      </div>

      <div className="grid">
        <div className="col-7 stack" id="wx-map">
          <MapCard summary={summary} />
        </div>
        <div className="col-5" id="wx-composer">
          <Composer />
        </div>

        <RegionCard ref={bundleRef} pulse={pulse} />
      </div>

      <div className="footnote">
        <span>
          {W.data.recipientSource === "sample" ? "※ 수신처는 가명 샘플입니다(아파트 A-0001 · 관공서 G-001 · 가짜 번호). " : ""}
          {W.data.realSend && !W.sample ? "" : W.sample && W.data.realSend ? "샘플 예보로 승인한 건은 모의 발송입니다." : "모든 발송은 모의 발송입니다."}
        </span>
        <span>데이터 출처: 기상청 단기예보·중기예보·기상특보 조회서비스(공공데이터포털){W.sample ? " — 지금은 샘플 예보" : ""}</span>
      </div>
    </section>
  );
}

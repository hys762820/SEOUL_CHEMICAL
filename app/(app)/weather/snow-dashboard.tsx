"use client";

import { KINDS, type RecipientKind } from "@/lib/weather/types";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  const [pulse] = useState(0); // 지도 위 '오늘 승인 대기' 칩을 빼면서 묶음 발송 강조는 쓰지 않음
  const { regions, F } = W;
  // 사이드 탭 '알림 설정'(/weather/settings → /weather?settings=tpl)으로 들어오면 설정 창을 띄우고 주소의 ?settings 는 지운다 (2026-12-07)
  const params = useSearchParams();
  const router = useRouter();
  const openSet = params.get("settings");
  const { setSettingsOpen } = W;
  useEffect(() => {
    if (openSet !== "tpl" && openSet !== "rule") return;
    setSettingsOpen(openSet);
    router.replace("/weather", { scroll: false });
  }, [openSet, setSettingsOpen, router]);

  const evRegs = regions.filter((r) => r.info.ev);
  const warnRegs = regions.filter((r) => r.warn?.status === "on");
  // 알림 대상 = 아직 승인 안 한 보낼 곳 (지도 말풍선·지역 창·묶음 발송과 같은 값)
  const bundles = regions.flatMap((r) => KINDS.filter((kd) => W.sendable(r.k, kd)).map((kd) => ({ r, kd, t: W.target(r.k, kd) })));
  const sum = (kd: RecipientKind) => regions.reduce((a, r) => a + W.remainOf(r.k, kd), 0);
  const optout = bundles.reduce((a, b) => a + b.t.optout, 0);
  const w72 = W.win === 6;

  const names = (list: typeof regions) => list.map((r) => r.n).join("·");
  const warnTxt = warnRegs.map((r) => `${r.n} ${warnName(r.warn!)}`).join(", ");

  // 숫자 칩 (예전 예보 요약 카드·숫자 카드 4개를 대신함). 자세한 내용은 마우스를 올리면 보인다.
  // 눈 예보·대설 특보 칩은 지역별 강설 예보 제목 줄 오른쪽에, 알림 대상 칩은 지도 카드 위쪽에 둔다 (2026-12-09)
  const regionSummary = (
    <>
      <span className="kchip" title={names(evRegs) || "없음"}>
        {w72 ? "3일" : "7일"} 내 눈 예보 <b>{evRegs.length}</b>개 지역
      </span>
      <span className="kchip" title={warnTxt ? `${warnTxt} — 특보 문구 자동 추가` : "없음"}>
        대설 특보 <b>{warnRegs.length}</b>
        {warnTxt && <small> ({warnTxt})</small>}
      </span>
    </>
  );
  const summary = (
    <>
      <span className="kchip" title={`아파트 ${fmt(sum("apt"))} · 관공서 ${fmt(sum("gov"))} · 기타 ${fmt(sum("etc"))}${optout ? ` · 수신거부 제외 ${fmt(optout)}` : ""}`}>
        알림 대상 <b>{fmt(sum("apt") + sum("gov") + sum("etc"))}</b>곳
      </span>
    </>
  );

  return (
    <section className="wx-main">
      <div className="pagehead">
        <div>
          <h1>강설 예보 알림</h1>
        </div>
        <div className="head-actions">
          <span className="sync">
            <i style={W.sample || F.error ? { background: "var(--amber)" } : undefined} />
            {F.issuedLabel} 발표 기준{W.sample ? " (샘플)" : ""}
          </span>
          <div className="seg" id="winSeg">
            <button className={w72 ? "on" : ""} onClick={() => W.setWin(6)}>
              3일
            </button>
            <button className={!w72 ? "on" : ""} onClick={() => W.setWin(14)}>
              7일
            </button>
          </div>
          {/* 예전에는 제목 위 따로 한 줄에 있던 버튼. 한 화면에 들어오게 제목 줄로 옮김 */}
          {W.data.kmaConfigured && (
            <button className="btn btn-ghost sm" disabled={W.busy} onClick={() => W.setSampleMode(!W.sample)} title="시연용: 눈 예보·대설 특보가 들어 있는 샘플 예보로 바꿔 봅니다">
              {W.sample ? "기상청 예보로 보기" : "샘플로 보기"}
            </button>
          )}
        </div>
      </div>

      <div className="grid">
        <div className="col-7 stack" id="wx-map">
          <MapCard summary={summary} />
        </div>
        <div className="col-5" id="wx-composer">
          <Composer />
        </div>

        <RegionCard ref={bundleRef} pulse={pulse} summary={regionSummary} />
      </div>
      {/* 맨 아래 안내 줄(모의 발송 · 데이터 출처)은 사용자 요청으로 뺐다 (2026-12-06). '모의 발송'은 승인 버튼 글자·발송 알림으로 표시한다 */}
    </section>
  );
}

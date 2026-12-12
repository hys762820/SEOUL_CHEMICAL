"use client";

import { KINDS, type RecipientKind } from "@/lib/weather/types";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { fmt } from "@/lib/weather/forecast";
import { MapCard } from "./map-card";
import { RegionCard } from "./region-card";
import { useWeather } from "./store";
import { kmaCollectedText } from "./_lib/display";

/** 강설 예보 알림 화면 (프로토타입 index.html의 '01 기상 알림' 부분과 같은 카드 순서) */
export function SnowDashboard() {
  const W = useWeather();
  const bundleRef = useRef<HTMLDivElement>(null);
  const [timeSlot, setTimeSlot] = useState<HTMLDivElement | null>(null); // 제목 줄 가운데 ‹ 보는 시간 › 자리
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

  // 알림 대상 = 아직 승인 안 한 보낼 곳 (지도 말풍선·지역 창·묶음 발송과 같은 값)
  const bundles = regions.flatMap((r) => KINDS.filter((kd) => W.sendable(r.k, kd)).map((kd) => ({ r, kd, t: W.target(r.k, kd) })));
  const sum = (kd: RecipientKind) => regions.reduce((a, r) => a + W.remainOf(r.k, kd), 0);
  const optout = bundles.reduce((a, b) => a + b.t.optout, 0);
  const w72 = W.win === 6;

  // 지역별 강설 예보 제목 줄의 'N일 내 눈 예보'·'대설 특보' 칩은 사용자 요청으로 뺐다 (2026-12-09)
  const summary = (
    <>
      {/* 알림 대상: 들어오자마자 보이게 큰 빨간 숫자로 (2026-12-09, 3번 안) */}
      <div className="km-kpi" title={optout ? `수신거부 제외 ${fmt(optout)}` : undefined}>
        <b className="n">{fmt(sum("apt") + sum("gov") + sum("etc"))}</b>
        <div className="t">
          <b>곳에 오늘 알림을 보내야 해요</b>
          <span>
            아파트 {fmt(sum("apt"))} · 관공서 {fmt(sum("gov"))} · 기타 {fmt(sum("etc"))}
          </span>
        </div>
      </div>
    </>
  );

  // '발표 기준'은 지도 왼쪽 아래에 글자만 (전에는 제목 줄 오른쪽, 2026-12-09)
  const stamp = (
    <span className="sync">
      <i style={W.sample || F.error ? { background: "var(--amber)" } : undefined} />
      {kmaCollectedText(F.issuedAt)}{W.sample ? " (샘플)" : ""}
    </span>
  );

  return (
    <section className="wx-main">
      <div className="pagehead">
        <div>
          <h1>강설 예보 알림</h1>
        </div>
        {/* ‹ 보는 시간 ›이 들어갈 자리 (지도 카드가 그림, 2026-12-09) */}
        <div className="ph-time" ref={setTimeSlot} />
        <div className="head-actions">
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

      {/* 배치 (2026-12-09): 왼쪽 지도, 오른쪽 위 지역별 강설 예보 · 아래 묶음 발송. 알림 미리보기 카드는 없애고 발송 창 3단계로 옮겼다 */}
      <div className="grid wx-grid">
        <div className="col-7 stack" id="wx-map">
          <MapCard summary={summary} timeSlot={timeSlot} stamp={stamp} />
        </div>

        <RegionCard ref={bundleRef} pulse={pulse} />
      </div>
      {/* 맨 아래 안내 줄(모의 발송 · 데이터 출처)은 사용자 요청으로 뺐다 (2026-12-06). '모의 발송'은 승인 버튼 글자·발송 알림으로 표시한다 */}
    </section>
  );
}

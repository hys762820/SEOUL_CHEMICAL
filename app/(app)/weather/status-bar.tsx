"use client";

import { dateTxt, hm } from "@/lib/weather/forecast";
import { useWeather } from "./store";

/** 화면 맨 위 상태 줄: 기상청 오류 · 저장소 읽기 전용 · 샘플로 보기 버튼 (샘플 모드·모의 발송 안내 줄은 팀 요청으로 뺌) */
export function StatusBar() {
  const W = useWeather();
  const F = W.F;
  const last = F.lastSuccessAt ? new Date(F.lastSuccessAt) : null;
  const lastTxt = last ? `${dateTxt(last)} ${hm(last)}` : "없음";
  return (
    <div className="wxbar">
      {!W.sample && F.error && (
        <span className="note warn">
          ⚠ <span>{F.error} · 마지막 성공 {lastTxt}</span>
        </span>
      )}
      {W.readOnly && (
        <span className="note err" title={W.data.dbError ?? ""}>
          ⛔ <b>저장소 연결 안 됨 · 읽기 전용</b>
          <span>승인·확인·설정 저장을 할 수 없습니다. 수신처는 가명 샘플을 보여 줍니다.</span>
        </span>
      )}
      <span style={{ flex: 1 }} />
      {W.data.kmaConfigured && (
        <button className="btn btn-ghost sm" disabled={W.busy} onClick={() => W.setSampleMode(!W.sample)} title="시연용: 눈 예보·대설 특보가 들어 있는 샘플 예보로 바꿔 봅니다">
          {W.sample ? "기상청 예보로 보기" : "샘플로 보기"}
        </button>
      )}
    </div>
  );
}

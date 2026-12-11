"use client";

import { usePathname } from "next/navigation";
import { formatCollectedAt } from "@/lib/shared/date-format";
import { useWeather } from "./store";

/** '샘플로 보기 / 기상청 예보로 보기' 버튼 (강설 예보·알림 설정 화면은 제목 줄 오른쪽에 둔다) */
export function SampleToggle() {
  const W = useWeather();
  if (!W.data.kmaConfigured) return null;
  return (
    <button className="btn btn-ghost sm" disabled={W.busy} onClick={() => W.setSampleMode(!W.sample)} title="시연용: 눈 예보·대설 특보가 들어 있는 샘플 예보로 바꿔 봅니다">
      {W.sample ? "기상청 예보로 보기" : "샘플로 보기"}
    </button>
  );
}

/** 화면 맨 위 상태 줄: 기상청 오류 · 저장소 읽기 전용 · 샘플로 보기 버튼 (샘플 모드·모의 발송 안내 줄은 팀 요청으로 뺌) */
export function StatusBar() {
  const W = useWeather();
  const F = W.F;
  const last = F.lastSuccessAt ? new Date(F.lastSuccessAt) : null;
  const lastTxt = last ? formatCollectedAt(last) : "마지막 수집 없음";
  // 강설 예보 화면(/weather)에서는 '샘플로 보기' 버튼을 제목 줄 오른쪽에 둔다(한 화면에 들어오게). 알릴 것도 없으면 이 줄을 그리지 않는다
  const onMain = (usePathname() ?? "").startsWith("/weather");
  const showErr = !W.sample && !!F.error;
  if (onMain && !showErr && !W.readOnly) return null;
  return (
    <div className="wxbar">
      {!W.sample && F.error && (
        <span className="note warn">
          ⚠ <span>{F.error} · {lastTxt}</span>
        </span>
      )}
      {W.readOnly && (
        <span className="note err" title={W.data.dbError ?? ""}>
          ⛔ <b>저장소 연결 안 됨 · 읽기 전용</b>
          <span>승인·확인·설정 저장을 할 수 없습니다. 수신처는 가명 샘플을 보여 줍니다.</span>
        </span>
      )}
      <span style={{ flex: 1 }} />
      {W.data.kmaConfigured && !onMain && (
        <button className="btn btn-ghost sm" disabled={W.busy} onClick={() => W.setSampleMode(!W.sample)} title="시연용: 눈 예보·대설 특보가 들어 있는 샘플 예보로 바꿔 봅니다">
          {W.sample ? "기상청 예보로 보기" : "샘플로 보기"}
        </button>
      )}
    </div>
  );
}

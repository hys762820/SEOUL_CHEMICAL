"use client";

import { useState } from "react";
import { loadParallel, saveParallel } from "../_lib/ops-store";
import { upsertDay } from "../_lib/parallel";
import { btn } from "./ui";

/** 배차 결과의 노선 수·총 거리를 병행 비교 기록에 넣는 버튼 (우리 쪽 값만 채운다) */
export function ParallelRecordButton({ date, stops, routes, km }: { date: string; stops: number; routes: number; km: number }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={btn.secondary}
      title="운영 관리 → 루티 병행 비교 표에 오늘 우리 앱 결과(노선 수·총 거리)를 적습니다. 루티 값은 그 화면에서 적습니다."
      onClick={() => {
        saveParallel(upsertDay(loadParallel(), date, { stops, ours: { routes, km: Math.round(km * 10) / 10 } }));
        setDone(true);
      }}
    >
      {done ? "병행 비교에 기록됨 ✓" : "병행 비교에 오늘 결과 기록"}
    </button>
  );
}

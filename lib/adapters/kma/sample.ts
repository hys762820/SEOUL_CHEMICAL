import { EMPTY_CELL, HALVES, addDays, dayDiff, kst, latestVilageBase, type Cell, type PwnItem } from "@/lib/weather/engine";
import { PAST_SAMPLE_CELLS, PAST_SAMPLE_DAY0, PAST_SAMPLE_WARNINGS } from "@/lib/weather/data/past-sample";
import { WRN_ZONES } from "@/lib/weather/data/wrn-zones";
import { type FetchRequest, type ForecastAdapter, type MidPart, type VilagePart, type WrnPart } from "./types";

// 샘플 예보. API 키가 없거나 화면에서 '샘플로 보기'를 고르면 이 구현이 쓰인다. 화면에 '샘플'이라고 표시한다.
// 샘플 3 (2026-12-10 교체): 실제 눈 사례 — 2024-11-27 05시 기상청 단기예보(API허브 과거 격자)와 같은 날 09시까지의 대설 특보 기록.
//   자료는 lib/weather/data/past-sample.ts (만들기: lib/weather/data/build/gen-past-sample.mjs).
//   사례 날짜(2024-11-27)를 '오늘'로 옮겨 보여 준다: 날짜만 옮기고 시각은 그대로.
// 이전 샘플(지어낸 값: 서해안 눈구름대 + 영동 대설)은 git 기록에 있다.

const ZONE_NAME = new Map(WRN_ZONES.map((z) => [z.code, z.name]));

/** 사례 날짜 → 오늘 날짜로 옮긴 'YYYYMMDDHHMM' */
function shiftTm(tm: string, days: number): string {
  return addDays(tm.slice(0, 8), days) + tm.slice(8);
}

export const sampleForecast: ForecastAdapter = {
  source: "sample",
  async fetchVilage(req: FetchRequest): Promise<VilagePart> {
    const grids: Record<string, Cell[]> = {};
    for (const g of req.grids) {
      const k = `${g.nx},${g.ny}`;
      const raw = PAST_SAMPLE_CELLS[k] ?? [];
      const cells: Cell[] = raw.map(([p, pAll, pty, sno]) => ({ p, pAll, pty, sno, src: "vilage" }));
      while (cells.length < HALVES) cells.push({ ...EMPTY_CELL });
      grids[k] = cells;
    }
    return { issuedAt: latestVilageBase(req.now), day0: kst(req.now).ymd, grids, failed: [] };
  },
  async fetchMid(req: FetchRequest): Promise<MidPart> {
    // 중기예보(4일 뒤부터)는 사례 자료가 없어 눈 없는 날씨로 둔다 (실제로도 11월 30일 이후 큰 눈 없음)
    const tmFc = `${addDays(kst(req.now).ymd, -1)}1800`;
    const items: MidPart["items"] = {};
    for (const reg of req.regIds) items[reg] = { regId: reg, rnSt6Am: 20, wf6Am: "구름많음", rnSt6Pm: 20, wf6Pm: "구름많음", rnSt7Am: 10, wf7Am: "맑음", rnSt7Pm: 10, wf7Pm: "맑음" };
    return { tmFc, items };
  },
  async fetchWarnings(req: FetchRequest): Promise<WrnPart> {
    const days = dayDiff(PAST_SAMPLE_DAY0, kst(req.now).ymd);
    const items: PwnItem[] = PAST_SAMPLE_WARNINGS.map(([areaCode, stress, command, tmFc, tmEf]) => ({
      areaCode,
      areaName: ZONE_NAME.get(areaCode) ?? "",
      warnVar: 8,
      warnStress: stress,
      command,
      tmFc: shiftTm(tmFc, days),
      ...(command === 2 || command === 8 ? { endTime: shiftTm(tmEf, days) } : { startTime: shiftTm(tmEf, days) }),
      cancel: 0,
    }));
    // 확인 시각은 발표 시각에 맞춘다(화면이 20초마다 확인할 때 매번 새로 그리지 않게)
    return { checkedAt: latestVilageBase(req.now), items };
  },
};

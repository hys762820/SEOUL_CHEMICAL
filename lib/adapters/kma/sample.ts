import { AREAS } from "@/lib/weather/data/areas";
import { EMPTY_CELL, HALVES, addDays, kst, latestVilageBase, snoText, type Cell, type PwnItem } from "@/lib/weather/engine";
import { gridKey, type FetchRequest, type ForecastAdapter, type MidPart, type VilagePart, type WrnPart } from "./types";

// 샘플 예보. API 키가 없거나 화면에서 '샘플로 보기'를 고르면 이 구현이 쓰인다.
// 값은 시연용으로 지어낸 것이다(실제 기상청 예보 아님). 화면에 '샘플 데이터'라고 표시한다.
// 오늘을 기준으로 반나절 14칸을 만든다. 칸 표기: n=눈(PTY 3) r=비(1) x=비/눈(2), 숫자=강수확률, /뒤=신적설(밑줄은 띄어쓰기)

// 샘플 2 (2026-12-05 교체): 서해안 눈구름대 + 영동 대설. 이전 샘플(수도권·강원 중심)은 git 기록에 있다.
const RAW: Record<string, string> = {
  chungnam: "n40 n80/3.0cm n90/5.0cm_이상 n85/3.0cm n60 n30 0 0 0 0", // 서해안 눈구름대 → 발송 준비 + 대설주의보(서산·홍성)
  jeonbuk: "n50 n85/3.0cm n95/5.0cm_이상 n90/5.0cm_이상 n70/1.0cm n40 0 0 0 0", // 가장 많이 옴 → 대설경보(정읍·고창), 대설주의보(전주)
  gwangju: "0 n40 n70/1.0cm n75/1.0cm n50 0 0 0 0 0",
  jeonnam: "0 n40 n70/1.0cm n80/2.0cm n60 n20 0 0 0 0",
  gangwon: "0 0 0 n40 n85/5.0cm_이상 n90/5.0cm_이상 n80/3.0cm n40 0 0", // 영동 대설 → 대설주의보(강릉), 평창은 발령 후 해제
  jeju: "0 0 n30 n70/1.0cm n90/3.0cm n60 0 0 0 0",
  sejong: "0 n30 n70/1.0cm n60 n30 0 0 0 0 0",
  gyeonggi: "0 n30 n60 n75/1.0cm n70/0.5cm_미만 n30 0 0 0 0", // 남부 일부만 70% 이상
  seoul: "0 n20 n50 n65/0.5cm_미만 n60 n20 0 0 0 0", // 60%대만 → 내부 알림만
  daejeon: "0 n30 n60/0.5cm_미만 n50 0 0 0 0 0 0", // 60%대만 → 내부 알림만
  chungbuk: "0 n20 n50 n65/0.5cm_미만 n40 0 0 0 0 0", // 60%대만 → 내부 알림만
  incheon: "0 n20 n40 n30 0 0 0 0 0 0", // 60% 미만 → 알림 없음
  gyeongbuk: "0 0 0 r60 x70 n60/0.5cm_미만 0 0 0 0", // 비 → 비/눈 → 눈 60% (내부 알림만)
  gyeongnam: "0 0 r80 r70 0 0 0 0 0 0", // 비만 → 알림 없음
};

const PTY_OF: Record<string, number> = { n: 3, r: 1, x: 2 };
function parse(s: string): Cell[] {
  return s.split(" ").map((t) => {
    if (t === "0") return { ...EMPTY_CELL, src: "vilage" };
    const [head, sno] = t.split("/");
    const pty = PTY_OF[head[0]] ?? 0,
      p = Number(head.slice(1));
    return { p: pty === 3 ? p : 0, pAll: p, pty, sno: pty === 3 ? snoText(sno?.replace("_", " ")) : null, src: "vilage" };
  });
}

/** 같은 시·도 안에서도 시·군·구마다 조금씩 다르게(첫 시·군·구는 그대로, 나머지는 0~20% 낮게) */
function areaCells(key: string, idx: number, code: string): Cell[] {
  const base = parse(RAW[key] ?? "0 0 0 0 0 0 0 0 0 0");
  const off = idx === 0 ? 0 : (Number(code.slice(2, 4)) % 3) * 10;
  const cells = base.map((c) => (c.p ? { ...c, p: Math.max(0, c.p - off), pAll: Math.max(0, c.pAll - off) } : c));
  while (cells.length < HALVES) cells.push({ ...EMPTY_CELL });
  return cells;
}

export const sampleForecast: ForecastAdapter = {
  source: "sample",
  async fetchVilage(req: FetchRequest): Promise<VilagePart> {
    const issuedAt = latestVilageBase(req.now);
    const seen: Record<string, number> = {};
    const grids: Record<string, Cell[]> = {};
    for (const a of AREAS) {
      const i = (seen[a.key] = (seen[a.key] ?? -1) + 1);
      const g = gridKey(a);
      if (!grids[g] && req.grids.some((x) => gridKey(x) === g)) grids[g] = areaCells(a.key, i, a.code);
    }
    // 단기예보는 5일(10칸)까지만: 나머지는 중기예보가 채운다
    for (const g of Object.keys(grids)) grids[g] = grids[g].map((c, i) => (i < 10 ? c : { ...EMPTY_CELL }));
    return { issuedAt, day0: kst(req.now).ymd, grids, failed: [] };
  },
  async fetchMid(req: FetchRequest): Promise<MidPart> {
    const tmFc = `${addDays(kst(req.now).ymd, -1)}1800`; // 어제 18시 발표 → 4일 후 = 오늘+3일
    const snow = { rnSt6Am: 80, wf6Am: "흐리고 눈", rnSt6Pm: 70, wf6Pm: "구름많고 눈", rnSt7Am: 40, wf7Am: "구름많음", rnSt7Pm: 30, wf7Pm: "맑음" };
    const items: MidPart["items"] = {};
    for (const reg of req.regIds) items[reg] = { regId: reg, rnSt6Am: 20, wf6Am: "구름많음", rnSt6Pm: 20, wf6Pm: "구름많음", rnSt7Am: 10, wf7Am: "맑음", rnSt7Pm: 10, wf7Pm: "맑음" };
    // 중기: 충남·전북 서해안과 강원 영동에 눈이 이어짐, 제주는 비/눈(B안: 제외)
    for (const reg of ["11C20000", "11F10000", "11D20000"]) if (items[reg]) items[reg] = { regId: reg, ...snow };
    if (items["11G00000"]) items["11G00000"] = { regId: "11G00000", ...snow, wf6Am: "흐리고 비/눈", wf6Pm: "흐리고 비/눈" };
    return { tmFc, items };
  },
  async fetchWarnings(req: FetchRequest): Promise<WrnPart> {
    const today = kst(req.now).ymd,
      yday = addDays(today, -1);
    const items: PwnItem[] = [
      // 대설경보 발령 (전북 정읍·고창)
      { areaCode: "L1061200", areaName: "정읍", warnVar: 8, warnStress: 1, command: 1, tmFc: `${today}0500`, startTime: `${today}0600`, cancel: 0 },
      { areaCode: "L1060100", areaName: "고창", warnVar: 8, warnStress: 1, command: 1, tmFc: `${today}0500`, startTime: `${today}0600`, cancel: 0 },
      // 대설주의보 발령 (전북 전주, 충남 서산·홍성, 강원 강릉)
      { areaCode: "L1061300", areaName: "전주", warnVar: 8, warnStress: 0, command: 1, tmFc: `${today}0600`, startTime: `${today}0700`, cancel: 0 },
      { areaCode: "L1031300", areaName: "서산", warnVar: 8, warnStress: 0, command: 1, tmFc: `${today}0600`, startTime: `${today}0700`, cancel: 0 },
      { areaCode: "L1032000", areaName: "홍성", warnVar: 8, warnStress: 0, command: 1, tmFc: `${today}0600`, startTime: `${today}0700`, cancel: 0 },
      { areaCode: "L1022500", areaName: "강릉", warnVar: 8, warnStress: 0, command: 1, tmFc: `${today}0800`, startTime: `${today}0900`, cancel: 0 },
      // 대설주의보 발령 후 해제 (강원 평창)
      { areaCode: "L1022400", areaName: "평창", warnVar: 8, warnStress: 0, command: 1, tmFc: `${yday}2000`, startTime: `${yday}2100`, cancel: 0 },
      { areaCode: "L1022400", areaName: "평창", warnVar: 8, warnStress: 0, command: 2, tmFc: `${today}0500`, endTime: `${today}0500`, cancel: 0 },
      // 버려야 하는 것: 한파 특보, 취소된 대설 특보
      { areaCode: "L1020000", areaName: "강원도", warnVar: 3, warnStress: 0, command: 1, tmFc: `${today}0500`, cancel: 0 },
      { areaCode: "L1031100", areaName: "태안", warnVar: 8, warnStress: 0, command: 1, tmFc: `${today}0400`, cancel: 1 },
    ];
    // 예비특보는 getPwnCd 응답에 없다(getPwnStatus의 t7 글자에만 있음). 이 앱은 t7을 읽지 않으므로 화면에 나오지 않는다.
    // 확인 시각은 발표 시각에 맞춘다(화면이 20초마다 확인할 때 매번 새로 그리지 않게)
    return { checkedAt: latestVilageBase(req.now), items };
  },
};

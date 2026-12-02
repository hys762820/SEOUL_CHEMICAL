import type { ForecastDay } from "@/lib/adapters/kma/types";
import type { SnowEvent, Level } from "./engine";
import type { Rules } from "./settings";
import type { StageId } from "./types";

// 화면 표시 도우미와 시·도 목록. 시각은 모두 서울 시간으로 표시한다(서버가 UTC여도 같은 글자).

/* ───────── 서울 시각 표시 ───────── */
const WK = "일월화수목금토";
export const pad = (n: number) => String(n).padStart(2, "0");
export const fmt = (n: number) => n.toLocaleString("ko-KR");
const k9 = (d: Date) => new Date(d.getTime() + 9 * 3600e3);
export const dateTxt = (d: Date) => {
  const k = k9(d);
  return `${pad(k.getUTCMonth() + 1)}.${pad(k.getUTCDate())}(${WK[k.getUTCDay()]})`;
};
export const hm = (d: Date) => {
  const k = k9(d);
  return `${pad(k.getUTCHours())}:${pad(k.getUTCMinutes())}`;
};
export const whenTxt = (d: Date | null) => (d ? `${dateTxt(d)} ${hm(d)}` : "즉시");
/** 서울 날짜 'YYYY-MM-DD' (date 입력칸용) */
export const isoDate = (d: Date) => {
  const k = k9(d);
  return `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`;
};
/** 서울 날짜 'YYYYMMDD' + 'HH:MM' → Date */
export const kstAt = (ymd: string, time: string) => new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}T${time}:00+09:00`);
/** 'YYYY-MM-DD' + 'HH:MM' (입력칸 값) → Date */
export const fromInputs = (date: string, time: string) => (date && time ? new Date(`${date}T${time}:00+09:00`) : null);

/** 예보 발표 'YYYYMMDDHHMM' → '11.30(월) 14:00' */
export function issuedLabel(t: string) {
  if (!t || t.length < 12) return "—";
  return `${dateTxt(kstAt(t.slice(0, 8), `${t.slice(8, 10)}:${t.slice(10, 12)}`))} ${t.slice(8, 10)}:${t.slice(10, 12)}`;
}
/** 오늘부터 7일 날짜 줄 */
export function makeDays(day0: string): ForecastDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(kstAt(day0, "12:00").getTime() + i * 864e5),
      k = k9(d);
    const ymd = `${k.getUTCFullYear()}${pad(k.getUTCMonth() + 1)}${pad(k.getUTCDate())}`;
    return [`${pad(k.getUTCMonth() + 1)}.${pad(k.getUTCDate())}`, WK[k.getUTCDay()], k.getUTCDate(), ymd];
  });
}

/* ───────── 시·도 (타일 위치) ───────── */
export type RegionMeta = { k: string; n: string; r: number; c: number };
export const REGION_META: RegionMeta[] = (
  [
    ["incheon", "인천", 0, 0],
    ["seoul", "서울", 0, 1],
    ["gyeonggi", "경기", 0, 2],
    ["gangwon", "강원", 0, 3],
    ["chungnam", "충남", 1, 0],
    ["sejong", "세종", 1, 1],
    ["chungbuk", "충북", 1, 2],
    ["gyeongbuk", "경북", 1, 3],
    ["jeonbuk", "전북", 2, 0],
    ["daejeon", "대전", 2, 1],
    ["daegu", "대구", 2, 2],
    ["ulsan", "울산", 2, 3],
    ["gwangju", "광주", 3, 0],
    ["jeonnam", "전남", 3, 1],
    ["gyeongnam", "경남", 3, 2],
    ["busan", "부산", 3, 3],
    ["jeju", "제주", 4, 0],
  ] as const
).map(([k, n, r, c]) => ({ k, n, r, c }));
export const REGION_NAME: Record<string, string> = Object.fromEntries(REGION_META.map((m) => [m.k, m.n]));

/* ───────── 단계 이름 ───────── */
export const LVT = ["없음", "내부 알림", "발송 준비", "대설 특보"] as const;
export const lvText = (l: Level, rules: Rules) =>
  l === 1 ? `내부 알림(${rules.pop1}%)` : l === 2 ? `발송 준비(${rules.pop2}%)` : LVT[l];

/* ───────── 날짜 문구 (예보 날짜에 따라 달라짐) ───────── */
export type Cal = ReturnType<typeof calendar>;
export function calendar(days: ForecastDay[]) {
  const mon = (i: number) => Number(days[i >> 1][0].slice(0, 2));
  const half = (i: number) => `${days[i >> 1][2]}일(${days[i >> 1][1]}) ${i % 2 ? "오후" : "오전"}`;
  const halfShort = (i: number) => `${days[i >> 1][1]} ${i % 2 ? "오후" : "오전"}`;
  const dayTxt = (d: number) => `${days[d][0]}(${days[d][1]})`;
  const slotLabel = (i: number) => `${days[i >> 1][0]}(${days[i >> 1][1]}) ${i % 2 ? "오후" : "오전"}`;
  const periodText = (ev: Pick<SnowEvent, "start" | "end">) => {
    if (ev.start === ev.end) return `${mon(ev.start)}월 ${half(ev.start)}`;
    if (ev.start >> 1 === ev.end >> 1) return `${mon(ev.start)}월 ${days[ev.start >> 1][2]}일(${days[ev.start >> 1][1]}) 종일`;
    return `${mon(ev.start)}월 ${half(ev.start)}부터 ${half(ev.end)}까지`;
  };
  return { days, half, halfShort, dayTxt, slotLabel, periodText };
}

/* ───────── 알림 단계 ───────── */
export const STAGE_NAMES: Record<StageId, string> = {
  1: "예비 안내",
  2: "강설 예정 안내",
  3: "당일 아침 안내",
  4: "예보 변경·해제 안내",
};
export const STAGE_SHORT: Record<StageId, string> = { 1: "① 예비", 2: "② 강설 예정", 3: "③ 당일 아침", 4: "④ 정정" };

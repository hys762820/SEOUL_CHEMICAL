// 날짜별 '하던 작업' (표 quote_delivery_drafts). 서버에서만 부른다 (secret 키).
// 배송일이 7일 지난 작업은 목록을 읽을 때 지운다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RoutedVehicle } from "./types";

const TABLE = "quote_delivery_drafts";
export const DRAFT_KEEP_DAYS = 7;

export type DraftSettings = {
  departTime?: string;
  maxStops?: number;
  maxSpanKm?: number;
  tripsPerTruck?: number;
  /** 그날만 기사마다 따로 정한 하루 최대 운행 (기사 id → 1~5) */
  tripsOf?: Record<string, number>;
  /** 운행 번호별 출발지 (창고 id, 0번 = 1번째 운행). 빈 칸이면 앞 번째 (_lib/depots.ts) */
  depotIds?: string[];
  /** 정직원 마지막 복귀 장소 (창고 id). 비면 1번째 출발지 */
  homeId?: string;
  reloadMin?: number;
  /** 기사 휴식 범위 시작(분, 하루 기준). null = 안 함 */
  restFrom?: number | null;
  /** 기사 휴식 범위 끝(분) */
  restTo?: number;
  /** 기사 휴식 길이(분) */
  restLen?: number;
  endTime?: string;
  /** 그 날짜에 담당자가 고른 오늘 나오는 기사 (기사 id). 없으면 아직 안 고름 (배차 계획 ① 기사님 고르기) */
  driverIds?: string[];
  /** 그날만 바꾼 차 톤수 (기사 id → kg). 기사 관리 톤수는 그대로 */
  tonsOf?: Record<string, number>;
  /** 회사가 그 날짜에만 정한 기사 방면 (기사 id → 방면 묶음 id). 기사 정보는 안 바뀜 */
  areaToday?: Record<string, string>;
};

export type DraftResult = {
  routed: RoutedVehicle[];
  routeService: string;
  saving: { vehicles: number; km: number; baseVehicles: number } | null;
  unassigned: { tripId: string; reason: string; regionId: string; loadKg: number; stopIds: string[] }[];
  approved: boolean;
  /** 이 결과를 만든 배차 목록 (배송지 id, 정렬) — 열 때 지금 목록과 다르면 다시 짜야 함 */
  stopIds: string[];
};

export type Draft = { date: string; tab: string; settings: DraftSettings; result: DraftResult | null; updatedAt: number; updatedBy: string | null };
export type DraftInfo = { date: string; hasResult: boolean; updatedAt: number; updatedBy: string | null };

function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
}

/** 날짜별 작업 목록 (결과 내용은 빼고). 배송일이 7일 지난 것은 지운다 */
export async function listDrafts(today: string): Promise<DraftInfo[]> {
  const db = createSupabaseAdminClient();
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - DRAFT_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  check(await db.from(TABLE).delete().lt("delivery_date", cutoff), "지난 작업 지우기");
  const res = await db.from(TABLE).select("delivery_date, updated_at, updated_by, has:result->>approved");
  check(res, "작업 목록 읽기");
  return ((res.data ?? []) as unknown as { delivery_date: string; updated_at: string; updated_by: string | null; has: string | null }[]).map((r) => ({
    date: r.delivery_date,
    hasResult: r.has != null,
    updatedAt: Date.parse(r.updated_at),
    updatedBy: r.updated_by,
  }));
}

export async function readDraft(date: string): Promise<Draft | null> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("delivery_date, tab, settings, result, updated_at, updated_by").eq("delivery_date", date).maybeSingle();
  check(res, "작업 읽기");
  const r = res.data as { delivery_date: string; tab: string; settings: DraftSettings; result: DraftResult | null; updated_at: string; updated_by: string | null } | null;
  if (!r) return null;
  return { date: r.delivery_date, tab: r.tab, settings: r.settings ?? {}, result: r.result, updatedAt: Date.parse(r.updated_at), updatedBy: r.updated_by };
}

/** 가장 최근에 저장한 작업의 설정 (새 날짜를 열 때 시작값). 없으면 null */
export async function readLatestSettings(): Promise<DraftSettings | null> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("settings").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  check(res, "최근 설정 읽기");
  return ((res.data as { settings: DraftSettings | null } | null)?.settings ?? null) || null;
}

export async function writeDraft(date: string, tab: string, settings: DraftSettings, result: DraftResult | null, by: string): Promise<number> {
  // 오늘만 방면: 글자 값만, 50명까지
  if (settings.areaToday) {
    const clean = Object.entries(settings.areaToday as Record<string, unknown>)
      .filter(([k, v]) => typeof v === "string" && k.length <= 80 && v.length <= 40)
      .slice(0, 50);
    settings = { ...settings, areaToday: Object.fromEntries(clean) as Record<string, string> };
  }
  // 출발지: 창고 id 글자만, 5개까지
  if (settings.depotIds) settings = { ...settings, depotIds: (settings.depotIds as unknown[]).filter((x): x is string => typeof x === "string" && x.length <= 60).slice(0, 5) };
  if (settings.homeId != null && (typeof settings.homeId !== "string" || settings.homeId.length > 60)) settings = { ...settings, homeId: "" };
  // 오늘 나오는 기사: id 글자만, 50명까지
  if (settings.driverIds) settings = { ...settings, driverIds: (settings.driverIds as unknown[]).filter((x): x is string => typeof x === "string" && x.length <= 80).slice(0, 50) };
  // 그날 톤수: 1~30톤(kg) 숫자만, 50명까지
  if (settings.tonsOf) {
    const clean = Object.entries(settings.tonsOf as Record<string, unknown>)
      .filter(([k, v]) => k.length <= 80 && typeof v === "number" && Number.isFinite(v) && v >= 1000 && v <= 30000)
      .slice(0, 50);
    settings = { ...settings, tonsOf: Object.fromEntries(clean) as Record<string, number> };
  }
  // 기사별 오늘 최대: 1~5 숫자만, 50명까지
  if (settings.tripsOf) {
    const clean = Object.entries(settings.tripsOf as Record<string, unknown>)
      .filter(([k, v]) => k.length <= 80 && Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5)
      .slice(0, 50);
    settings = { ...settings, tripsOf: Object.fromEntries(clean) as Record<string, number> };
  }
  const now = new Date();
  const db = createSupabaseAdminClient();
  check(await db.from(TABLE).upsert({ delivery_date: date, tab: tab.slice(0, 20), settings, result, updated_at: now.toISOString(), updated_by: by }), "작업 저장");
  return now.getTime();
}

export async function deleteDraft(date: string): Promise<void> {
  const db = createSupabaseAdminClient();
  check(await db.from(TABLE).delete().eq("delivery_date", date), "작업 지우기");
}

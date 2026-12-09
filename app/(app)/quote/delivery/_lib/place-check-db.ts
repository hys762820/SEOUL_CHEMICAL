// 서버에서만 쓴다. 도착 위치 확인 설정(quote_delivery_settings)과 빨간 알림(quote_delivery_place_checks). 규칙은 place-check.ts
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { coordOf } from "./driver-geo";
import { distText, judgePlace, PLACE_DEFAULT_KM, PLACE_MAX_KM, PLACE_MIN_KM, placeStateOf, type Here, type PlaceAlert, type PlaceSetting, type PlaceState } from "./place-check";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

const KM_KEY = "arrive_check_km";

/** 기준 거리 (없으면 1.5km) */
export async function readPlaceSetting(): Promise<PlaceSetting> {
  const db = createSupabaseAdminClient();
  const rows = must<{ value: string }[]>(await db.from("quote_delivery_settings").select("value").eq("key", KM_KEY), "설정 읽기");
  const km = Number(rows[0]?.value);
  return { km: km >= PLACE_MIN_KM && km <= PLACE_MAX_KM ? km : PLACE_DEFAULT_KM };
}

export async function writePlaceSetting(s: PlaceSetting, by: string): Promise<void> {
  if (!(s.km >= PLACE_MIN_KM && s.km <= PLACE_MAX_KM)) throw new Error(`기준 거리는 ${PLACE_MIN_KM}~${PLACE_MAX_KM}km 로 넣어 주세요`);
  const db = createSupabaseAdminClient();
  must(await db.from("quote_delivery_settings").upsert({ key: KM_KEY, value: String(s.km), updated_at: new Date().toISOString(), updated_by: by }), "설정 저장");
}

/** 기사님 한 분의 도착 위치 확인 상태 (기사 관리 카드 켜짐 + 동의한 날) */
export async function driverPlaceState(truckId: string | null): Promise<PlaceState> {
  if (!truckId) return { check: false, ask: false };
  const db = createSupabaseAdminClient();
  const rows = must<{ arrive_check: boolean | null; location_consent_on: string | null }[]>(
    await db.from("quote_delivery_drivers").select("arrive_check, location_consent_on").eq("id", truckId),
    "기사 읽기",
  );
  return placeStateOf(rows[0] ? { arriveCheck: rows[0].arrive_check === true, locationConsentOn: rows[0].location_consent_on } : null);
}

/** 기사님이 기사 화면에서 [동의합니다]: 켜져 있고 아직 동의 날짜가 없을 때만 오늘(서울) 날짜를 넣는다 */
export async function recordConsent(truckId: string | null): Promise<boolean> {
  if (!truckId) return false;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const db = createSupabaseAdminClient();
  const rows = must<{ id: string }[]>(
    await db.from("quote_delivery_drivers").update({ location_consent_on: today }).eq("id", truckId).eq("arrive_check", true).is("location_consent_on", null).select("id"),
    "동의 기록",
  );
  return rows.length > 0;
}

/**
 * [도착]을 누른 곳 확인. 그 기사님이 꺼져 있거나 동의가 없거나 판단할 수 없으면 null.
 * 기준보다 멀면 빨간 알림 한 줄 + 사무실 알림 한 줄을 남기고, 기사님 화면에 띄울 글을 돌려준다.
 */
export async function checkArrival(
  link: { token: string; driverName: string; truckId: string | null },
  stop: { seq: number; apt: string; addr: string },
  here: Here | null,
): Promise<string | null> {
  if (!(await driverPlaceState(link.truckId)).check) return null;
  const s = await readPlaceSetting();
  const limitM = Math.round(s.km * 1000);
  const r = judgePlace(await coordOf(stop.addr), here, limitM);
  if (r.kind !== "far") return null;
  const db = createSupabaseAdminClient();
  const gap = distText(r.distM);
  must(
    await db.from("quote_delivery_place_checks").insert({ token: link.token, seq: stop.seq, driver_name: link.driverName, apt: stop.apt, dist_m: r.distM, limit_m: limitM }),
    "위치 알림 저장",
  );
  await db
    .from("quote_delivery_alerts")
    .insert({ token: link.token, text: `${link.driverName} · ${stop.apt} · ⚠ 도착 위치가 주소와 다름 (${gap} 떨어진 곳에서 도착 누름)`, level: "warn" });
  return `도착 보고 위치와 목적지 주소가 다릅니다 (${gap} 떨어짐)`;
}

/** 관리자 모드: 아직 [확인] 안 한 빨간 알림 (그 날짜 링크들) */
export async function openPlaceAlerts(tokens: string[]): Promise<PlaceAlert[]> {
  if (!tokens.length) return [];
  const db = createSupabaseAdminClient();
  const rows = must<{ id: number; at: string; token: string; seq: number; driver_name: string; apt: string; dist_m: number; limit_m: number }[]>(
    await db.from("quote_delivery_place_checks").select("id, at, token, seq, driver_name, apt, dist_m, limit_m").in("token", tokens).is("acked_at", null).order("id"),
    "위치 알림 읽기",
  );
  return rows.map((r) => ({ id: r.id, at: Date.parse(r.at), token: r.token, seq: r.seq, driver: r.driver_name, apt: r.apt, distM: r.dist_m, limitM: r.limit_m }));
}

export async function ackPlaceAlert(id: number, by: string): Promise<void> {
  if (!Number.isInteger(id)) throw new Error("알림을 찾지 못했습니다");
  const db = createSupabaseAdminClient();
  must(await db.from("quote_delivery_place_checks").update({ acked_at: new Date().toISOString(), acked_by: by }).eq("id", id), "알림 확인");
}

// 서버에서만 쓴다 (actions.ts). secret 키로 배차 저장 표를 읽고 쓴다 (supabase/migrations/*_quote_delivery_store.sql).
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Driver, DriverDetails } from "./fleet";
import type { LockedTrip } from "./locks";
import { isQuoteNo, type StoreChanges, type StoreSnapshot } from "./store";

/** [임시] 관리자 모드 '🎲 샘플'의 숨은 시험 기사 (preview-sample.ts). 기사 목록에서 뺀다 */
const PREVIEW_DRIVER_ID = "preview-sample-driver";
const notPreview = (r: { id: string }) => r.id !== PREVIEW_DRIVER_ID;

type LockRow = {
  delivery_date: string;
  truck_id: string;
  trip_no: number;
  driver_name: string;
  capacity_kg: number;
  region_id: string;
  stops: LockedTrip["stops"];
  start_min: number | null;
  depot_pick: string | null;
};

type DriverRow = {
  id: string;
  name: string;
  capacity_kg: number;
  regions: string[] | null;
  active: boolean;
  phone: string | null;
  vehicle_no: string | null;
  vehicle_type: string | null;
  height_cm: number | null;
  length_cm: number | null;
  total_kg: number | null;
  employment: "direct" | "contract" | null;
  location_consent_on: string | null;
  arrive_check: boolean | null;
  memo: string | null;
};
const DRIVER_COLUMNS = "id, name, capacity_kg, regions, active, phone, vehicle_no, vehicle_type, height_cm, length_cm, total_kg, employment, location_consent_on, arrive_check, memo";

const nn = <T,>(v: T | null) => (v == null ? undefined : v);
const fromDriverRow = (r: DriverRow): Driver => ({
  id: r.id,
  name: r.name,
  capacityKg: r.capacity_kg,
  regions: r.regions ?? [],
  active: r.active,
  phone: nn(r.phone),
  vehicleNo: nn(r.vehicle_no),
  vehicleType: nn(r.vehicle_type),
  heightCm: nn(r.height_cm),
  lengthCm: nn(r.length_cm),
  totalKg: nn(r.total_kg),
  employment: nn(r.employment),
  locationConsentOn: nn(r.location_consent_on),
  arriveCheck: r.arrive_check === true,
  memo: nn(r.memo),
});
const blank = (v?: string) => (v && v.trim() ? v.trim() : null);
const detailColumns = (d: DriverDetails) => ({
  phone: blank(d.phone),
  vehicle_no: blank(d.vehicleNo),
  vehicle_type: blank(d.vehicleType),
  height_cm: d.heightCm ?? null,
  length_cm: d.lengthCm ?? null,
  total_kg: d.totalKg ?? null,
  employment: d.employment ?? null,
  location_consent_on: d.locationConsentOn || null,
  arrive_check: d.arriveCheck === true,
  memo: blank(d.memo),
});

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
  return res.data as T;
}

export async function readStore(): Promise<StoreSnapshot> {
  const db = createSupabaseAdminClient();
  const [dates, windows, contacts, fixes, locks, drivers, gov] = await Promise.all([
    db.from("quote_delivery_dates").select("quote_no, delivery_date"),
    db.from("quote_delivery_windows").select("quote_no, from_min, to_min, exact"),
    db.from("quote_delivery_contacts").select("quote_no, contact_name"),
    db.from("quote_delivery_fixes").select("quote_no, address, weight_kg, unload_method"),
    db.from("quote_delivery_locks").select("delivery_date, truck_id, trip_no, driver_name, capacity_kg, region_id, stops, start_min, depot_pick"),
    db.from("quote_delivery_drivers").select(DRIVER_COLUMNS).order("sort"),
    db.from("quote_delivery_gov").select("quote_no"),
  ]);
  const lockRows = must<LockRow[]>(locks, "확정 운행 읽기");
  const byDate: StoreSnapshot["locks"] = {};
  for (const r of lockRows.sort((a, b) => a.truck_id.localeCompare(b.truck_id) || a.trip_no - b.trip_no)) {
    (byDate[r.delivery_date] ??= []).push({
      truckId: r.truck_id,
      driverName: r.driver_name,
      capacityKg: r.capacity_kg,
      tripNo: r.trip_no,
      regionId: r.region_id,
      stops: r.stops,
      ...(r.start_min != null ? { startMin: r.start_min } : {}),
      ...(r.depot_pick ? { depotPick: r.depot_pick } : {}),
    });
  }
  return {
    dates: Object.fromEntries(must<{ quote_no: string; delivery_date: string }[]>(dates, "배송일 읽기").map((r) => [r.quote_no, r.delivery_date])),
    windows: Object.fromEntries(
      must<{ quote_no: string; from_min: number | null; to_min: number | null; exact: boolean | null }[]>(windows, "약속 시간 읽기").map((r) => [
        r.quote_no,
        r.exact ? { from: r.from_min, to: r.to_min, exact: true } : { from: r.from_min, to: r.to_min },
      ]),
    ),
    contacts: Object.fromEntries(must<{ quote_no: string; contact_name: string }[]>(contacts, "배송지 담당자 읽기").map((r) => [r.quote_no, r.contact_name])),
    fixes: Object.fromEntries(
      must<{ quote_no: string; address: string | null; weight_kg: number | string | null; unload_method: string | null }[]>(fixes, "고친 주소 읽기").map((r) => [
        r.quote_no,
        {
          ...(r.address ? { address: r.address } : {}),
          ...(r.weight_kg != null ? { weightKg: Number(r.weight_kg) } : {}),
          ...(r.unload_method ? { unloadMethod: r.unload_method } : {}),
        },
      ]),
    ),
    gov: Object.fromEntries(must<{ quote_no: string }[]>(gov, "관공서 표시 읽기").map((r) => [r.quote_no, true as const])),
    locks: byDate,
    drivers: must<DriverRow[]>(drivers, "기사 목록 읽기").filter(notPreview).map(fromDriverRow),
  };
}

export async function writeStore(c: StoreChanges, by: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const dateSet = c.dates.set.filter((x) => isQuoteNo(x.quoteNo));
  if (dateSet.length)
    must(await db.from("quote_delivery_dates").upsert(dateSet.map((x) => ({ quote_no: x.quoteNo, delivery_date: x.date, updated_at: now, updated_by: by }))), "배송일 저장");
  if (c.dates.remove.length) must(await db.from("quote_delivery_dates").delete().in("quote_no", c.dates.remove), "배송일 지우기");

  const winSet = c.windows.set.filter((x) => isQuoteNo(x.quoteNo));
  if (winSet.length)
    must(
      await db
        .from("quote_delivery_windows")
        .upsert(winSet.map((x) => ({ quote_no: x.quoteNo, from_min: x.window.from, to_min: x.window.to, exact: !!x.window.exact, updated_at: now, updated_by: by }))),
      "약속 시간 저장",
    );
  if (c.windows.remove.length) must(await db.from("quote_delivery_windows").delete().in("quote_no", c.windows.remove), "약속 시간 지우기");

  const ctSet = (c.contacts?.set ?? []).filter((x) => isQuoteNo(x.quoteNo) && x.name.trim());
  if (ctSet.length)
    must(
      await db.from("quote_delivery_contacts").upsert(ctSet.map((x) => ({ quote_no: x.quoteNo, contact_name: x.name.trim().slice(0, 40), updated_at: now, updated_by: by }))),
      "배송지 담당자 저장",
    );
  if (c.contacts?.remove.length) must(await db.from("quote_delivery_contacts").delete().in("quote_no", c.contacts.remove), "배송지 담당자 지우기");

  // [주소 확인 필요]에서 고친 값: 빈 칸은 null (원래 값을 씀)
  const fxSet = (c.fixes?.set ?? []).filter((x) => isQuoteNo(x.quoteNo) && x.fix);
  if (fxSet.length)
    must(
      await db.from("quote_delivery_fixes").upsert(
        fxSet.map((x) => {
          const w = Number(x.fix.weightKg);
          return {
            quote_no: x.quoteNo,
            address: x.fix.address?.trim().slice(0, 300) || null,
            weight_kg: Number.isFinite(w) && w > 0 && w <= 100000 ? w : null,
            unload_method: x.fix.unloadMethod?.trim().slice(0, 40) || null,
            updated_at: now,
            updated_by: by,
          };
        }),
      ),
      "고친 주소 저장",
    );
  if (c.fixes?.remove.length) must(await db.from("quote_delivery_fixes").delete().in("quote_no", c.fixes.remove), "고친 주소 지우기");

  // 관공서 표시: 줄이 있으면 관공서
  const govSet = (c.gov?.set ?? []).filter(isQuoteNo);
  if (govSet.length) must(await db.from("quote_delivery_gov").upsert(govSet.map((q) => ({ quote_no: q, updated_at: now, updated_by: by }))), "관공서 표시 저장");
  if (c.gov?.remove.length) must(await db.from("quote_delivery_gov").delete().in("quote_no", c.gov.remove), "관공서 표시 지우기");

  // 확정 노선: 바뀐 날짜는 통째로 바꾼다
  for (const [date, list] of Object.entries(c.locks)) {
    // 관리자 모드 [빼기] 표시는 화면이 아직 모를 수 있다 (다른 창에서 뺌). 같은 기사 · 운행의 같은 견적이면 표시를 남긴다
    const before = must<{ truck_id: string; trip_no: number; stops: LockedTrip["stops"] | null }[]>(
      await db.from("quote_delivery_locks").select("truck_id, trip_no, stops").eq("delivery_date", date),
      "확정 운행 읽기",
    );
    const cut = new Set(before.flatMap((r) => (r.stops ?? []).filter((x) => x.cancelled).flatMap((x) => x.keys.map((k) => `${r.truck_id}#${r.trip_no}#${k}`))));
    const wasCut = (l: LockedTrip, keys: string[]) => keys.some((k) => cut.has(`${l.truckId}#${l.tripNo}#${k}`));
    must(await db.from("quote_delivery_locks").delete().eq("delivery_date", date), "확정 운행 지우기");
    if (list.length)
      must(
        await db.from("quote_delivery_locks").insert(
          list.map((l) => ({
            delivery_date: date,
            truck_id: l.truckId,
            trip_no: l.tripNo,
            driver_name: l.driverName,
            capacity_kg: l.capacityKg,
            region_id: l.regionId,
            stops: l.stops.map((s) => ({
              keys: s.keys.filter(isQuoteNo),
              pieceKg: s.pieceKg,
              ...(s.lateOk ? { lateOk: String(s.lateOk).slice(0, 60) } : {}),
              ...(s.cancelled || wasCut(l, s.keys) ? { cancelled: true as const } : {}),
            })),
            start_min: l.startMin != null && l.startMin >= 0 && l.startMin < 1440 ? Math.round(l.startMin) : null,
            depot_pick: typeof l.depotPick === "string" && l.depotPick.trim() ? l.depotPick.trim().slice(0, 100) : null,
            updated_at: now,
            updated_by: by,
          })),
        ),
        "확정 운행 저장",
      );
  }

  // 기사 목록: 배차 화면은 이름·톤수·주 방면·오늘 나옴·순서만 쓴다.
  // 연락처·차량 정보는 기사 관리(saveDriver)에서만 써서, 오래 열어 둔 배차 화면이 새로 넣은 값을 덮지 않게 한다.
  if (c.drivers?.length)
    must(
      await db.from("quote_delivery_drivers").upsert(
        c.drivers.map((d, i) => ({ id: d.id, name: d.name, capacity_kg: d.capacityKg, regions: d.regions, active: d.active, sort: i, updated_at: now, updated_by: by })),
      ),
      "기사 목록 저장",
    );
  if (c.driversRemoved.length) must(await db.from("quote_delivery_drivers").delete().in("id", c.driversRemoved), "기사 지우기");
}

/** 기사 관리: 기사 목록 (순서대로) */
export async function readDrivers(): Promise<Driver[]> {
  const db = createSupabaseAdminClient();
  return must<DriverRow[]>(await db.from("quote_delivery_drivers").select(DRIVER_COLUMNS).order("sort"), "기사 목록 읽기").filter(notPreview).map(fromDriverRow);
}

/** 기사 관리: 기사 한 명 저장 (새 기사면 맨 뒤 순서) */
export async function upsertDriver(d: Driver, by: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const exists = must<{ id: string }[]>(await db.from("quote_delivery_drivers").select("id").eq("id", d.id), "기사 찾기").length > 0;
  const row = {
    id: d.id,
    name: d.name.trim() || "이름 없음",
    capacity_kg: d.capacityKg,
    regions: d.regions,
    ...detailColumns(d),
    updated_at: new Date().toISOString(),
    updated_by: by,
  };
  if (exists) {
    must(await db.from("quote_delivery_drivers").update(row).eq("id", d.id), "기사 저장");
    return;
  }
  const last = must<{ sort: number }[]>(await db.from("quote_delivery_drivers").select("sort").order("sort", { ascending: false }).limit(1), "기사 순서 읽기");
  must(await db.from("quote_delivery_drivers").insert({ ...row, active: d.active, sort: (last[0]?.sort ?? -1) + 1 }), "기사 추가");
}

/** 기사 관리: 기사 지우기 (확정 노선은 기사 이름을 따로 갖고 있어 그대로 남는다) */
export async function deleteDriver(id: string): Promise<void> {
  const db = createSupabaseAdminClient();
  must(await db.from("quote_delivery_drivers").delete().eq("id", id), "기사 지우기");
}

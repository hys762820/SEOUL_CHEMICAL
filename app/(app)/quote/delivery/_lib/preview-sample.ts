// [임시 · 나중에 지움] 관리자 모드 '🎲 샘플': 기사님 화면 시험용 가짜 운행을 매번 새로 만든다. 서버에서만 부른다 (secret 키).
// - 숨은 시험 기사 '샘플 기사'(PREVIEW_DRIVER_ID)에게 오늘 날짜로 1~2운행, 운행마다 가까운 샘플 아파트 2~4곳 (sample-orders.ts 의 공개 단지).
// - 누를 때마다 이 기사의 예전 링크·기록을 지우고 새로 만든 뒤 하루 링크를 '카톡 보내기'와 같은 길로 보낸다 (REAL_SEND_ENABLED 가 아니면 모의 발송).
// - 아파트 담당자 휴대폰은 비워 둔다 (실제 발송이 켜져 있어도 아파트 안내 문자가 나가지 않게). 기사 휴대폰은 가짜 010-0000-0000 (뒷자리 0000).
// - 이 기사는 기사 관리·배차 계획·날짜 목록·홈에서 숨긴다 (store-db.ts readStore·readDrivers, driver-link-db.ts attentionDates, public.ts).
//   관리자 모드 오늘 화면(officeState)에는 '샘플'로 보인다 (순서 바꿈 알림 · 진행 시험용).
// 지울 때: 이 파일, PREVIEW_DRIVER_ID 를 쓰는 곳, link-actions.ts previewSampleRun, phone-preview.tsx 의 [🎲 샘플].

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureDayLink } from "./day-link-db";
import { createLink } from "./driver-link-db";
import { readDepots } from "./depot-db";
import { BUILTIN_DEPOT } from "./depots";
import { deletePhotosOf } from "./photo-db";
import { DEFAULT_UNLOAD, kstDate, minOfDay, placeOf } from "./driver-core";
import { sampleSheet } from "./sample-orders";
import type { OrderRow } from "./types";

export const PREVIEW_DRIVER_ID = "preview-sample-driver";
const PREVIEW_DRIVER_NAME = "샘플";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
  return (res.data ?? []) as T;
}

const rand = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const shuffle = <T,>(list: T[]) => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** 숨은 시험 기사 (없으면 만든다, 오늘 안 나옴) */
async function ensureDriver() {
  const db = createSupabaseAdminClient();
  must(
    // 휴대폰은 가짜 번호 (뒷자리 0000) — 기사 화면의 뒷자리 확인 창을 시험하려고
    await db
      .from("quote_delivery_drivers")
      .upsert({ id: PREVIEW_DRIVER_ID, name: PREVIEW_DRIVER_NAME, capacity_kg: 5000, regions: [], active: false, sort: 9999, phone: "010-0000-0000", updated_at: new Date().toISOString() }),
    "샘플 기사 만들기",
  );
}

/** 이 기사의 예전 링크와 기록을 모두 지운다 */
export async function clearPreviewSample(): Promise<void> {
  const db = createSupabaseAdminClient();
  const links = must<{ token: string }[]>(await db.from("quote_delivery_driver_links").select("token").eq("truck_id", PREVIEW_DRIVER_ID), "샘플 링크 읽기");
  const tokens = links.map((l) => l.token);
  if (tokens.length) {
    await deletePhotosOf(tokens);
    for (const t of ["quote_delivery_stop_events", "quote_delivery_alerts", "quote_delivery_messages", "quote_delivery_history", "quote_delivery_replaced_links"])
      must(await db.from(t).delete().in("token", tokens), "샘플 기록 지우기");
    must(await db.from("quote_delivery_driver_links").delete().in("token", tokens), "샘플 링크 지우기");
  }
  must(await db.from("quote_delivery_day_links").delete().eq("truck_id", PREVIEW_DRIVER_ID), "샘플 하루 링크 지우기");
}

const usable = (r: OrderRow) => !!r.bags && /\d/.test(r.address);

/** 새 샘플 운행을 만든다. 돌려주는 값: 오늘 날짜 · 하루 링크 토큰 · 첫 운행 토큰 · 운행별 곳 수 */
export async function makePreviewSample(by: string): Promise<{ date: string; dayToken: string; firstToken: string; trips: number[] }> {
  const date = kstDate(Date.now());
  await ensureDriver();
  await clearPreviewSample();

  // 권역 하나를 골라 그 안에서 (가까운 곳끼리) 운행을 만든다
  const rows = sampleSheet(date).rows.filter(usable);
  const regions = [...new Set(rows.map((r) => r.quoteNo.split("-")[1]))];
  const region = regions[rand(0, regions.length - 1)];
  const pool = shuffle(rows.filter((r) => r.quoteNo.split("-")[1] === region));
  const tripCount = rand(1, 2);
  const trips: OrderRow[][] = [];
  for (let i = 0; i < tripCount; i++) trips.push(pool.splice(0, rand(2, 4)));

  const tokens: string[] = [];
  // 창고: 운행마다 등록된 창고 중 하나 (2운행이면 될 수 있으면 다른 창고) — [샘플 배차 이력]의 '출발 창고' 시험용
  // 등록된 창고가 2곳보다 적으면 가짜 '샘플 2창고'(주소는 기본 창고와 같음)를 더해 운행마다 다르게 보이게
  const listed = shuffle(await readDepots().catch(() => []));
  const depots = listed.length >= 2 ? listed : [listed[0] ?? BUILTIN_DEPOT, { ...(listed[0] ?? BUILTIN_DEPOT), name: "샘플 2창고" }];
  const depotOf = (i: number) => depots[i % depots.length];
  // 출발 예정은 지금부터 10분쯤 뒤 (10분 단위, 밤 10시까지) — 08:00 으로 두면 관리자 모드에 '시간 지남'으로 뜬다
  let start = Math.min(22 * 60, Math.ceil((minOfDay(Date.now()) + 10) / 10) * 10);
  for (const [i, list] of trips.entries()) {
    // 약속 시간: 운행마다 적어도 1곳, 나머지는 반쯤. 배차 계획이 짠 순서대로 가면 지킬 수 있게
    // (도착 예정 + 20~60분 여유, 30분 단위로 올림). '~11:00까지' 또는 '10:00~12:00'
    const sure = rand(0, list.length - 1);
    let at = start;
    const stops = list.map((r, j) => {
      const driveMin = rand(10, 30);
      at += driveMin;
      const eta = at;
      at += DEFAULT_UNLOAD[placeOf(r.unloadPlace)];
      const has = j === sure || Math.random() < 0.5;
      const to = Math.min(23 * 60 + 30, Math.ceil((eta + rand(20, 60)) / 30) * 30);
      const window = !has ? null : Math.random() < 0.5 ? { from: null, to } : { from: Math.max(0, to - 120), to };
      return {
        quoteNos: [r.quoteNo],
        apt: r.apartment,
        addr: r.address,
        items: `${r.item} ${r.unitKg}kg×${r.bags}포`,
        unloadPlace: r.unloadPlace,
        unloadMethod: r.unloadMethod,
        tonbag: false,
        window,
        driveMin,
        driveKm: null,
        contactName: r.contactName,
        // 아파트 안내 문자가 실제로 나가지 않게 비워 둔다
        contactMobile: "",
        contactOffice: "",
      };
    });
    const backDriveMin = rand(20, 45);
    const made = await createLink(
      { deliveryDate: date, tripId: `샘플 · ${i + 1}노선`, driverId: PREVIEW_DRIVER_ID, plannedStartMin: start, backDriveMin, rest: null, source: "estimate", stops, depot: { name: depotOf(i).name, addr: depotOf(i).address } },
      by,
      true,
    );
    if ("error" in made) throw new Error(made.error);
    tokens.push(made.token);
    // 다음 운행: 대충 이 운행이 끝난 뒤 (운전 + 하차 25분씩 + 복귀 + 상차 30분)
    start = Math.min(23 * 60, start + stops.reduce((n, s) => n + s.driveMin + 25, 0) + backDriveMin + 30);
  }
  const day = await ensureDayLink(date, PREVIEW_DRIVER_ID, by);
  return { date, dayToken: day.token, firstToken: tokens[0], trips: trips.map((t) => t.length) };
}

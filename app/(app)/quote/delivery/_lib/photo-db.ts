// 도착지 사진 (피드백 6-4, 표 quote_delivery_photos · 비공개 보관함 delivery-photos). 서버에서만 부른다 (secret 키).
// 기사님 화면이 휴대폰에서 줄인 사진을 보내면 여기서 보관함에 올리고 한 줄 남긴다.
// 보여 줄 때는 잠깐(1시간) 쓰는 주소를 만든다. 배송 완료 기록 보관 기한이 지나면 지운다 (deleteOldPhotos).

import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const TABLE = "quote_delivery_photos";
const BUCKET = "delivery-photos";
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
}

export type PhotoMeta = { token: string; deliveryDate: string; tripId: string; driverName: string; seq: number; quoteNo: string | null; apt: string };

/** 사진 한 장 올리기. kind: arrive = [📷 도착] 때, extra = [📷 사진 더 찍기] */
export async function savePhoto(meta: PhotoMeta, bytes: Uint8Array, contentType: string, kind: "arrive" | "extra" | "weigh"): Promise<void> {
  const ext = TYPES[contentType];
  if (!ext) throw new Error("사진 파일만 올릴 수 있습니다");
  if (!bytes.length || bytes.length > PHOTO_MAX_BYTES) throw new Error("사진이 너무 큽니다");
  const db = createSupabaseAdminClient();
  const path = `${meta.deliveryDate}/${meta.token}/${meta.seq}-${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  check(await db.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: false }), "사진 올리기");
  const ins = await db.from(TABLE).insert({
    token: meta.token,
    delivery_date: meta.deliveryDate,
    trip_id: meta.tripId,
    driver_name: meta.driverName,
    seq: meta.seq,
    quote_no: meta.quoteNo,
    apt: meta.apt.slice(0, 100),
    path,
    kind,
  });
  if (ins.error) {
    await db.storage.from(BUCKET).remove([path]);
    throw new Error(`사진 기록 실패: ${ins.error.message}`);
  }
}

/** 링크들의 배송지마다 사진 수 ("토큰|번호" → 장 수) */
export async function photoCounts(tokens: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!tokens.length) return out;
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("token, seq").in("token", tokens);
  check(res, "사진 수 읽기");
  for (const r of (res.data ?? []) as { token: string; seq: number }[]) out.set(`${r.token}|${r.seq}`, (out.get(`${r.token}|${r.seq}`) ?? 0) + 1);
  return out;
}

/** 배송지 하나의 사진 (찍은 순, 잠깐 쓰는 주소 1시간) */
/** withWeigh: 사무실 사진 칸 · 첫 배송지(seq 1)면 관공서 계근표 사진(seq 0)도 앞에 같이 */
export async function photosOf(token: string, seq: number, withWeigh = false): Promise<{ url: string; at: number; kind: string; seq: number; driver: string }[]> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("path, at, kind, seq, driver_name").eq("token", token).in("seq", withWeigh && seq === 1 ? [0, 1] : [seq]).order("at");
  check(res, "사진 읽기");
  const rows = (res.data ?? []) as { path: string; at: string; kind: string; seq: number; driver_name: string }[];
  if (!rows.length) return [];
  const signed = await db.storage.from(BUCKET).createSignedUrls(
    rows.map((r) => r.path),
    60 * 60,
  );
  check(signed, "사진 주소 만들기");
  return rows.flatMap((r, i) => {
    const url = signed.data?.[i]?.signedUrl;
    return url ? [{ url, at: Date.parse(r.at), kind: r.kind, seq: r.seq, driver: r.driver_name }] : [];
  });
}

/** 링크들의 사진을 모두 지운다 (관리자 모드 [리셋] · 🎲 샘플 새로 만들기) */
export async function deletePhotosOf(tokens: string[]): Promise<void> {
  if (!tokens.length) return;
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("path").in("token", tokens);
  check(res, "사진 찾기");
  const paths = ((res.data ?? []) as { path: string }[]).map((r) => r.path);
  if (paths.length) check(await db.storage.from(BUCKET).remove(paths), "사진 파일 지우기");
  check(await db.from(TABLE).delete().in("token", tokens), "사진 기록 지우기");
}

/** 링크 한 곳(seq)의 사진만 지운다 (관리자 모드 [빼기]: 뺀 곳은 기록을 남기지 않는다) */
export async function deletePhotosOfStop(token: string, seq: number): Promise<void> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("path").eq("token", token).eq("seq", seq);
  check(res, "사진 찾기");
  const paths = ((res.data ?? []) as { path: string }[]).map((r) => r.path);
  if (paths.length) check(await db.storage.from(BUCKET).remove(paths), "사진 파일 지우기");
  check(await db.from(TABLE).delete().eq("token", token).eq("seq", seq), "사진 기록 지우기");
}

/** 이 날짜보다 오래된 사진을 지운다 (배송 완료 기록 보관 기한과 같이) */
export async function deleteOldPhotos(before: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("path").lt("delivery_date", before).limit(1000);
  check(res, "오래된 사진 찾기");
  const paths = ((res.data ?? []) as { path: string }[]).map((r) => r.path);
  if (!paths.length) return;
  check(await db.storage.from(BUCKET).remove(paths), "오래된 사진 파일 지우기");
  check(await db.from(TABLE).delete().in("path", paths), "오래된 사진 기록 지우기");
}

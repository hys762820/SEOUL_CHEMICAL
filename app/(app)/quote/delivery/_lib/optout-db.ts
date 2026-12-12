// 서버에서만 쓴다 (secret 키).
import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { smsNumber } from "./phone";

// 고객 안내 문자 수신거부 (quote_delivery_optouts).
// 보낼 때: 번호마다 링크 코드를 만들어 문자 끝에 붙이고, 이미 거부한 번호면 보내지 않는다.
// 링크에서 [그만 받기]: 그 번호를 거부로 바꾸고 사무실에 '번호 확인 필요' 알림.

export const OPTOUT_CODE_RE = /^[A-Za-z0-9_-]{16,40}$/;

type Row = { phone: string; code: string; apt: string | null; token: string | null; out_at: string | null };

/** 수신거부 링크 주소의 앞부분 (기사 링크와 같은 사이트) */
export function optoutBase(): string {
  const v = process.env.NEXT_PUBLIC_DRIVER_LINK_BASE?.trim();
  if (v) return v.replace(/\/$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return prod ? `https://${prod}` : "http://localhost:3000";
}

export const optoutUrl = (code: string) => `${optoutBase()}/quote/delivery/d/r/${code}`;

/**
 * 고객 문자 보내기 전에: 거부한 번호면 { out: true }, 아니면 링크 코드 (없으면 만든다).
 * 010 이 아니면 null (문자를 안 보내는 번호).
 */
export async function optoutFor(to: string | null, apt: string, token: string): Promise<{ out: true } | { out: false; code: string } | null> {
  const phone = smsNumber(to);
  if (!phone) return null;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("quote_delivery_optouts").select("phone, code, out_at").eq("phone", phone).maybeSingle<Pick<Row, "phone" | "code" | "out_at">>();
  if (error) throw new Error(`수신거부 읽기: ${error.message}`);
  if (data?.out_at) return { out: true };
  if (data) {
    await db.from("quote_delivery_optouts").update({ apt: apt.slice(0, 100), token }).eq("phone", phone);
    return { out: false, code: data.code };
  }
  const code = randomBytes(12).toString("base64url");
  const ins = await db.from("quote_delivery_optouts").insert({ phone, code, apt: apt.slice(0, 100), token });
  if (ins.error) {
    // 동시에 만든 경우: 다시 읽는다
    const again = await db.from("quote_delivery_optouts").select("code, out_at").eq("phone", phone).maybeSingle<Pick<Row, "code" | "out_at">>();
    if (again.data) return again.data.out_at ? { out: true } : { out: false, code: again.data.code };
    throw new Error(`수신거부 만들기: ${ins.error.message}`);
  }
  return { out: false, code };
}

/** 링크 화면: 코드로 배송지 이름 · 이미 거부했는지 */
export async function optoutInfo(code: string): Promise<{ apt: string | null; out: boolean } | null> {
  if (!OPTOUT_CODE_RE.test(code)) return null;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("quote_delivery_optouts").select("apt, out_at").eq("code", code).maybeSingle<Pick<Row, "apt" | "out_at">>();
  if (error) throw new Error(`수신거부 읽기: ${error.message}`);
  return data ? { apt: data.apt, out: !!data.out_at } : null;
}

/** [그만 받기]: 거부로 바꾸고 사무실에 알림 (이미 거부했으면 그대로) */
export async function optoutConfirm(code: string): Promise<boolean> {
  if (!OPTOUT_CODE_RE.test(code)) return false;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("quote_delivery_optouts").select("phone, apt, token, out_at").eq("code", code).maybeSingle<Omit<Row, "code">>();
  if (error) throw new Error(`수신거부 읽기: ${error.message}`);
  if (!data) return false;
  if (data.out_at) return true;
  const up = await db.from("quote_delivery_optouts").update({ out_at: new Date().toISOString() }).eq("code", code);
  if (up.error) throw new Error(`수신거부 저장: ${up.error.message}`);
  if (data.token) {
    await db.from("quote_delivery_alerts").insert({
      at: new Date().toISOString(),
      token: data.token,
      text: `${data.apt ?? "배송지"} 담당자가 안내 문자 수신거부 (끝자리 ${data.phone.slice(-4)}) · 이력관리에서 현장 번호 확인 필요`,
      level: "warn",
    });
  }
  return true;
}

export type OptoutRow = { code: string; apt: string | null; tail: string; outAt: number };

/** 운영 관리 '문자 수신거부': 거부한 번호 (최근 순). 번호는 끝 4자리만 내보낸다 */
export async function optoutList(): Promise<OptoutRow[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("quote_delivery_optouts").select("phone, code, apt, out_at").not("out_at", "is", null).order("out_at", { ascending: false });
  if (error) throw new Error(`수신거부 읽기: ${error.message}`);
  return ((data ?? []) as Pick<Row, "phone" | "code" | "apt" | "out_at">[]).map((r) => ({ code: r.code, apt: r.apt, tail: r.phone.slice(-4), outAt: Date.parse(r.out_at!) }));
}

/** [다시 받기]: 거부를 푼다. 다음 안내 문자부터 다시 간다 (링크 코드는 그대로) */
export async function optoutUndo(code: string): Promise<void> {
  if (!OPTOUT_CODE_RE.test(code)) throw new Error("잘못된 항목입니다");
  const db = createSupabaseAdminClient();
  const { error } = await db.from("quote_delivery_optouts").update({ out_at: null }).eq("code", code);
  if (error) throw new Error(`수신거부 풀기: ${error.message}`);
}

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { classifyRecipient } from "../classify";
import { importId, mergeKeyOf, normPhones, regionFromPick, resolveRegion } from "../recipient-import";
import { TYPE_LABEL, type RecipientType } from "../types";
import { sampleRecipientsFlag } from "./data";
import { audit, type Result } from "./jobs";

// 수신처 고치기·추가 (서버 전용). 호출하는 Server Action 이 먼저 로그인·허용 목록을 확인한다.
// 직원이 바꾼 분류·지역은 '수동'으로 저장해 가져오기 스크립트를 다시 돌려도 덮어쓰지 않는다.
// 바꾸면 updated_at 이 바뀌어, 열어 둔 다른 직원 화면도 다음 확인(20초 안)에 새로 그린다.

const db = () => createSupabaseAdminClient();
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

export type RecipientPatch = {
  faxSelected?: string | null;
  officeSelected?: string | null;
  kind?: RecipientType;
  region?: { regionKey: string; sigungu: string };
  /** 거래처 목록 '수정': 직접 고치는 칸. 빈 값이면 지운다. 고친 칸은 manual_fields 에 적어 다시 가져와도 지킨다 */
  name?: string;
  fax?: string;
  office?: string;
  mobile?: string;
  detailAddress?: string;
  /** 메일 주소 (메일 발송에 쓴다). 빈 값이면 지운다 */
  email?: string;
};

/** 메일 주소 형식 확인 (빈 값은 '지움'이라 통과) */
const emailOk = (v: string) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** 번호 칸 하나를 직접 고칠 때: 고친 번호를 후보 맨 앞에 두고 '고른 번호'로 정한다. 빈 값이면 번호를 모두 지운다 */
const setNumber = (cur: Record<string, unknown>, field: "fax" | "office", v: string, up: Record<string, unknown>) => {
  const n = normPhones(v).nums[0] ?? null;
  if (v.trim() && !n) return false;
  const cands = ((cur[`${field}_candidates`] as string[] | null) ?? []).filter((x) => x !== n);
  up[`${field}_candidates`] = n ? [n, ...cands] : [];
  up[`${field}_selected`] = n;
  if (field === "fax") up.fax = n;
  return true;
};

export async function updateRecipient(id: string, patch: RecipientPatch, user: string): Promise<Result> {
  const { data: cur, error: e0 } = await db().from("weather_recipients").select("*").eq("id", id).maybeSingle();
  if (e0) return { ok: false, msg: e0.message };
  if (!cur) return { ok: false, msg: "수신처를 찾지 못했습니다" };
  const up: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: user };
  const said: string[] = [];
  if ("faxSelected" in patch) {
    const v = patch.faxSelected ?? null;
    if (v && !(cur.fax_candidates ?? []).includes(v)) return { ok: false, msg: "후보에 없는 팩스번호입니다" };
    up.fax_selected = v;
    said.push(v ? `팩스 ${v}` : "팩스 선택 해제");
  }
  if ("officeSelected" in patch) {
    const v = patch.officeSelected ?? null;
    if (v && !(cur.office_candidates ?? []).includes(v)) return { ok: false, msg: "후보에 없는 사무실번호입니다" };
    up.office_selected = v;
    said.push(v ? `사무실번호 ${v}` : "사무실번호 선택 해제");
  }
  if (patch.kind) {
    if (!["apt", "gov", "etc"].includes(patch.kind)) return { ok: false, msg: "분류가 올바르지 않습니다" };
    up.kind = patch.kind;
    up.type_source = "manual";
    up.type_reason = `직원이 '${TYPE_LABEL[patch.kind]}'(으)로 바꿈 (${today()})`;
    said.push(`분류 ${TYPE_LABEL[patch.kind]}`);
  }
  if (patch.region) {
    const r = regionFromPick(patch.region.regionKey, patch.region.sigungu);
    if (!r) return { ok: false, msg: "시·군·구를 찾지 못했습니다" };
    Object.assign(up, { region_key: r.regionKey, sido: r.sido, sigungu: r.sigungu, area_code: r.areaCode, nx: r.nx, ny: r.ny, region_status: "ok", region_source: "manual", region_note: `직원이 지정 (${today()})` });
    said.push(`지역 ${r.sigungu}`);
  }
  // 직접 고치는 칸 (거래처 목록 '수정')
  const manual = new Set<string>((cur.manual_fields as string[] | null) ?? []);
  if (patch.name !== undefined) {
    const v = patch.name.replace(/\s+/g, " ").trim();
    if (!v) return { ok: false, msg: "거래처 이름을 적어 주세요" };
    if (v !== cur.name) {
      up.name = v;
      manual.add("name");
      said.push(`이름 ${v}`);
    }
  }
  for (const [field, label] of [
    ["fax", "팩스"],
    ["office", "사무실번호"],
  ] as const) {
    const v = patch[field];
    if (v === undefined) continue;
    const before = field === "fax" ? (cur.fax_selected ?? cur.fax ?? "") : (cur.office_selected ?? (cur.office_candidates ?? [])[0] ?? "");
    if ((normPhones(v).nums[0] ?? "") === before) continue;
    if (!setNumber(cur, field, v, up)) return { ok: false, msg: `${label} 번호를 확인해 주세요` };
    manual.add(field);
    said.push(`${label} ${normPhones(v).nums[0] ?? "지움"}`);
  }
  if (patch.mobile !== undefined) {
    const n = normPhones(patch.mobile).nums[0] ?? null;
    if (patch.mobile.trim() && !n) return { ok: false, msg: "휴대전화 번호를 확인해 주세요" };
    if (n !== (cur.mobile ?? null)) {
      up.mobile = n;
      manual.add("mobile");
      said.push(`휴대전화 ${n ?? "지움"}`);
    }
  }
  if (patch.email !== undefined) {
    const v = patch.email.trim();
    if (!emailOk(v)) return { ok: false, msg: "이메일 주소를 확인해 주세요" };
    if ((v || null) !== (cur.email ?? null)) {
      up.email = v || null;
      manual.add("email");
      said.push(`이메일 ${v || "지움"}`);
    }
  }
  if (patch.detailAddress !== undefined) {
    const v = patch.detailAddress.trim() || null;
    if (v !== (cur.detail_address ?? null)) {
      up.detail_address = v;
      manual.add("detail_address");
      said.push("주소");
    }
  }
  if (manual.size) up.manual_fields = [...manual];
  if (!said.length) return { ok: false, msg: "바꿀 내용이 없습니다" };
  const { error } = await db().from("weather_recipients").update(up).eq("id", id);
  if (error) return { ok: false, msg: error.message };
  await audit("recipient-edit", user, { id, ...patch });
  return { ok: true, msg: `${cur.name} — ${said.join(" · ")} 저장했습니다 (모든 직원 화면에 반영)` };
}

export type NewRecipient = { name: string; regionKey: string; sigungu: string; fax: string; office: string; detail: string; email?: string };

/** 화면에서 새 수신처 추가: 가져오기와 같은 함수로 번호를 정리하고 자동 분류한다 */
export async function addRecipient(input: NewRecipient, sampleMode: boolean, user: string): Promise<Result> {
  const name = input.name.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, msg: "이름을 적어 주세요" };
  const region = input.regionKey && input.sigungu ? regionFromPick(input.regionKey, input.sigungu) : resolveRegion(null, input.detail);
  if (input.regionKey && input.sigungu && !region) return { ok: false, msg: "시·군·구를 찾지 못했습니다" };
  const reg = region!;
  const email = (input.email ?? "").trim();
  if (!emailOk(email)) return { ok: false, msg: "이메일 주소를 확인해 주세요" };
  const fax = normPhones(input.fax),
    office = normPhones(input.office);
  const cls = classifyRecipient(name, [reg.sido, reg.sigungu, input.detail].filter(Boolean).join(" "));
  const isSample = await sampleRecipientsFlag(sampleMode);
  const mergeKey = (isSample ? "sample:" : "") + mergeKeyOf(name, reg);
  const id = importId(mergeKey);
  const { data: dup } = await db().from("weather_recipients").select("id, deleted_at").eq("merge_key", mergeKey).maybeSingle();
  if (dup && !dup.deleted_at) return { ok: false, msg: "같은 이름·지역의 수신처가 이미 있습니다" };
  if (dup) {
    // 예전에 삭제한 같은 수신처: 새로 만들지 않고 되살린다 (지난 이력과 같은 번호를 쓰게)
    const { error: e1 } = await db().from("weather_recipients").update({ deleted_at: null, deleted_by: null, updated_at: new Date().toISOString() }).eq("id", dup.id);
    if (e1) return { ok: false, msg: e1.message };
    await audit("recipient-restore", user, { id: dup.id });
    return { ok: true, msg: `예전에 삭제한 같은 수신처(${dup.id})를 되살렸습니다. 연락처는 '정보'에서 확인하세요` };
  }
  const now = new Date().toISOString();
  const { error } = await db()
    .from("weather_recipients")
    .insert({
      id,
      merge_key: mergeKey,
      is_sample: isSample,
      name,
      kind: cls.type,
      type_source: "auto",
      type_reason: cls.reason,
      region_key: reg.regionKey,
      sido: reg.sido,
      sigungu: reg.sigungu,
      area_code: reg.areaCode,
      nx: reg.nx,
      ny: reg.ny,
      region_status: reg.status,
      region_source: input.regionKey ? "manual" : "auto",
      region_note: reg.note,
      detail_address: input.detail.trim() || null,
      fax: fax.nums[0] ?? null,
      fax_candidates: fax.nums,
      office_candidates: office.nums,
      email: email || null,
      note: [fax.note && `팩스 칸: ${fax.note}`, office.note && `사무실번호 칸: ${office.note}`].filter(Boolean).join(" / ") || null,
      consent: true,
      created_at: now,
      updated_at: now,
      updated_by: user,
    });
  if (error) return { ok: false, msg: error.message };
  await audit("recipient-add", user, { id, kind: cls.type });
  return { ok: true, msg: `${name} 추가 — 자동 분류: ${TYPE_LABEL[cls.type]} (${cls.reason})` };
}

/**
 * 수신처 삭제 (2026-12-06): 행은 남기고 '삭제됨'(deleted_at) 표시만 한다.
 * 화면·묶음 발송·실제 발송 대상에서 빠지고, 지난 발송 이력은 그대로 남는다. 엑셀을 다시 가져와도 삭제는 유지된다.
 */
export async function deleteRecipient(id: string, user: string): Promise<Result> {
  const now = new Date().toISOString();
  const { data, error } = await db().from("weather_recipients").update({ deleted_at: now, deleted_by: user, updated_at: now }).eq("id", id).is("deleted_at", null).select("id, name");
  if (error) return { ok: false, msg: error.message };
  if (!data?.length) return { ok: false, msg: "이미 삭제했거나 없는 수신처입니다" };
  await audit("recipient-delete", user, { id });
  return { ok: true, msg: `${data[0].name} 수신처를 삭제했습니다` };
}

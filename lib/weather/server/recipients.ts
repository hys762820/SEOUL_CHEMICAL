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
  if (!said.length) return { ok: false, msg: "바꿀 내용이 없습니다" };
  const { error } = await db().from("weather_recipients").update(up).eq("id", id);
  if (error) return { ok: false, msg: error.message };
  await audit("recipient-edit", user, { id, ...patch });
  return { ok: true, msg: `${cur.name} — ${said.join(" · ")} 저장했습니다 (모든 직원 화면에 반영)` };
}

export type NewRecipient = { name: string; regionKey: string; sigungu: string; fax: string; office: string; detail: string };

/** 화면에서 새 수신처 추가: 가져오기와 같은 함수로 번호를 정리하고 자동 분류한다 */
export async function addRecipient(input: NewRecipient, sampleMode: boolean, user: string): Promise<Result> {
  const name = input.name.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, msg: "이름을 적어 주세요" };
  const region = input.regionKey && input.sigungu ? regionFromPick(input.regionKey, input.sigungu) : resolveRegion(null, input.detail);
  if (input.regionKey && input.sigungu && !region) return { ok: false, msg: "시·군·구를 찾지 못했습니다" };
  const reg = region!;
  const fax = normPhones(input.fax),
    office = normPhones(input.office);
  const cls = classifyRecipient(name, [reg.sido, reg.sigungu, input.detail].filter(Boolean).join(" "));
  const isSample = await sampleRecipientsFlag(sampleMode);
  const mergeKey = (isSample ? "sample:" : "") + mergeKeyOf(name, reg);
  const id = importId(mergeKey);
  const { data: dup } = await db().from("weather_recipients").select("id").eq("merge_key", mergeKey).maybeSingle();
  if (dup) return { ok: false, msg: "같은 이름·지역의 수신처가 이미 있습니다" };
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

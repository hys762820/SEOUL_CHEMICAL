import { getWeatherSms, maskNo } from "@/app/(app)/weather/_adapters/sms";
import { getSender, realSendEnabled, type SendChannel } from "@/lib/adapters/sender";
import { mockSender } from "@/lib/adapters/sender/sample";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BUNDLE_TYPES, hasContact, sigMatch, unitNameOf } from "../recipients";
import { SMS_NAME_MARK, recipientSubject } from "../message";
import { normalizeSettings } from "../settings";
import type { Channel, Recipient, RecipientKind, StageId } from "../types";
import { sampleRecipientsFlag, toRecipient } from "./data";

// 승인·취소·재발송·확인·설정 저장 (서버 전용). 호출하는 쪽(Server Action · 예약 실행)이 먼저 권한을 확인한다.
// 회사 규칙: 담당자가 승인한 건만 보낸다. 자동 발송은 없다. 기본은 모의 발송(REAL_SEND_ENABLED=true일 때만 실제).

const db = () => createSupabaseAdminClient();
type Row = Record<string, unknown>;
export type Result = { ok: true; msg: string; id?: number } | { ok: false; msg: string };

export async function audit(action: string, actor: string, detail: unknown) {
  await db().from("weather_audit_log").insert({ action, actor, detail });
}

/**
 * 묶음(유형 × 시·도)의 포함 시·군·구 안 수신처 (수신거부 제외 전). 화면과 같은 판단(sigMatch)을 쓴다:
 * '수원시'처럼 시 단위로만 정한 수신처도 그 시의 구가 켜져 있으면 든다. 샘플 모드·실제 자료 구분도 화면과 같다.
 */
async function bundleRecipients(regionKey: string, kind: RecipientKind, sigungu: string[], sampleMode: boolean): Promise<Recipient[]> {
  const isSample = await sampleRecipientsFlag(sampleMode);
  const out: Recipient[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from("weather_recipients").select("*").eq("is_sample", isSample).is("deleted_at", null).eq("region_key", regionKey).in("kind", [...BUNDLE_TYPES[kind]]).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data as Row[]).map(toRecipient));
    if (data.length < 1000) break;
  }
  const on = new Set(sigungu);
  return out.filter((r) => sigMatch(r.sigungu, on));
}

/* ───────── 승인 ───────── */
export type ApproveInput = {
  regionKey: string;
  kind: RecipientKind;
  stage: StageId;
  issuedAt: string;
  sigungu: string[];
  excludedIds: string[];
  channels: Channel[];
  /** null 또는 지금보다 이른 시각이면 즉시 발송 */
  scheduledAt: string | null;
  periodText: string | null;
  /**
   * html: 메일로 보낼 본문 (알림 미리보기의 메일과 같은 모양).
   * bySig: 시·군·구(승인 창 '포함한 시·군·구' 한 줄)마다의 안내문. 수신처는 자기 시·군·구의 안내문을 받고, 맞는 줄이 없으면 위 시·도 안내문 (2026-12-07)
   */
  message: OneMessage & { bySig?: Record<string, OneMessage> };
  alertId: number | null;
  isSample: boolean;
};

/** sender: 알림 설정의 발신 표기 (관공서 문자 맨 끝 서명, 2026-12-10) */
// sms: 알림 미리보기의 문자와 같은 글 (2026-12-11). 관공서는 받는 곳 이름 자리에 SMS_NAME_MARK 가 들어 있다
type OneMessage = { subject: string; title: string; lines: string[]; html?: string; sender?: string; sms?: string };
/** 테스트 번호 문자는 발송 한 번(채널 하나)에 이만큼까지만 보낸다 (관공서는 받는 곳마다 글이 달라 많아질 수 있음) */
const SMS_TEST_MAX = 10;

export async function approveJob(input: ApproveInput, user: string): Promise<Result> {
  if (!input.channels.length) return { ok: false, msg: "채널을 하나 이상 고르세요" };
  if (!input.sigungu.length) return { ok: false, msg: "포함한 시·군·구가 없습니다" };
  // 대상 수는 화면 값을 믿지 않고 DB 수신처로 다시 센다 (연락처가 없는 곳은 빠짐)
  const recs = await bundleRecipients(input.regionKey, input.kind, input.sigungu, input.isSample);
  const ex = new Set(input.excludedIds);
  const target = recs.filter((r) => !r.optout && !ex.has(r.id) && hasContact(r)).length;
  const optout = recs.filter((r) => r.optout).length;
  if (!target) return { ok: false, msg: "보낼 대상이 없습니다 (수신거부·제외 확인)" };

  // 시·군·구별 개별 발송 (2026-12-08): 같은 묶음·채널에서 이미 보낸 시·군·구와 겹치면 막는다 (두 번 보내지 않게)
  const { data: dup } = await db()
    .from("weather_send_jobs")
    .select("approved_by")
    .eq("kind", input.kind)
    .eq("region_key", input.regionKey)
    .eq("stage", input.stage)
    .eq("issued_at", input.issuedAt)
    .eq("is_sample", input.isSample)
    .neq("status", "canceled")
    .is("retry_of", null)
    .eq("channels", `{${input.channels.join(",")}}`)
    .overlaps("sigungu", input.sigungu)
    .limit(1)
    .maybeSingle();
  if (dup) return { ok: false, msg: `이미 ${dup.approved_by ?? "다른 직원"}님이 보낸 시·군·구가 들어 있습니다` };

  // 예약 발송은 없앴다: 화면이 시각을 보내더라도 승인하면 바로 보낸다
  const when: string | null = null;
  const { data, error } = await db()
    .from("weather_send_jobs")
    .insert({
      region_key: input.regionKey,
      kind: input.kind,
      stage: input.stage,
      issued_at: input.issuedAt,
      sigungu: input.sigungu,
      excluded_ids: input.excludedIds,
      channels: input.channels,
      target_count: target,
      optout_count: optout,
      period_text: input.periodText,
      message: input.message,
      scheduled_at: when,
      status: "scheduled",
      approved_by: user,
      alert_id: input.alertId,
      is_sample: input.isSample,
    })
    .select("id")
    .single();
  if (error) {
    // 23505: 같은 유형+시·도+단계+발표 시각+채널이 이미 있음 → 먼저 승인한 사람을 알려 준다 (채널별 승인, 2026-12-07)
    if (error.code === "23505") {
      const { data: prev } = await db()
        .from("weather_send_jobs")
        .select("approved_by, approved_at")
        .eq("kind", input.kind)
        .eq("region_key", input.regionKey)
        .eq("stage", input.stage)
        .eq("issued_at", input.issuedAt)
        .eq("is_sample", input.isSample)
        .neq("status", "canceled")
        .is("retry_of", null)
        .eq("channels", `{${input.channels.join(",")}}`)
        .limit(1)
        .maybeSingle();
      return { ok: false, msg: `이미 ${prev?.approved_by ?? "다른 직원"}님이 승인했습니다` };
    }
    return { ok: false, msg: error.message };
  }
  const id = Number(data.id);
  await audit("approve", user, { id, ...input, message: undefined, target });
  const note = when ? undefined : await dispatchJob(id);
  return { ok: true, id, msg: when ? "예약 승인 완료" : `승인하고 발송 처리${note ? ` · ${note}` : ""}` };
}

/* ───────── 발송 (승인된 건만) ───────── */
const CONTACT: Record<Channel, "fax" | "mobile" | "email"> = { fax: "fax", sms: "mobile", talk: "mobile", mail: "email" };

/** 보낸 뒤 화면에 덧붙일 말(문자 테스트 번호 발송 결과)을 돌려준다. 없으면 undefined */
export async function dispatchJob(id: number): Promise<string | undefined> {
  const { data: job } = await db().from("weather_send_jobs").select("*").eq("id", id).maybeSingle();
  if (!job || job.status !== "scheduled" || !job.approved_by) return;
  // 먼저 상태를 바꿔 두 번 보내지 않게 한다
  const lock = await db().from("weather_send_jobs").update({ status: "sent" }).eq("id", id).eq("status", "scheduled").select("id");
  if (!lock.data?.length) return;

  let recipients: Recipient[];
  const base = (await bundleRecipients(job.region_key, job.kind, job.sigungu ?? [], !!job.is_sample)).filter((r) => !r.optout && hasContact(r));
  if (job.retry_of) {
    // 재발송: 이전 건과 같은 대상 중에서 (모의 발송이라 실패한 곳을 따로 알 수 없어 앞에서부터 실패 수만큼)
    recipients = base.slice(0, job.target_count);
  } else {
    const ex = new Set<string>(job.excluded_ids ?? []);
    recipients = base.filter((r) => !ex.has(r.id));
  }
  // 샘플 예보로 승인한 건은 실제 수신처라도 언제나 모의 발송 (시연 중 실수 방지)
  const sender = job.is_sample ? mockSender : getSender();
  const msg = (job.message ?? {}) as Partial<OneMessage> & { bySig?: Record<string, Partial<OneMessage>> };
  // 수신처를 받을 안내문(시·군·구 줄)별로 나눈다. 맞는 줄이 없으면 시·도 안내문 (2026-12-07)
  const groups = new Map<string, { m: Partial<OneMessage>; list: Recipient[] }>();
  for (const r of recipients) {
    const name = unitNameOf(job.region_key, r.sigungu);
    const key = name && msg.bySig?.[name] ? name : "";
    const g = groups.get(key) ?? { m: key ? msg.bySig![key] : msg, list: [] };
    g.list.push(r);
    groups.set(key, g);
  }
  let anyOk = false;
  let note: string | undefined;
  // 문자 테스트 발송 (2026-12-11): 실제 발송이 켜져 있고 중계·테스트 번호가 있으면, 문자는 거래처가 아니라 테스트 번호 한 곳으로만 간다.
  // 거래처에 가지 않으므로 샘플 예보로 승인한 건도 보낸다(시연용). 기록(weather_send_results)은 거래처 기준이라 모의 발송으로 남긴다.
  const smsTest = realSendEnabled() ? getWeatherSms() : null;
  for (const ch of job.channels as Channel[]) {
    let ok = 0,
      fail = 0;
    if (ch === "sms" && smsTest) {
      const r = await sendSmsTest(job.kind, groups.values(), msg, smsTest);
      if (r.ok) anyOk = true;
      note = r.note;
      await db().from("weather_send_results").insert({ job_id: id, channel: ch, ok: r.ok, fail: r.fail, simulated: true });
      await audit("sms_test", String(job.approved_by), { id, to: maskNo(smsTest.testTo), sent: r.sent, ok: r.ok, fail: r.fail, detail: r.detail });
      continue;
    }
    for (const { m, list } of groups.values()) {
      // 관공서는 받는 곳 이름을 넣어 한 곳씩 보낸다 (2026-12-10, 03안 + 문자 C안): 제목 앞 [이름], 메일 제목은 [이름], 문자는 맨 끝 발신 서명
      const sends =
        job.kind === "gov"
          ? list
              .filter((r) => r[CONTACT[ch]])
              .map((r) => ({
                to: [r[CONTACT[ch]] as string],
                subject: recipientSubject(m.subject ?? "", r.name),
                body: [`[${r.name}] ${m.title ?? ""}`, ...(m.lines ?? []), ...(ch === "sms" && (m.sender ?? msg.sender) ? [`- ${m.sender ?? msg.sender}`] : [])].join("\n"),
              }))
          : [{ to: list.map((r) => r[CONTACT[ch]]).filter((x): x is string => !!x), subject: m.subject ?? "", body: [m.title, ...(m.lines ?? [])].join("\n") }];
      for (const s of sends) {
        if (!s.to.length) continue;
        try {
          const r = await sender.send({ channel: ch as SendChannel, to: s.to, subject: s.subject, body: s.body, html: ch === "mail" ? m.html : undefined });
          ok += r.ok;
          fail += r.fail;
        } catch {
          fail += s.to.length;
        }
      }
    }
    if (ok) anyOk = true;
    await db().from("weather_send_results").insert({ job_id: id, channel: ch, ok, fail, simulated: sender.simulated });
  }
  if (!anyOk) await db().from("weather_send_jobs").update({ status: "failed" }).eq("id", id);
  return note;
}

/**
 * 문자를 테스트 번호 한 곳으로 보낸다. 글은 알림 미리보기의 문자(message.sms)와 같다.
 * 같은 글은 한 번만, 발송 한 번에 SMS_TEST_MAX 통까지. ok/fail 은 그 글을 받을 거래처 수로 센다.
 */
async function sendSmsTest(
  kind: RecipientKind,
  groups: Iterable<{ m: Partial<OneMessage>; list: Recipient[] }>,
  msg: Partial<OneMessage>,
  t: NonNullable<ReturnType<typeof getWeatherSms>>,
): Promise<{ ok: number; fail: number; sent: number; detail: string | null; note: string }> {
  // 받는 글 → 그 글을 받을 거래처 수
  const texts = new Map<string, number>();
  for (const { m, list } of groups) {
    const has = list.filter((r) => r.mobile);
    if (!has.length) continue;
    // 미리보기 첫 줄 '[Web발신]'은 휴대폰이 붙여 보여 주는 말이라 보낼 때는 뺀다
    const base = (m.sms ?? msg.sms ?? [m.title, ...(m.lines ?? [])].join("\n")).replace(/^\[Web발신\]\n/, "");
    const add = (text: string, n: number) => texts.set(text, (texts.get(text) ?? 0) + n);
    if (kind === "gov") for (const r of has) add(base.replaceAll(SMS_NAME_MARK, r.name), 1);
    else add(base, has.length);
  }
  let ok = 0,
    fail = 0,
    sent = 0,
    skipped = 0;
  let detail: string | null = null;
  for (const [text, n] of texts) {
    if (sent >= SMS_TEST_MAX) {
      // 한도를 넘은 글은 보내지 않고 성공으로 센다 (거래처에는 어차피 가지 않음)
      ok += n;
      skipped++;
      continue;
    }
    sent++;
    const r = await t.provider.send(t.testTo, text, msg.subject || undefined).catch((e: unknown) => ({ ok: false, detail: e instanceof Error ? e.message : String(e) }));
    if (r.ok) ok += n;
    else {
      fail += n;
      detail = r.detail;
    }
  }
  const to = maskNo(t.testTo);
  const note = !texts.size
    ? "문자 받을 휴대폰 번호 없음"
    : detail
      ? `문자 테스트 발송 실패(${to}): ${detail}`
      : `문자는 테스트 번호 ${to}로 ${sent}통 보냄${skipped ? ` · ${skipped}통은 생략` : ""}`;
  return { ok, fail, sent, detail, note };
}

/** 예약 시각이 된 승인 건 보내기 (예약 실행에서 호출) */
export async function dispatchDue(): Promise<number> {
  const { data } = await db().from("weather_send_jobs").select("id").eq("status", "scheduled").lte("scheduled_at", new Date().toISOString()).limit(50);
  for (const r of (data as Row[]) ?? []) await dispatchJob(Number(r.id));
  return data?.length ?? 0;
}

/* ───────── 채널 '안 보냄' (2026-12-12) ───────── */
export type SkipInput = { regionKey: string; kind: RecipientKind; stage: StageId; issuedAt: string; sigungu: string[]; excludedIds: string[]; channel: Channel; isSample: boolean };

/**
 * 승인 창 '이 채널은 안 보냄': 이 묶음·단계에서 그 채널은 보내지 않기로 기록한다(status 'skipped', 실제로 보내지 않음).
 * 보낼 곳이 있는 채널이 모두 '보냄' 또는 '안 보냄'이 되면 화면이 그 묶음을 '승인 완료'로 본다. 발송 이력에서 취소하면 되돌아간다.
 * 이미 그 채널로 보낸 시·군·구와 겹치면 막는다(같은 고유 인덱스 · 겹침 검사).
 */
export async function skipJob(input: SkipInput, user: string): Promise<Result> {
  if (!input.sigungu.length) return { ok: false, msg: "포함한 시·군·구가 없습니다" };
  // 승인과 같게: 대상 조정에서 뺀 곳(excludedIds)·수신거부는 세지 않는다
  const ex = new Set(input.excludedIds);
  const recs = (await bundleRecipients(input.regionKey, input.kind, input.sigungu, input.isSample)).filter((r) => !r.optout && !ex.has(r.id) && r[CONTACT[input.channel]]);
  const { data: dup } = await db()
    .from("weather_send_jobs")
    .select("approved_by, status")
    .eq("kind", input.kind)
    .eq("region_key", input.regionKey)
    .eq("stage", input.stage)
    .eq("issued_at", input.issuedAt)
    .eq("is_sample", input.isSample)
    .neq("status", "canceled")
    .is("retry_of", null)
    .eq("channels", `{${input.channel}}`)
    .overlaps("sigungu", input.sigungu)
    .limit(1)
    .maybeSingle();
  if (dup) return { ok: false, msg: `이미 ${dup.approved_by ?? "다른 직원"}님이 ${dup.status === "skipped" ? "'안 보냄'으로 정한" : "보낸"} 시·군·구가 들어 있습니다` };
  const { data, error } = await db()
    .from("weather_send_jobs")
    .insert({
      region_key: input.regionKey,
      kind: input.kind,
      stage: input.stage,
      issued_at: input.issuedAt,
      sigungu: input.sigungu,
      excluded_ids: input.excludedIds,
      channels: [input.channel],
      target_count: recs.length,
      optout_count: 0,
      status: "skipped",
      approved_by: user,
      is_sample: input.isSample,
    })
    .select("id")
    .single();
  if (error) return { ok: false, msg: error.code === "23505" ? "이미 처리된 채널입니다" : error.message };
  await audit("skip", user, { id: Number(data.id), ...input });
  return { ok: true, id: Number(data.id), msg: "안 보냄으로 기록했습니다" };
}

/** 발송 이력의 '안 보냄' 취소: 그 채널이 다시 '다음 차례'가 되고 묶음이 묶음 발송에 돌아온다 */
export async function undoSkip(ids: number[], user: string): Promise<Result> {
  const { data, error } = await db()
    .from("weather_send_jobs")
    .update({ status: "canceled", canceled_by: user, canceled_at: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "skipped")
    .select("id");
  if (error) return { ok: false, msg: error.message };
  await audit("skip-undo", user, { ids });
  return { ok: true, msg: `'안 보냄' ${data.length}건을 취소했습니다 — 다시 보낼 수 있습니다` };
}

/* ───────── 예약 관리 ───────── */
export async function cancelJobs(ids: number[], user: string): Promise<Result> {
  const { data, error } = await db()
    .from("weather_send_jobs")
    .update({ status: "canceled", canceled_by: user, canceled_at: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "scheduled")
    .select("id");
  if (error) return { ok: false, msg: error.message };
  await audit("cancel", user, { ids });
  return { ok: true, msg: `예약 ${data.length}건을 취소했습니다` };
}

export async function editJob(id: number, patch: { scheduledAt: string | null; channels: Channel[] }, user: string): Promise<Result> {
  if (!patch.channels.length) return { ok: false, msg: "채널을 하나 이상 고르세요" };
  const when = patch.scheduledAt && new Date(patch.scheduledAt) > new Date() ? patch.scheduledAt : null;
  const { data, error } = await db()
    .from("weather_send_jobs")
    .update({ scheduled_at: when, channels: patch.channels, edited_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "scheduled")
    .select("id");
  if (error) return { ok: false, msg: error.message };
  if (!data.length) return { ok: false, msg: "이미 발송되었거나 취소된 건입니다" };
  await audit("edit", user, { id, ...patch });
  if (!when) await dispatchJob(id);
  return { ok: true, msg: "예약을 변경했습니다" };
}

export async function resendFailed(ids: number[], user: string): Promise<Result> {
  // 일부 실패(sent + 실패 수)와 전부 실패(failed) 모두 재발송할 수 있다
  const { data: jobs, error } = await db().from("weather_send_jobs").select("*, weather_send_results(fail)").in("id", ids).in("status", ["sent", "failed"]);
  if (error) return { ok: false, msg: error.message };
  const { data: done } = await db().from("weather_send_jobs").select("retry_of").in("retry_of", ids).neq("status", "canceled");
  const already = new Set(((done as Row[]) ?? []).map((r) => Number(r.retry_of)));
  // 재발송은 담당자가 누른 그 자리에서 바로 보낸다 (예약 없이). 누른 사람이 승인자로 남는다
  let n = 0,
    count = 0;
  const sentIds: number[] = [];
  for (const j of (jobs as Row[]) ?? []) {
    const fail = ((j.weather_send_results as Row[]) ?? []).reduce((a, x) => a + Number(x.fail ?? 0), 0);
    if (!fail || already.has(Number(j.id))) continue;
    const { data: row, error: e } = await db()
      .from("weather_send_jobs")
      .insert({
        region_key: j.region_key,
        kind: j.kind,
        stage: j.stage,
        issued_at: j.issued_at,
        sigungu: j.sigungu,
        excluded_ids: j.excluded_ids,
        channels: j.channels,
        target_count: fail,
        period_text: j.period_text,
        message: j.message,
        scheduled_at: null,
        status: "scheduled",
        approved_by: user,
        alert_id: j.alert_id,
        retry_of: j.id,
        is_sample: j.is_sample,
      })
      .select("id")
      .single();
    if (!e && row) {
      n++;
      count += fail;
      sentIds.push(Number(row.id));
    }
  }
  await audit("resend", user, { ids, n });
  for (const id of sentIds) await dispatchJob(id);
  return n ? { ok: true, msg: `실패 ${count}곳을 재발송했습니다` } : { ok: false, msg: "재발송할 건이 없습니다" };
}

/* ───────── 내부 알림 공동 확인 ───────── */
export async function ackAlerts(ids: number[], user: string): Promise<Result> {
  const { data, error } = await db()
    .from("weather_alerts")
    .update({ acked_by: user, acked_at: new Date().toISOString() })
    .in("id", ids)
    .is("acked_by", null)
    .select("id");
  if (error) return { ok: false, msg: error.message };
  await audit("ack", user, { ids });
  return { ok: true, msg: data.length ? "확인했습니다" : "이미 다른 직원이 확인했습니다" };
}

/* ───────── 설정 · 대상 조정 · 수신거부 ───────── */
export async function saveSettingsRow(raw: unknown, user: string): Promise<Result> {
  const data = normalizeSettings(raw);
  const { error } = await db().from("weather_settings").upsert({ id: 1, data, updated_by: user, updated_at: new Date().toISOString() });
  if (error) return { ok: false, msg: error.message };
  await audit("settings", user, { rules: data.rules });
  return { ok: true, msg: "알림 설정을 저장했습니다" };
}

export async function saveFilterRow(f: { regionKey: string; kind: RecipientKind; issuedAt: string; sigunguOn: string[]; sigunguOff: string[]; unitOff: string[] }, user: string): Promise<Result> {
  const { error } = await db().from("weather_target_filters").upsert({
    region_key: f.regionKey,
    kind: f.kind,
    issued_at: f.issuedAt,
    sigungu_on: f.sigunguOn,
    sigungu_off: f.sigunguOff,
    unit_off: f.unitOff,
    updated_by: user,
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, msg: error.message };
  return { ok: true, msg: "대상 조정을 저장했습니다" };
}

export async function setOptout(id: string, optout: boolean, user: string): Promise<Result> {
  const { error } = await db()
    .from("weather_recipients")
    .update({ optout, optout_at: optout ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, msg: error.message };
  await audit("optout", user, { id, optout });
  return { ok: true, msg: optout ? `${id} 수신거부 처리했습니다` : `${id} 수신거부를 해제했습니다` };
}

/* ───────── 화면을 닫아 두었을 때의 알림 (임시: Q3 — 이번 범위에서는 구현하지 않음) ───────── */
/**
 * 내부 알림은 weather_alerts 에 모두 저장되므로, 나중에 예약 실행(weather-collect)이
 * 확인되지 않은 알림을 골라 직원 휴대폰 문자·알림톡으로 보내도록 여기를 채운다.
 */
export async function notifyOffline(): Promise<void> {
  // TODO: 서버 함수 경유 · 발신번호 사전 등록 필요
}

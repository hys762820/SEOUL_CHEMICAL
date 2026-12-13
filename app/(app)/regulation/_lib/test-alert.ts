// 시험 메일(2026-12-11): 내일 아침 규제 알림 메일과 같은 모양(buildRegulationAlert)을 지금 DB 값으로 만든다. 서버·손 명령 전용.
// DB 는 읽기만 한다(실행 기록·묶음 기록·"메일 줄" 번호를 남기지 않음 → 다음 정식 메일에서 빠지는 내용이 없다).
// 칸마다 최근 7일, 0건이면 최근 30일로 넓힌다. 제목 앞에 "[시험]". 받는 사람 표는 읽지 않고 부르는 쪽이 준 주소만 쓴다.
// 보내기는 send-test-alert.mjs 가 한다(기본 미리보기, --send 일 때만).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { EmailMessage } from "../_adapters/email";
import { alertSiteUrl, buildRegulationAlert, type AlertLawNotice, type ChangeRef } from "./alert";
import { changeAlertsOff, noticeAlertsOff } from "./alert-scope";
import { isMailableChangeRow, noticeRowToAlert } from "./check-run-record";
import { loadItemList } from "./item-list";
import { alertsOffItemNos, loadItemSettings } from "./item-settings";
import { loadLawItems } from "./law-items";
import { loadOverseasAlertDocs } from "./overseas-screen";
import type { Change } from "./regulation-check";

export type TestAlertSection = { name: string; days: number; count: number };
export type TestAlert = { message: EmailMessage | null; sections: TestAlertSection[]; siteUrl: string };

const seoulDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
const daysAgoIso = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

/** 칸 하나: 7일에 0건이면 30일 */
async function widen<T>(now: Date, load: (sinceIso: string) => Promise<T[]>): Promise<{ rows: T[]; days: number }> {
  const week = await load(daysAgoIso(now, 7));
  if (week.length) return { rows: week, days: 7 };
  return { rows: await load(daysAgoIso(now, 30)), days: 30 };
}

export async function buildTestAlert(opts: { to: string[]; now?: Date; log?: (line: string) => void }): Promise<TestAlert> {
  const now = opts.now ?? new Date();
  const log = opts.log ?? console.log;
  const db = createSupabaseAdminClient();
  const [items, settings] = await Promise.all([loadItemList(db), loadItemSettings(db)]);
  const alertsOff = alertsOffItemNos(settings);
  const offLawItems = alertsOff.size > 0 ? await loadLawItems(db).catch(() => undefined) : undefined;

  // 1) 국내 변경 내역(메일에 넣는 줄만: 과거 이력·화학 전반·관보 정정 X, 알림 꺼진 품목만 걸린 줄 X)
  const refs = new Map<Change, ChangeRef>();
  const changes = await widen(now, async (since) => {
    const { data, error } = await db
      .from("regulation_changes")
      .select("id, source, change_type, item_no, name_ko, key, field, before_value, after_value, applies, revised_on, effective_on, detected_at")
      .gte("detected_at", since)
      .order("id", { ascending: true })
      .limit(500);
    if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
    refs.clear();
    const out: Change[] = [];
    for (const r of data ?? []) {
      if (!isMailableChangeRow(r)) continue;
      const c: Change = { source: r.source, change_type: r.change_type, item_no: r.item_no == null ? null : Number(r.item_no), name_ko: r.name_ko, key: r.key, field: r.field, before_value: r.before_value, after_value: r.after_value, applies: r.applies, revised_on: r.revised_on ?? null, effective_on: r.effective_on ?? null };
      if (changeAlertsOff(c, alertsOff, offLawItems)) continue;
      out.push(c);
      refs.set(c, { id: Number(r.id), day: seoulDay(new Date(String(r.detected_at))) });
    }
    return out;
  });

  // 2) 입법·행정예고(그 기간에 처음 찾은 예고, 취소 X, 같은 예고는 한 번)
  const notices = await widen(now, async (since) => {
    const { data, error } = await db
      .from("regulation_law_notices")
      .select("id, kind, title, ends_on, url, law_name, agency, status, first_seen_at")
      .gte("first_seen_at", since)
      .order("first_seen_at", { ascending: true })
      .limit(500);
    if (error) throw new Error(`예고 읽기 실패: ${error.message}`);
    const out: AlertLawNotice[] = [];
    const seen = new Set<string>();
    for (const r of data ?? []) {
      if (r.status === "취소") continue;
      const n = noticeRowToAlert({ id: Number(r.id), kind: String(r.kind), title: String(r.title), ends_on: r.ends_on ?? null, url: String(r.url), law_name: String(r.law_name ?? ""), agency: r.agency ?? null, first_seen_at: String(r.first_seen_at) });
      const key = `${n.kind}|${n.lawName ?? ""}|${n.title.replace(/[「」｢｣\s]/g, "")}`;
      if (seen.has(key) || noticeAlertsOff(n, alertsOff, offLawItems)) continue;
      seen.add(key);
      out.push(n);
    }
    return out;
  });

  // 3) 새 해외 문서(카드·메일과 같은 규칙 isNewOverseasDoc, 알림 꺼진 품목만 걸린 문서 X)
  const overseas = await widen(now, async (since) => (await loadOverseasAlertDocs(db, since, items, 500, alertsOff)).docs);

  const lawItems = offLawItems ?? (changes.rows.some((c) => c.source === "law") || notices.rows.length ? await loadLawItems(db).catch(() => undefined) : undefined);
  const siteUrl = alertSiteUrl(log);
  const message = buildRegulationAlert({
    changes: changes.rows,
    failures: [],
    date: seoulDay(now),
    to: opts.to,
    lawItems,
    lawNotices: notices.rows,
    overseasDocs: overseas.rows,
    siteUrl,
    changeRefs: refs,
  });
  if (message) message.subject = `[시험] ${message.subject}`;
  return {
    message,
    siteUrl,
    sections: [
      { name: "국내 변경 내역", days: changes.days, count: changes.rows.length },
      { name: "입법·행정예고", days: notices.days, count: notices.rows.length },
      { name: "새 해외 문서", days: overseas.days, count: overseas.rows.length },
    ],
  };
}

// 시행·대응 일정 탭과 "다가오는 일정" 카드가 같이 쓰는 일정 읽기(2026-12-13). 읽기만 한다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { OVERSEAS_COUNTRIES, noticeHref, parseView, viewHref } from "../_components/view";
import type { AntidumpingView } from "./antidumping-screen";
import { parseLawVersionText, type LawItems } from "./change-words";
import { allAlertsOff, noticeAlertsOff } from "./alert-scope";
import { extraDates } from "./deadline-data";
import { domesticDates, schedule, type Schedule } from "./deadlines";
import type { ListItem } from "./item-list";
import { itemWordsMap } from "./list-search";
import type { NoticeView } from "./notice-view";
import { toScheduleItem, type ScheduleItem } from "./schedule-view";
import type { LawRowView } from "./screen-data";

export type ScheduleData = { items: ScheduleItem[]; missing: string[] };

const VERSION_FIELDS = ["개정", "[과거 이력] 개정"];

/** 법령 이름 + 공포번호 → 변경 내역 줄 번호. 못 읽으면 빈 표(줄을 누르면 원문이 열린다) */
async function versionRows(db: SupabaseClient, rows: Schedule[]): Promise<Map<string, number>> {
  const names = [...new Set(rows.filter((r) => r.version?.no).map((r) => r.title))];
  const out = new Map<string, number>();
  if (names.length === 0) return out;
  const { data, error } = await db
    .from("regulation_changes")
    .select("id, name_ko, after_value")
    .eq("source", "law")
    .in("field", VERSION_FIELDS)
    .in("name_ko", names)
    .order("id", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("[규제] 일정의 근거 줄 읽기 실패:", error.message);
    return out;
  }
  for (const r of data ?? []) {
    const no = parseLawVersionText(r.after_value == null ? null : String(r.after_value))?.no;
    const key = `${r.name_ko}|${no}`;
    if (no && !out.has(key)) out.set(key, Number(r.id));
  }
  return out;
}

export async function loadSchedule(
  db: SupabaseClient,
  today: string,
  src: { laws: LawRowView[]; notices: NoticeView[]; antidumping: AntidumpingView | null; lawItems: Map<string, LawItems>; items: ListItem[]; removed: Map<number, string>; alertsOff: ReadonlySet<number> },
): Promise<ScheduleData> {
  const extra = await extraDates(db, today);
  // 알림 끈 품목만 걸린 일정은 뺀다(alert-scope.ts). 예고는 본문에 나온 품목까지 본다
  const noticesOn = src.notices.filter((n) => !noticeAlertsOff(n, src.alertsOff, src.lawItems));
  const rows = schedule([...domesticDates(src.laws, noticesOn, src.lawItems, src.antidumping?.rules), ...extra.rows], today).filter(
    (r) => r.id.startsWith("notice:") || r.all || !allAlertsOff(r.items, src.alertsOff),
  );
  const changes = await versionRows(db, rows);
  const nameOf = new Map([...src.removed, ...src.items.map((i) => [i.no, i.nameKo] as const)]);
  const words = itemWordsMap(src.items);
  const noticeOf = new Map(src.notices.map((n) => [n.id, n]));
  const base = parseView({});
  const idOf = (r: Schedule) => r.id.slice(r.id.indexOf(":") + 1);
  const changeHref = (id: number | string) => viewHref(base, { tab: "changes", period: "all", from: null, to: null, sel: String(id) });
  return {
    missing: extra.missing,
    items: rows.map((row) =>
      toScheduleItem(row, {
        itemName: (no) => nameOf.get(no),
        itemWords: (no) => words.get(no) ?? [],
        country: (code) => OVERSEAS_COUNTRIES[code as keyof typeof OVERSEAS_COUNTRIES] ?? code,
        noticeSource: (r) => {
          const n = noticeOf.get(Number(idOf(r)));
          return n ? (n.agency ?? (n.fromGazette ? "관보" : "국민참여입법센터")) : null;
        },
        linkOf: (r) => {
          if (r.id.startsWith("notice:")) return noticeHref(base, Number(idOf(r)));
          if (r.id.startsWith("foreign:")) return viewHref(base, { tab: "overseas", period: "all", from: null, to: null, sel: idOf(r) });
          if (r.id.startsWith("designation:")) return changeHref(idOf(r));
          const id = changes.get(`${r.title}|${r.version?.no}`);
          return id == null ? null : changeHref(id);
        },
      }),
    ),
  };
}

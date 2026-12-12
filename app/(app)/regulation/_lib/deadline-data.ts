import type { SupabaseClient } from "@supabase/supabase-js";
import { HAZMAT_OR } from "./screen-data";
import { hazmatTitle } from "./hazmat-view";
import { OVERSEAS_TABLE } from "./overseas-check";
import { overseasDocClass } from "./overseas-new-doc";
import { loadVanbanNumbers } from "./vn-congbao";
import { loadIndiaView } from "./india-bis";
import { DRAFT_SOURCE } from "./vn-drafts";
import { addDays } from "./effective-text";
import type { Deadline } from "./deadlines";

async function designations(db: SupabaseClient, since: string) {
  const out: Deadline[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from("regulation_changes")
      .select("id,item_no,name_ko,field,before_value,after_value,effective_on,applies")
      .or(HAZMAT_OR).gte("effective_on", since).order("id").range(offset, offset + 499);
    if (error) throw error;
    for (const r of data ?? []) {
      if (r.applies === "해당 없음(다른 물질)") continue;
      const label = hazmatTitle(r.field, r.before_value, r.after_value) ?? r.field;
      out.push({ id: "designation:" + r.id, source: "국내 품목", title: [r.name_ko, label].filter(Boolean).join(" · "),
        date: r.effective_on, kind: "지정 변경", items: r.item_no ? [Number(r.item_no)] : [],
        href: "/regulation?kind=hazmat&period=all&sel=" + r.id });
    }
    if (!data || data.length < 500) return out;
  }
}

async function overseas(db: SupabaseClient, since: string, today: string) {
  const [india, vanbanNos] = await Promise.all([loadIndiaView(db), loadVanbanNumbers(db)]);
  const out: Deadline[] = [];
  // 인도는 화면에 남은 문서 대신 병합 상대에 시행일이 있을 수 있다.
  const ids = [...india.mateOf.keys()].filter((id) => (india.mateOf.get(id)?.upcoming.effectiveOn ?? "") >= since);
  const dates = ["effective_on.gte." + since, "comment_to.gte." + since];
  if (ids.length) dates.push("id.in.(" + ids.join(",") + ")");
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from(OVERSEAS_TABLE)
      .select("id,source,country,title,title_ko,doc_type,matched_terms,item_nos,effective_on,effective_on_multi,comment_to,comment_status,url")
      .eq("is_active", true).or(dates.join(",")).order("id").range(offset, offset + 499);
    if (error) throw error;
    for (const r of data ?? []) {
      const id = Number(r.id);
      if (overseasDocClass(r, { hiddenBis: india.hidden, vanbanNos }) !== "new") continue;
      if (india.withdrawnOf.get(id) || india.twinOfDcpc.get(id)?.withdrawnOn) continue;
      const draft = r.source === DRAFT_SOURCE;
      const mate = india.mateOf.get(id)?.upcoming;
      const date = draft ? r.comment_to : mate?.effectiveOn ?? r.effective_on;
      if (!date || (draft && r.comment_status === "closed" && date >= today)) continue;
      out.push({ id: "foreign:" + id, source: "해외 · " + r.country, title: r.title_ko || r.title,
        href: mate?.effectiveOn ? mate.url : r.url, items: (r.item_nos ?? []).map(Number),
        date, kind: draft ? "의견 마감" : "시행", detail: r.effective_on_multi ? "복수 시행일 · 원문 확인" : "적용 여부 확인" });
    }
    if (!data || data.length < 500) return out;
  }
}

// 한 출처의 장애가 다른 일정이나 기존 변경 내역을 막지 않게 한다.
export async function extraDates(db: SupabaseClient, today: string) {
  const since = addDays(today, -30);
  const results = await Promise.allSettled([designations(db, since), overseas(db, since, today)]);
  return {
    rows: results.flatMap((r) => r.status === "fulfilled" ? r.value : []),
    missing: results.flatMap((r, i) => r.status === "rejected" ? [i === 0 ? "국내 지정 변경" : "해외 규제"] : []),
  };
}

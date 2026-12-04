// /regulation 화면에 보여 줄 국회 법률안(regulation_law_bills)을 읽는다(2026-12-04, 30단계). 서버에서만 쓴다.
// 관련 법령 탭 법률 묶음의 "국회 법률안" 칸과 접힌 줄 "국회 계류 N건", 출처 줄의 확인 날짜.

import type { SupabaseClient } from "@supabase/supabase-js";
import { BILL_RUN_SOURCE, BILLS_TABLE } from "./law-bills";
import type { BillView } from "./bill-view";

const day = (v: unknown) => (v == null ? null : String(v).slice(0, 10));

/** 법률안 전부(390건 안팎, 칸이 짧아 한 번에). 표가 없으면 빈 목록 */
export async function loadBills(db: SupabaseClient): Promise<BillView[]> {
  const out: BillView[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(BILLS_TABLE)
      .select("id, bill_no, bill_name, law_name, match_level, proposer, proposed_on, committee, stage, stage_on, status, transferred_on, promulgated_on, link_url")
      .order("id")
      .range(from, from + 999);
    if (error) {
      if (error.code === "PGRST205" || error.code === "42P01") return [];
      throw new Error(`국회 법률안 읽기 실패: ${error.message}`);
    }
    for (const r of data ?? []) {
      out.push({
        id: Number(r.id),
        billNo: String(r.bill_no),
        billName: String(r.bill_name),
        lawName: String(r.law_name),
        level: r.match_level === "확인 필요" ? "확인 필요" : "걸림",
        proposer: String(r.proposer ?? ""),
        proposedOn: day(r.proposed_on),
        committee: String(r.committee ?? ""),
        stage: String(r.stage),
        stageOn: day(r.stage_on),
        status: String(r.status),
        transferredOn: day(r.transferred_on),
        promulgatedOn: day(r.promulgated_on),
        url: String(r.link_url ?? ""),
      });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** 출처 줄 "출처 : 열린국회정보, 법률안 심사 및 처리(의안검색), <확인 날짜>": 마지막으로 성공한 매일 확인 날짜, 없으면 표의 마지막 확인 날짜(서울). 없으면 null */
export async function loadBillCheckedOn(db: SupabaseClient): Promise<string | null> {
  const seoul = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
  const run = await db.from("collection_runs").select("finished_at").eq("source", BILL_RUN_SOURCE).eq("success", true).not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(1);
  if (run.data?.[0]?.finished_at) return seoul(String(run.data[0].finished_at));
  const t = await db.from(BILLS_TABLE).select("last_seen_at").order("last_seen_at", { ascending: false }).limit(1);
  return t.data?.[0]?.last_seen_at ? seoul(String(t.data[0].last_seen_at)) : null;
}

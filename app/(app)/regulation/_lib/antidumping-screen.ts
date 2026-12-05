// /regulation 화면에 보여 줄 덤핑방지관세 규칙(regulation_antidumping_rules)을 읽는다(2026-12-04, 28단계). 서버에서만 쓴다.
// 관련 법령 탭 "덤핑방지관세 부과 규칙" 묶음과 품목 상세 한 줄이 쓴다. 표가 아직 없으면 null(화면은 묶음 없이 그린다).

import type { SupabaseClient } from "@supabase/supabase-js";
import { lawPageUrl } from "../_adapters/law-go-kr";
import { AD_TABLE, adCountriesShort, adEnded, adPeriod, adRateText } from "./antidumping-view";
import type { AdMatch, AdRuleView } from "./antidumping-view";
import { loadGazetteAdNotices } from "./gazette";
import { gazetteShortLabel, type GazetteNoticeView } from "./gazette-view";

export type AntidumpingView = {
  /** 우리 품목에 걸린 무역위원회·덤핑 관보 공고(2026-12-05 37단계, gazette.ts), 최신 순. 묶음 "무역위원회 공고" 칸·품목 상세 한 줄 */
  gazette: GazetteNoticeView[];
  rules: AdRuleView[]; // 지금 목록에 있는 규칙 전부(부령 + 잠정 고시)
  hits: AdRuleView[]; // 우리 품목에 걸리고 끝나지 않은 것
  endedHits: number; // 우리 품목에 걸렸지만 부과 기간이 끝난 고시
  others: number; // 우리 품목 아닌 것
  latestPromulgatedOn: string | null; // 묶음 날짜 칸: 가장 최근 공포(발령)
};

const day = (v: unknown) => (v == null ? null : String(v).slice(0, 10));

export async function loadAntidumpingView(db: SupabaseClient, today: string): Promise<AntidumpingView | null> {
  const { data, error } = await db
    .from(AD_TABLE)
    .select("id, kind, name, law_type, promulgated_on, effective_on, goods, hs_codes, countries, rate_values, rate_rows, period_start, period_end, period_text, matched_items")
    .eq("is_active", true);
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return null;
    throw new Error(`덤핑방지관세 읽기 실패: ${error.message}`);
  }
  const rules: AdRuleView[] = (data ?? []).map((r) => {
    const kind = r.kind === "고시" ? "고시" : "부령";
    return {
      id: Number(r.id),
      kind,
      name: String(r.name),
      lawType: String(r.law_type ?? ""),
      promulgatedOn: day(r.promulgated_on),
      effectiveOn: day(r.effective_on),
      goods: String(r.goods ?? ""),
      hsCodes: (r.hs_codes ?? []) as string[],
      countries: String(r.countries ?? ""),
      rateValues: ((r.rate_values ?? []) as (number | string)[]).map(Number),
      rateRows: (r.rate_rows ?? []) as AdRuleView["rateRows"],
      periodStart: day(r.period_start),
      periodEnd: day(r.period_end),
      periodText: r.period_text == null ? null : String(r.period_text),
      matched: (r.matched_items ?? []) as AdMatch[],
      url: lawPageUrl(kind === "고시" ? "admrul" : "law", String(r.name)),
    };
  });
  const matched = rules.filter((r) => r.matched.length > 0);
  const hits = matched.filter((r) => !adEnded(r, today)).sort((a, b) => (b.promulgatedOn ?? "").localeCompare(a.promulgatedOn ?? ""));
  return {
    gazette: await loadGazetteAdNotices(db),
    rules,
    hits,
    endedHits: matched.length - hits.length,
    others: rules.length - matched.length,
    latestPromulgatedOn: rules.map((r) => r.promulgatedOn).filter((d): d is string => Boolean(d)).sort().at(-1) ?? null,
  };
}

/**
 * 품목 상세: 그 품목에 걸린 가장 최근 관보 무역위원회·덤핑 공고 한 줄(2026-12-05 37단계). "공청회 개최 2026-10-15" + 관보 주소. 품목 번호 → 한 줄
 */
export function adGazetteLines(ad: AntidumpingView | null): Map<number, { text: string; url: string }> {
  const out = new Map<number, { text: string; url: string }>();
  for (const g of ad?.gazette ?? []) {
    for (const no of g.itemNos) if (!out.has(no)) out.set(no, { text: `${gazetteShortLabel(g.title)} ${g.publishedOn}`, url: g.url });
  }
  return out;
}

/**
 * 품목 상세 한 줄(걸린 규칙이 있을 때만): "반덤핑 관세: 중국·대만산, 부과 기간 ~2027-03-05".
 * 끝 날짜가 원문에 없고 "N년간"이면 계산한 날 뒤에 "(계산)", 그것도 없으면 "부과 기간 원문 확인". 품목 번호 → 줄들.
 */
export function adItemLines(ad: AntidumpingView | null): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const r of ad?.hits ?? []) {
    const p = adPeriod(r);
    const period = p.kind === "dated" ? `부과 기간 ~${p.end}` : p.kind === "years" ? `부과 기간 ~${p.end}(계산)` : "부과 기간 원문 확인";
    // 관세율(2026-12-04 31단계): 읽힌 값이 있을 때만 "공급자별 3.66~38.89%"
    const rate = r.rateValues.length ? `, ${adRateText(r.rateValues)}` : "";
    const line = `반덤핑 관세: ${adCountriesShort(r.countries) || "원문 확인"}산, ${period}${rate}`;
    for (const m of r.matched) out.set(m.no, [...(out.get(m.no) ?? []), line]);
  }
  return out;
}

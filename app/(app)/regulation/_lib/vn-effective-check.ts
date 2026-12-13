import type { SupabaseClient } from "@supabase/supabase-js";
import type { OverseasDoc, PoliteClient } from "../_adapters/overseas/common";
import { createVnVanbanReal } from "../_adapters/overseas/vn-vanban/real";
import { congbaoEffectiveOf, slugInfo } from "../_adapters/overseas/vn-congbao/parse";
import { congbaoNumberOf } from "./vn-congbao";

type Row = {
  id: number;
  source: "vn-vanban" | "vn-congbao";
  doc_type: string;
  doc_key: string;
  published_on: string | null;
  effective_on: string | null;
  effective_on_multi: boolean;
  url: string;
};

function valid(day: string | null): day is string {
  return !!day && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().slice(0, 10) === day;
}

export function gazetteDate(html: string, number: string): string | null {
  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? "";
  if (!title.toUpperCase().split(/\s+/).includes(number)) return null;
  const dates = [...html.matchAll(/<span[^>]*>\s*-?\s*Hiệu lực:\s*([^<]*)<\/span>/gi)];
  if (dates.length !== 1) return null;
  return congbaoEffectiveOf(`[Hiệu lực: ${dates[0][1]}]`).date;
}

export async function verifyDate(rows: Row[], portal: PoliteClient, gazette: PoliteClient) {
  const first = rows[0];
  const number = congbaoNumberOf(first.doc_type).toUpperCase();
  const published = first.published_on;
  if (!valid(published) || !/^\d+\/\d{4}\/[A-ZĐ-]+$/.test(number) || number.includes("VBHN")
    || rows.some(r => r.published_on !== published || r.effective_on_multi || congbaoNumberOf(r.doc_type).toUpperCase() !== number)
    || new Set(rows.map(r => r.source)).size !== rows.length) return null;

  const g = rows.find(r => r.source === "vn-congbao");
  const v = rows.find(r => r.source === "vn-vanban");
  let other: string | null = null;
  if (g) {
    const slug = slugInfo(g.url);
    if (!/^https:\/\/congbao\.chinhphu\.vn\/van-ban\/[a-z0-9-]+-\d+\.htm$/.test(g.url)
      || slug?.id !== g.doc_key || slug.number.toUpperCase() !== number) return null;
    other = gazetteDate(await (await gazette.fetch(g.url)).text(), number);
    if (!other) return null;
  }
  const adapter = createVnVanbanReal(true);
  const hits = await adapter.search!(portal, { terms: [number], cas: "", hs6: "" }, published);
  if (hits.length !== 1 || hits[0].publishedOn !== published || (v && hits[0].docKey !== v.doc_key)) return null;
  const day = await adapter.fetchEffective!(portal, hits[0]);
  if (typeof day !== "string" || !valid(day)) return null;
  if ((other && other !== day) || rows.some(r => r.effective_on && r.effective_on !== day)) return "conflict";
  return day;
}

// 기존 검색에서 빠진 문서도 날짜 순환으로 재확인한다. 빈 날짜 우선, 실행당 한 번호만.
export async function checkVietnamDate(db: SupabaseClient, table: string, portal: PoliteClient, gazette: PoliteClient,
  today: string, dryRun: boolean, recent: readonly OverseasDoc[] = []): Promise<string> {
  const { data, error } = await db.from(table).select("id,source,doc_type,doc_key,published_on,effective_on,effective_on_multi,url")
    .in("source", ["vn-vanban", "vn-congbao"]).eq("is_active", true).order("id");
  if (error) throw new Error("베트남 시행일 대상 조회 실패");
  const groups = new Map<string, Row[]>();
  for (const r of (data ?? []) as Row[]) {
    const key = congbaoNumberOf(r.doc_type).toUpperCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  // 관보에서 포털과 같은 번호라 중복 저장하지 않은 문서도 대조에 쓴다.
  for (const doc of recent) {
    const group = groups.get(congbaoNumberOf(doc.docType).toUpperCase());
    if (!group || group.some(r => r.source === "vn-congbao" && r.doc_key === doc.docKey)) continue;
    group.push({ id: 0, source: "vn-congbao", doc_key: doc.docKey, doc_type: doc.docType, url: doc.url,
      published_on: doc.publishedOn, effective_on: doc.effectiveOn ?? null, effective_on_multi: !!doc.effectiveMulti });
  }
  const all = [...groups.values()].filter(group => group.length <= 2 && group.every(r =>
    valid(r.published_on) && !r.effective_on_multi && !r.doc_type.includes("VBHN")));
  const missing = all.filter(group => group.some(r => r.id > 0 && r.effective_on === null));
  const pool = missing.length ? missing : all.filter(group => group.some(r => r.source === "vn-congbao"));
  if (!pool.length) return "";
  const group = pool[Math.floor(Date.parse(today) / 86400000) % pool.length];
  const label = `베트남 시행일 문서 ID ${group[0].id}`;
  const date = await verifyDate(group, portal, gazette);
  if (!date) return label + " 확인 보류";
  if (date === "conflict") return label + " 날짜 불일치, 기존 값 유지";
  const targets = group.filter(r => r.id > 0 && r.effective_on === null);
  if (!targets.length) return label + " 교차 확인 일치";
  if (dryRun) return `${label} 보완 예정 ${date} (${targets.length}건)`;
  let count = 0;
  for (const r of targets) {
    const { data: saved, error: failed } = await db.from(table)
      .update({ effective_on: date, effective_source: group.some(x => x.source === "vn-congbao")
        ? "베트남 정부 문서 포털·전자관보" : "베트남 정부 문서 포털" })
      .eq("id", r.id).eq("source", r.source).eq("doc_key", r.doc_key).eq("doc_type", r.doc_type)
      .eq("published_on", r.published_on).eq("is_active", true).eq("effective_on_multi", false)
      .is("effective_on", null).select("id");
    if (failed) throw new Error(label + " 보완 저장 실패");
    count += saved?.length ?? 0;
  }
  return `${label} 보완 ${count}건`;
}

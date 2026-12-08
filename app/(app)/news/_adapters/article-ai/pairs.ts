// 이 파일은 AI 가 돌려준 "같은 기사" 쌍을 믿을 수 있는 것만 남기는 역할을 한다.
// AI 가 없는 번호를 쓰거나, 서로를 가리키거나(A→B, B→A), 자기 자신을 가리키면 기사가 둘 다 사라질 수 있어서다.
// 규칙: id 는 새 기사여야 하고, sameAs 는 목록에 있는 기사이면서 id 보다 먼저 저장된 기사(번호가 작은 것)여야 한다.
// 이렇게 하면 늘 먼저 저장된 기사가 대표로 남고, 고리가 생기지 않는다.

import type { RankOutput, SamePair, StoryItem } from "./types";

export function validPairs(raw: { id: number; same_as: number }[], fresh: StoryItem[], known: StoryItem[]): SamePair[] {
  const freshIds = new Set(fresh.map((f) => f.id));
  const allIds = new Set([...fresh, ...known].map((f) => f.id));
  const seen = new Set<number>();
  const out: SamePair[] = [];
  for (const p of raw) {
    if (!Number.isInteger(p.id) || !Number.isInteger(p.same_as)) continue;
    if (!freshIds.has(p.id) || !allIds.has(p.same_as)) continue;
    if (p.same_as >= p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ id: p.id, sameAs: p.same_as });
  }
  return out;
}

/**
 * AI 가 매긴 등급(1~5)으로 홈 후보를 줄 세운다 (2026-12-07).
 * 등급이 높은 기사 먼저, 같은 등급은 후보 번호(규칙 순서) 순. 없는 번호·같은 번호 두 번·범위 밖 등급은 뺀다.
 * 순서를 통째로 맡기면 같은 후보로도 매번 크게 흔들려서(301조 TF 회의 14위 → 5위) 등급만 받는다.
 */
export function rankByGrade(raw: { id: number; grade?: unknown; reason?: unknown }[], items: { id: number }[]): RankOutput[] {
  const ids = new Set(items.map((i) => i.id));
  const seen = new Set<number>();
  const graded: { id: number; grade: number; reason: string }[] = [];
  for (const r of raw) {
    const grade = typeof r.grade === "number" ? Math.round(r.grade) : NaN;
    if (!Number.isInteger(r.id) || !ids.has(r.id) || seen.has(r.id) || !(grade >= 1 && grade <= 5)) continue;
    seen.add(r.id);
    graded.push({ id: r.id, grade, reason: typeof r.reason === "string" ? r.reason.trim().slice(0, 120) : "" });
  }
  return graded.sort((a, b) => b.grade - a.grade || a.id - b.id).map(({ id, grade, reason }) => ({ id, reason: `[${grade}] ${reason}` }));
}

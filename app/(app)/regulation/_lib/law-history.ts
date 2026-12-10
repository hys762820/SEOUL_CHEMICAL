// 감시 법령의 실제 개정 이력을 국가법령정보에서 만든다(load-history.mjs --list-law/--add-law가 씀).
// - 판 목록: 법령 현행법령(시행일) 목록 nw=1,2,3, 행정규칙 연혁 nw=2 + 현행 (어댑터 searchHistory)
// - from 이후 공포(발령)된 판을 오래된 순으로 놓고, "바로 앞 판 → 그 판"을 개정 한 건으로 본다.
//   맨 앞 판의 "바로 앞 판"은 from 이전 판 중 가장 늦은 것(그 값으로만 쓴다).
// - 같은 판(일련번호)이 시행일만 다르게 여러 줄 오면 한 번만. 시행일은 오늘까지 시행된 날 중 가장 늦은 날
//   (모두 앞으로면 가장 이른 날) — 현행법령 목록(target=law)이 주는 시행일과 같다.
// regulation_law_versions(지금 판 기준)는 건드리지 않는다.

import type { LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import { LAW_WATCH } from "./law-watch";
import type { LawWatch } from "./law-watch";

export type PastRevision = { watch: LawWatch; before: LawVersion | null; after: LawVersion };

export type PastHistoryResult = {
  perWatch: { watch: LawWatch; revisions: PastRevision[]; versionsInRange: number }[];
  failures: { name: string; error: string }[];
};

/**
 * 같은 이름의 판을 일련번호로 하나씩, 공포일 오름차순.
 * 한 판이 조문별로 나눠 시행되면 시행일만 다른 줄이 여러 개 온다. 현행법령 목록(target=law)과 같게
 * "오늘까지 시행된 날 중 가장 늦은 날"을 쓰고, 모두 앞으로면 가장 이른 날을 쓴다.
 * 매일 법령 비교(law-check.ts)도 같은 함수로 묶는다.
 */
export function uniqueVersions(rows: LawVersion[], name: string, today: string): LawVersion[] {
  const groups = new Map<string, LawVersion[]>();
  for (const v of rows) {
    if (v.name !== name) continue;
    groups.set(v.versionKey, [...(groups.get(v.versionKey) ?? []), v]);
  }
  const pick = (list: LawVersion[]): LawVersion => {
    const dated = list.filter((v) => v.effectiveOn).sort((a, b) => a.effectiveOn!.localeCompare(b.effectiveOn!));
    const inForce = dated.filter((v) => v.effectiveOn! <= today);
    return inForce.at(-1) ?? dated[0] ?? list[0];
  };
  return [...groups.values()].map(pick).sort(
    (a, b) => (a.promulgatedOn ?? "").localeCompare(b.promulgatedOn ?? "") || a.versionKey.localeCompare(b.versionKey),
  );
}

export async function buildPastHistory(
  adapter: LawAdapter,
  opts: { from: string; to: string; watch?: readonly LawWatch[]; delayMs?: number; onProgress?: (t: string) => void },
): Promise<PastHistoryResult> {
  const watch = opts.watch ?? LAW_WATCH;
  const delay = () => new Promise((r) => setTimeout(r, opts.delayMs ?? 300));
  const groups = new Map<string, LawWatch[]>();
  for (const w of watch) groups.set(`${w.kind}|${w.query}`, [...(groups.get(`${w.kind}|${w.query}`) ?? []), w]);

  const perWatch: PastHistoryResult["perWatch"] = [];
  const failures: PastHistoryResult["failures"] = [];
  const dayBefore = new Date(`${opts.from}T00:00:00Z`);
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
  const beforeFrom = dayBefore.toISOString().slice(0, 10);

  for (const [, list] of groups) {
    const { kind, query } = list[0];
    let inRange: LawVersion[];
    try {
      opts.onProgress?.(`${query} 지난 판 조회`);
      inRange = await adapter.searchHistory(kind, query, { from: opts.from, to: opts.to });
    } catch (e) {
      for (const w of list) failures.push({ name: w.name, error: e instanceof Error ? e.message : String(e) });
      continue;
    }
    await delay();
    for (const w of list) {
      // 84단계: 같은 이름 다른 ID 가 있는 고시는 그 행정규칙ID 만
      const own = (rows: LawVersion[]) => (w.lawKey ? rows.filter((r) => r.lawKey === w.lawKey) : rows);
      const versions = uniqueVersions(own(inRange), w.name, opts.to);
      let base: LawVersion | null = null;
      if (versions.length > 0) {
        // from 이전 판 중 가장 늦은 것: 정확한 이름으로 따로 찾는다(검색 결과가 많은 법령도 첫 페이지에 오게).
        try {
          const older = await adapter.searchHistory(kind, w.kind === "law" ? w.name : w.query, { to: beforeFrom, maxPages: 1 });
          base = uniqueVersions(own(older), w.name, opts.to).at(-1) ?? null;
        } catch (e) {
          failures.push({ name: w.name, error: `바로 앞 판 조회 실패: ${e instanceof Error ? e.message : e}` });
          continue;
        }
        await delay();
      }
      const revisions: PastRevision[] = versions.map((after, i) => ({ watch: w, before: i === 0 ? base : versions[i - 1], after }));
      perWatch.push({ watch: w, revisions, versionsInRange: versions.length });
    }
  }
  return { perWatch, failures };
}

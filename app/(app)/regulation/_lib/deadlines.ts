import { adPeriod, type AdRuleView } from "./antidumping-view";
import { validDay } from "../_components/view";
import type { LawRowView } from "./screen-data";
import type { NoticeView } from "./notice-view";
import { parseLawVersionText, type LawItems } from "./change-words";

export const stages = ["오늘", "D-1", "D-7", "D-14", "D-30", "30일 이후", "최근 30일 경과"] as const;
export type Deadline = {
  id: string;
  title: string;
  date: string;
  kind: "시행" | "일부 조항 시행" | "의견 마감" | "적용 종료" | "지정 변경";
  source: string;
  href: string;
  items: number[];
  all?: boolean;
  detail?: string;
  /** 법령·고시 줄: 그 시행일이 나온 공포(발령) 판. 화면이 공포일과 변경 내역의 근거 줄을 찾는 데 쓴다 */
  version?: { word: "공포" | "발령"; promulgatedOn: string | null; no: string | null };
};
export type Schedule = Deadline & { days: number; stage: typeof stages[number] };

export function schedule(entries: Deadline[], today: string): Schedule[] {
  const result = new Map<string, Schedule>();
  for (const entry of entries) {
    if (!validDay(entry.date)) continue;
    const days = (Date.parse(entry.date) - Date.parse(today)) / 86400000;
    if (days < -30) continue;
    const stage = days < 0 ? stages[6] : days === 0 ? stages[0] : days === 1 ? stages[1]
      : days <= 7 ? stages[2] : days <= 14 ? stages[3] : days <= 30 ? stages[4] : stages[5];
    result.set(entry.id, { ...entry, days, stage });
  }
  return [...result.values()].sort((a, b) =>
    Number(a.days < 0) - Number(b.days < 0) || Math.abs(a.days) - Math.abs(b.days) || a.title.localeCompare(b.title, "ko"));
}

export function filterSchedule(rows: Schedule[], item: string, kind: string) {
  return rows.filter((r) => (!item || r.all || r.items.includes(Number(item))) && (!kind || r.kind === kind));
}

export function actionFor(row: Schedule) {
  if (row.kind === "의견 마감") return row.days < 0 ? "재예고·후속 공고 확인" : "의견 제출 필요 여부와 제출 방법 확인";
  if (row.kind === "적용 종료") return "연장·대체 고시 확인";
  if (row.kind === "지정 변경") return "지정·해제 범위와 해당 품목 기준 확인";
  if (row.days <= 0) return "변경 내용 반영 여부 점검";
  if (row.days === 1) return "시행 전 최종 확인";
  if (row.days <= 7) return "미완료 조치와 준비 서류 점검";
  if (row.days <= 14) return "품목별 대응 일정과 담당자 확인";
  return "적용 대상과 경과조치 확인";
}

function related(group?: LawItems | null) {
  return { all: group?.all, items: group?.items.map((i) => i.no) ?? [] };
}

export type LawVersionDate = { word: "공포" | "발령"; promulgatedOn: string | null; no: string | null; effectiveOn: string };

/**
 * 가장 최근 공포 판 말고, 저장된 개정 이력에 남은 다른 공포 판들의 시행일(2026-12-13).
 * 법령 판 표에는 최근 공포 판 하나만 있어, 먼저 공포되고 아직 시행 전인 판(예: 약사법 2026-12-23)이 일정에서 빠지던 것을 채운다.
 * 이력은 최신 줄부터라 같은 공포번호가 여럿이면 처음 것(시행일이 정정됐으면 정정된 값)을 쓴다. 최근 공포 판과 같은 번호는 뺀다.
 */
export function otherVersions(row: Pick<LawRowView, "version" | "pastHistory">): LawVersionDate[] {
  const seen = new Set([`${row.version?.promulgationNo ?? ""}`]);
  const out: LawVersionDate[] = [];
  for (const h of row.pastHistory ?? []) {
    const v = parseLawVersionText(h.text);
    const key = v?.no ?? v?.promulgatedOn;
    if (!v || !key || seen.has(key)) continue;
    seen.add(key);
    if (v.effectiveOn) out.push({ word: v.word, promulgatedOn: v.promulgatedOn, no: v.no, effectiveOn: v.effectiveOn });
  }
  return out;
}

/** 그중 아직 시행 전인 것. 홈 기한(public.ts)이 쓴다 */
export const pendingVersions = (row: Pick<LawRowView, "version" | "pastHistory">, today: string) => otherVersions(row).filter((v) => v.effectiveOn > today);

export function domesticDates(laws: LawRowView[], notices: NoticeView[], groups: Map<string, LawItems>, rules: AdRuleView[] = []) {
  const out: Deadline[] = [];
  for (const law of laws) {
    const { watch, version, url, endsOn, related: links } = law;
    if (!version || watch.applies === "해당 없음(다른 물질)") continue;
    const base = { title: watch.name, source: watch.kind === "law" ? "국내 법령" : "국내 고시",
      href: url, detail: watch.applies, ...related(links) };
    const key = watch.kind + ":" + (version.lawKey || watch.name);
    // 다른 공포 판 먼저: 시행일이 같으면 아래 최근 판 줄이 덮는다(같은 법령·같은 날은 한 줄, id 가 같음)
    for (const { effectiveOn, ...v } of otherVersions(law)) {
      if (endsOn && effectiveOn > endsOn) continue;
      out.push({ ...base, date: effectiveOn, id: key + ":" + effectiveOn, kind: "시행", version: v });
    }
    const latest = { word: watch.kind === "law" ? ("공포" as const) : ("발령" as const), promulgatedOn: version.promulgatedOn, no: version.promulgationNo || null };
    for (const date of new Set([version.effectiveOn, ...version.effectiveDates])) {
      if (!date || (endsOn && date > endsOn)) continue;
      out.push({ ...base, date, id: key + ":" + date, kind: date === version.effectiveOn ? "시행" : "일부 조항 시행", version: latest });
    }
    if (endsOn) out.push({ ...base, date: endsOn, id: key + ":end", kind: "적용 종료", version: latest });
  }
  for (const rule of rules) {
    const p = adPeriod(rule);
    const items = rule.matched.filter((m) => m.level === "걸림").map((m) => m.no);
    if (p.kind === "unknown" || !items.length) continue;
    out.push({ id: "ad:" + rule.id, title: rule.name, date: p.end, kind: "적용 종료", source: "반덤핑",
      detail: p.kind === "years" ? "부과 기간으로 계산 · 원문 확인" : "부과 종료", href: rule.url, items });
  }
  for (const n of notices) {
    if (!n.endsOn || n.status === "취소" || n.applies === "해당 없음(다른 물질)") continue;
    out.push({ id: "notice:" + n.id, date: n.endsOn, title: n.title, kind: "의견 마감", source: n.kind + "예고",
      href: n.url, detail: n.applies, ...related(groups.get(n.lawName)) });
  }
  return out;
}

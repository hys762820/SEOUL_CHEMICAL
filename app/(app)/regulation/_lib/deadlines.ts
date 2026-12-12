import { adPeriod, type AdRuleView } from "./antidumping-view";
import { validDay } from "../_components/view";
import type { LawRowView } from "./screen-data";
import type { NoticeView } from "./notice-view";
import type { LawItems } from "./change-words";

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

export function domesticDates(laws: LawRowView[], notices: NoticeView[], groups: Map<string, LawItems>, rules: AdRuleView[] = []) {
  const out: Deadline[] = [];
  for (const { watch, version, url, endsOn, related: links } of laws) {
    if (!version || watch.applies === "해당 없음(다른 물질)") continue;
    const base = { title: watch.name, source: watch.kind === "law" ? "국내 법령" : "국내 고시",
      href: url, detail: watch.applies, ...related(links) };
    const key = watch.kind + ":" + (version.lawKey || watch.name);
    for (const date of new Set([version.effectiveOn, ...version.effectiveDates])) {
      if (!date || (endsOn && date > endsOn)) continue;
      out.push({ ...base, date, id: key + ":" + date, kind: date === version.effectiveOn ? "시행" : "일부 조항 시행" });
    }
    if (endsOn) out.push({ ...base, date: endsOn, id: key + ":end", kind: "적용 종료" });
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

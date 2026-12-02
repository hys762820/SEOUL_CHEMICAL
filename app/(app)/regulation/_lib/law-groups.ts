// 관련 법령 탭의 묶음: 감시 법령 33건(law-watch.ts)을 "법률 + 시행령 + 시행규칙" 한 묶음으로(세관장확인 고시는 혼자 한 묶음) → 12줄.
// 화면만을 위한 모양 바꾸기다(자료는 screen-data.ts loadLawView 그대로). 순서는 감시 목록 순서.
// 시행 상태(묶음): 시행일이 오늘 뒤인 판이 있으면 그중 가장 이른 시행일 기준 — 30일 안이면 "곧 시행"(D-N), 그 뒤면 "시행 예정".
//   없으면 "시행 중" + 가장 늦은 시행일.

import type { Applies } from "./applicability";
import type { LawItems } from "./change-words";
import type { LawRowView } from "./screen-data";

export type LawStatus = { kind: "soon" | "upcoming" | "inForce" | "unknown"; date: string | null; dDay: number | null };

export type LawMember = {
  role: string; // 법률 / 시행령 / 시행규칙 / 고시
  name: string;
  promulgatedOn: string | null;
  promulgationNo: string;
  revisionType: string;
  effectiveOn: string | null;
  status: LawStatus;
  url: string;
};

export type LawGroup = {
  key: string;
  name: string; // 법률(또는 고시) 이름
  why: string;
  applies: Applies;
  appliesNote: string | null;
  related: LawItems | null;
  url: string; // 법률 원문
  latest: { date: string; role: string; revisionType: string } | null; // 묶음 안에서 가장 최근 공포(발령)
  status: LawStatus;
  members: LawMember[];
  history: { detectedAt: string; role: string; text: string }[]; // 묶음 전체 개정 이력, 최신 순
};

const SOON_DAYS = 30;

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 판 하나의 시행 상태 */
export function lawStatus(effectiveOn: string | null, today: string): LawStatus {
  if (!effectiveOn) return { kind: "unknown", date: null, dDay: null };
  if (effectiveOn > today) {
    const d = daysBetween(today, effectiveOn);
    return { kind: d <= SOON_DAYS ? "soon" : "upcoming", date: effectiveOn, dDay: d };
  }
  return { kind: "inForce", date: effectiveOn, dDay: null };
}

function roleOf(row: LawRowView): string {
  if (row.watch.kind !== "law") return "고시";
  if (row.watch.name.endsWith(" 시행령")) return "시행령";
  if (row.watch.name.endsWith(" 시행규칙")) return "시행규칙";
  return "법률";
}

export function groupLaws(rows: LawRowView[], today: string): LawGroup[] {
  const groups = new Map<string, LawRowView[]>();
  for (const r of rows) {
    const base = r.watch.kind === "law" ? r.watch.name.replace(/ 시행(령|규칙)$/, "") : r.watch.name;
    const key = `${r.watch.kind}|${base}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()].map(([key, list]) => {
    const head = list.find((r) => roleOf(r) === "법률" || roleOf(r) === "고시") ?? list[0];
    const members: LawMember[] = list.map((r) => ({
      role: roleOf(r),
      name: r.watch.name,
      promulgatedOn: r.version?.promulgatedOn ?? null,
      promulgationNo: r.version?.promulgationNo ?? "",
      revisionType: r.version?.revisionType ?? "",
      effectiveOn: r.version?.effectiveOn ?? null,
      status: lawStatus(r.version?.effectiveOn ?? null, today),
      url: r.url,
    }));
    const latestMember = members
      .filter((m) => m.promulgatedOn)
      .sort((a, b) => (a.promulgatedOn! < b.promulgatedOn! ? 1 : -1))[0];
    const upcoming = members.filter((m) => m.effectiveOn && m.effectiveOn > today).sort((a, b) => (a.effectiveOn! < b.effectiveOn! ? -1 : 1));
    const inForce = members.filter((m) => m.effectiveOn && m.effectiveOn <= today).sort((a, b) => (a.effectiveOn! < b.effectiveOn! ? 1 : -1));
    const status = upcoming[0]
      ? lawStatus(upcoming[0].effectiveOn, today)
      : inForce[0]
        ? lawStatus(inForce[0].effectiveOn, today)
        : lawStatus(null, today);
    const history = list
      .flatMap((r) => r.pastHistory.map((p) => ({ detectedAt: p.detectedAt, role: roleOf(r), text: p.text })))
      .sort((a, b) => (a.detectedAt < b.detectedAt ? 1 : -1));
    return {
      key,
      name: head.watch.name,
      why: head.watch.why,
      applies: head.watch.applies,
      appliesNote: head.appliesNote,
      related: head.related ?? list.find((r) => r.related)?.related ?? null,
      url: head.url,
      latest: latestMember
        ? { date: latestMember.promulgatedOn!, role: latestMember.role, revisionType: latestMember.revisionType }
        : null,
      status,
      members,
      history,
    };
  });
}

/** 곧 시행·시행 예정 묶음인지(묶음 중 시행일이 오늘 뒤인 판이 있음) */
export const hasUpcoming = (g: LawGroup) => g.status.kind === "soon" || g.status.kind === "upcoming";

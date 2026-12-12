// 관련 법령 탭의 묶음: 감시 법령 33건(law-watch.ts)을 "법률 + 시행령 + 시행규칙" 한 묶음으로(세관장확인 고시는 혼자 한 묶음) → 12줄.
// 화면만을 위한 모양 바꾸기다(자료는 screen-data.ts loadLawView 그대로). 순서는 감시 목록 순서.
// 시행 상태(묶음): 시행일이 오늘 뒤인 판이 있으면 그중 가장 이른 시행일 기준 — 30일 안이면 "곧 시행"(D-N), 그 뒤면 "시행 예정".
//   없으면 "시행 중" + 가장 늦은 시행일.

import { inForceText, inForceVersion } from "./law-in-force";
import type { Applies } from "./applicability";
import type { LawItems } from "./change-words";
import type { LawRowView } from "./screen-data";
import { compareNotices } from "./notice-view";
import type { NoticeView } from "./notice-view";
import type { BillView } from "./bill-view";

/**
 * 시행 상태. partial = 법 전체는 시행 중인데 일부 조항 시행일이 아직 오지 않음(2026-12-03, "시행 중 · 일부 조항 시행 예정").
 * startedPartly = 법 전체 시행일은 미래인데 일부 조항은 이미 시행 중(2026-12-03, 날짜 칸에 "시행 2027.04.28" 아래 "일부 시행 중", 예: 산업안전보건법).
 * date·dDay 는 soon/upcoming/startedPartly 는 법 전체 시행일, partial 은 가장 가까운 일부 조항 시행일.
 */
/** ended = 적용시한이 지난 한시 고시(84단계, 매점매석 고시). date = 적용 끝난 날 */
export type LawStatus = { kind: "soon" | "upcoming" | "partial" | "startedPartly" | "inForce" | "unknown" | "ended"; date: string | null; dDay: number | null };

export type LawMember = {
  role: string; // 법률 / 시행령 / 시행규칙 / 고시
  name: string;
  promulgatedOn: string | null;
  promulgationNo: string;
  revisionType: string;
  effectiveOn: string | null; // 법 전체 시행일
  partial: { date: string; dDay: number | null; upcoming: boolean }[]; // 일부 조항 시행일(법 전체 시행일 빼고), 오름차순
  status: LawStatus;
  url: string;
  /** 107단계: 최근 공포 판이 아직 시행 전이면 "지금 시행 중: 공포 … 제…호 / 시행 …"(개정 이력에서 시행일이 오늘 이전인 가장 늦은 판). 시행 중이거나 못 고르면 null */
  inForce: string | null;
};

export type LawGroup = {
  key: string;
  name: string; // 법률(또는 고시) 이름
  why: string;
  applies: Applies;
  appliesNote: string | null;
  related: LawItems | null;
  url: string; // 법률 원문
  latest: { date: string; role: string; revisionType: string; url: string } | null; // 묶음 안에서 가장 최근 공포(발령), url = 그 판 원문
  status: LawStatus;
  /** 날짜 칸 "시행 …": 법 전체 시행일이 미래인 판이 있으면 그 날, 없으면 가장 최근에 시행된 판의 법 전체 시행일 */
  shownEffective: string | null;
  members: LawMember[];
  history: { detectedAt: string; role: string; text: string }[]; // 묶음 전체 개정 이력, 최신 순
  /** 묶음 안 법령에 걸린 입법예고·행정예고(notice-screen.ts, 2026-12-04). 진행 중(마감 가까운 순) → 공고일 최신 순 */
  notices: NoticeView[];
  /** 묶음의 법률에 걸린 국회 법률안(bill-screen.ts, 2026-12-04 30단계). 정렬은 화면(bill-view.ts splitBills) */
  bills: BillView[];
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

/**
 * 판 하나의 시행 상태와 일부 조항 시행일(관련 법령 탭 펼친 줄·변경 내역 법령 줄이 같이 쓴다, 2026-12-03).
 * main = 법 전체 시행일, dates = 같은 판의 시행일 전부(effective_dates). 일부 조항 = dates 에서 main 을 뺀 날.
 * 법 전체는 시행 중인데 일부 조항이 아직이면 partial, 법 전체는 미래인데 일부 조항이 이미 시행 중이면 startedPartly.
 */
export function versionStatus(
  main: string | null,
  dates: string[],
  today: string,
): { status: LawStatus; partial: { date: string; dDay: number | null; upcoming: boolean }[] } {
  const partial = dates
    .filter((d) => d !== main)
    .map((d) => ({ date: d, dDay: d > today ? daysBetween(today, d) : null, upcoming: d > today }));
  const base = lawStatus(main, today);
  const nextPartial = partial.find((p) => p.upcoming);
  const startedPart = partial.some((p) => !p.upcoming);
  const status: LawStatus =
    base.kind === "inForce" && nextPartial
      ? { kind: "partial", date: nextPartial.date, dDay: nextPartial.dDay }
      : (base.kind === "soon" || base.kind === "upcoming") && startedPart
        ? { kind: "startedPartly", date: base.date, dDay: base.dDay }
        : base;
  return { status, partial };
}

function roleOf(row: LawRowView): string {
  if (row.watch.kind !== "law") return "고시";
  if (row.watch.name.endsWith(" 시행령")) return "시행령";
  if (row.watch.name.endsWith(" 시행규칙")) return "시행규칙";
  return "법률";
}

/** 107단계: 감시 법령 한 줄의 개정 이력(그 판 글자)에서 오늘 시행 중인 판 글자. 못 고르면 null */
function inForceOfRow(r: LawRowView, today: string): string | null {
  const v = inForceVersion(
    r.pastHistory.map((p) => p.text),
    today,
  );
  return v ? inForceText(v) : null;
}

export function groupLaws(rows: LawRowView[], today: string, notices: NoticeView[] = [], bills: BillView[] = []): LawGroup[] {
  const groups = new Map<string, LawRowView[]>();
  for (const r of rows) {
    const base = r.watch.kind === "law" ? r.watch.name.replace(/ 시행(령|규칙)$/, "") : r.watch.name;
    const key = `${r.watch.kind}|${base}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()].map(([key, list]) => {
    const head = list.find((r) => roleOf(r) === "법률" || roleOf(r) === "고시") ?? list[0];
    const members: LawMember[] = list.map((r) => {
      const main = r.version?.effectiveOn ?? null;
      const vs = versionStatus(main, r.version?.effectiveDates ?? [], today);
      const { partial } = vs;
      // 84단계: 적용시한이 지난 한시 고시는 시행일만 보고 "시행 중"으로 두지 않는다
      const status: LawStatus = r.endsOn && r.endsOn < today ? { kind: "ended", date: r.endsOn, dDay: null } : vs.status;
      return {
        role: roleOf(r),
        name: r.watch.name,
        promulgatedOn: r.version?.promulgatedOn ?? null,
        promulgationNo: r.version?.promulgationNo ?? "",
        revisionType: r.version?.revisionType ?? "",
        effectiveOn: main,
        partial,
        status,
        url: r.url,
        inForce: main && main > today ? inForceOfRow(r, today) : null,
      };
    });
    const latestMember = members
      .filter((m) => m.promulgatedOn)
      .sort((a, b) => (a.promulgatedOn! < b.promulgatedOn! ? 1 : -1))[0];
    const upcoming = members.filter((m) => m.effectiveOn && m.effectiveOn > today).sort((a, b) => (a.effectiveOn! < b.effectiveOn! ? -1 : 1));
    const inForce = members.filter((m) => m.effectiveOn && m.effectiveOn <= today).sort((a, b) => (a.effectiveOn! < b.effectiveOn! ? 1 : -1));
    // 묶음 상태: 법 전체 시행일이 미래인 판이 있으면 그것(곧 시행·시행 예정), 없고 일부 조항만 미래면 "시행 중 · 일부 조항 시행 예정"
    const partialNext = members
      .flatMap((m) => m.partial.filter((p) => p.upcoming))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const allEnded = members.length > 0 && members.every((m) => m.status.kind === "ended");
    const status: LawStatus = allEnded
      ? members[0].status // 84단계: 묶음이 모두 적용 끝난 한시 고시면 "적용 끝남"
      : upcoming[0]
        ? upcoming[0].status // 법 전체 시행일이 가장 가까운 판의 상태(일부 조항이 이미 시행 중이면 startedPartly)
        : partialNext
          ? { kind: "partial", date: partialNext.date, dDay: partialNext.dDay }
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
        ? { date: latestMember.promulgatedOn!, role: latestMember.role, revisionType: latestMember.revisionType, url: latestMember.url }
        : null,
      status,
      shownEffective: upcoming[0]?.effectiveOn ?? inForce[0]?.effectiveOn ?? null,
      members,
      history,
      notices: notices.filter((n) => list.some((r) => r.watch.name === n.lawName)).sort((a, b) => compareNotices(a, b, today)),
      bills: bills.filter((b) => list.some((r) => r.watch.name === b.lawName)),
    };
  });
}

/** 곧 시행·시행 예정 묶음인지(묶음 중 시행일이 오늘 뒤인 판이 있음, 일부 조항만 미래인 묶음도 넣는다 — 그 줄은 "일부 조항 시행 예정") */
export const hasUpcoming = (g: LawGroup) => ["soon", "upcoming", "partial", "startedPartly"].includes(g.status.kind);

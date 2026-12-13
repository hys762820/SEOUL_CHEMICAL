// 국내 법령 판 줄 화면 글자(2026-12-11, 107단계). DB 값은 그대로, 화면에서만 읽어 쓴다(다른 파일을 부르지 않는 순수 함수, 화면 조각도 부름).
// - 변경 내역 "개정"·"[과거 이력] 개정" 줄의 전·후 값은 "바로 앞에 공포된 판 → 이번에 공포된 판"(law-history.ts·law-check.ts)이라
//   "변경 전 / 변경 후" 대신 "바로 앞 공포 판 / 이번 공포 판"으로 보이고, 같은 날 공포된 두 판이면 "같은 날 함께 공포(시행일 다름)".
// - "지금 시행 중" 판 = 같은 법령의 판들 중 시행일(법 전체)이 오늘 이전인 판 가운데 가장 늦게 공포된 판(같은 날이면 번호가 큰 것).
//   일부 조항 시행일은 판마다 남아 있지 않아 보지 않는다.

import { parseLawVersionText, type LawVersionParts } from "./change-words";

const noNum = (v: LawVersionParts) => Number(String(v.no ?? "").replace(/\D/g, "")) || 0;

/** 판 글자들(공포 … 제…호 (구분) / 시행 …) 중 오늘 시행 중인 판. 못 고르면 null */
export function inForceVersion(texts: readonly (string | null | undefined)[], today: string): LawVersionParts | null {
  const seen = new Map<string, LawVersionParts>();
  for (const t of texts) {
    const v = parseLawVersionText(t ?? null);
    if (!v || !v.promulgatedOn || !v.effectiveOn) continue;
    seen.set(`${v.promulgatedOn}|${v.no ?? ""}`, v);
  }
  const inForce = [...seen.values()].filter((v) => v.effectiveOn! <= today);
  inForce.sort((a, b) => a.promulgatedOn!.localeCompare(b.promulgatedOn!) || noNum(a) - noNum(b));
  return inForce.at(-1) ?? null;
}

/** "지금 시행 중: 공포 2026-05-26 제21692호 / 시행 2026-11-27"(행정규칙은 "발령") */
export const inForceText = (v: LawVersionParts) => `지금 시행 중: ${v.word} ${v.promulgatedOn}${v.no ? ` 제${v.no}호` : ""} / 시행 ${v.effectiveOn}`;

/** 판 글자의 "공포 … / 시행 …"을 화면에서 두 줄로(2026-12-13). 판 글자가 아닌 "/"는 그대로 */
export const versionLines = (text: string) => text.replace(/((?:공포|발령) [^\n/]*?) \/ (?=시행 )/g, "$1\n");

/**
 * "지금 시행 중인 법 ↗"(법령 이름 주소 = 국가법령정보센터의 현행 판) 이름. 시행 중인 판이 없을 줄이면 null:
 * 아직 시행 전인 제정 판, 이미 시행된 폐지 판, 현행 목록에서 빠진 법령(ended)
 */
export function inForceLinkLabel(role: string, revisionType: string | null, effectiveOn: string | null, today: string, ended = false): string | null {
  const before = effectiveOn != null && effectiveOn > today;
  if (ended || (before && /제정$/.test(revisionType ?? "")) || (!before && /폐지$/.test(revisionType ?? ""))) return null;
  return `지금 시행 중인 ${role === "법률" ? "법" : role}`;
}

/**
 * 법령 판 줄의 두 칸 이름. after 가 판 글자가 아니면 null(다른 줄은 "변경 전 / 변경 후" 그대로).
 * sameDay: 두 판의 공포(발령)일이 같음 → note "같은 날 함께 공포(시행일 다름)"(시행일도 같으면 "같은 날 함께 공포")
 */
export function versionPairLabels(before: string | null, after: string | null): { before: string; after: string; note: string | null } | null {
  const a = parseLawVersionText(after);
  if (!a) return null;
  const b = parseLawVersionText(before);
  const w = a.word;
  const sameDay = Boolean(b && b.promulgatedOn && b.promulgatedOn === a.promulgatedOn);
  const note = sameDay ? `같은 날 함께 ${w}${b!.effectiveOn !== a.effectiveOn ? "(시행일 다름)" : ""}` : null;
  return { before: `바로 앞 ${w} 판`, after: `이번 ${w} 판`, note };
}

/** 법령 공포 판 줄의 field(매일 비교 "개정", 올해 이력 "[과거 이력] 개정") */
export const VERSION_FIELDS = ["개정", "[과거 이력] 개정"];
type VersionRow = { id: number; source: string; field: string; key: string; revisedOn: string | null; afterValue: string | null };

export const isLawVersionRow = (r: Pick<VersionRow, "source" | "field">) => r.source === "law" && VERSION_FIELDS.includes(r.field);

/** 최근 공포 판 먼저(같은 날이면 호수 큰 것 먼저) */
export function compareVersions(a: VersionRow, b: VersionRow): number {
  const no = (r: VersionRow) => Number((parseLawVersionText(r.afterValue)?.no ?? "").replace(/\D/g, "")) || 0;
  return (b.revisedOn ?? "").localeCompare(a.revisedOn ?? "") || no(b) - no(a) || b.id - a.id;
}

/** 상세 "판 비교"에 보일 판: rows 중 고른 줄(sel)과 법령 번호가 같은 판 전부, 최근 판 먼저. 판 줄이 아니면 빈 목록 */
export function versionsOfLaw<R extends VersionRow>(sel: R, rows: readonly R[]): R[] {
  if (!isLawVersionRow(sel)) return [];
  return rows.filter((r) => isLawVersionRow(r) && r.key === sel.key).sort(compareVersions);
}

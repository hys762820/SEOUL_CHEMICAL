import type { RegionAgg } from "./aggregate";
import { regionInfo } from "./engine";
import type { Rules } from "./settings";
import type { FilterRow, Recipient, RecipientKind, RecipientType } from "./types";

// 발송 묶음(수신처 유형 × 시·도)의 대상 고르기.
// 판단은 기상청 단위로 하고, 그 결과를 수신처마다 붙인 뒤 묶음으로 모은다.

export type BundleKey = string;
export const bundleKey = (kind: RecipientKind, k: string): BundleKey => `${kind}|${k}`;
export const splitBundle = (b: BundleKey) => {
  const [kind, k] = b.split("|");
  return { kind: kind as RecipientKind, k };
};

/** 처음 열 때 켜는 시·군·구: 예보(발송 준비) 또는 대설 특보에 해당하는 곳. 해당하는 곳이 없으면(정정 안내 등) 모두 */
export function defaultSigOn(region: RegionAgg, rules: Rules, win: number): Set<string> {
  const hit = region.sigs.filter((s) => regionInfo(s.cells, win, rules, s.warn).ev).map((s) => s.name);
  return new Set(hit.length ? hit : region.sigs.map((s) => s.name));
}

/** 직원이 켜고 끈 것을 반영한 포함 시·군·구 */
export function sigOn(region: RegionAgg, filter: FilterRow | undefined, rules: Rules, win: number): Set<string> {
  const on = defaultSigOn(region, rules, win);
  filter?.sigunguOn.forEach((n) => on.add(n));
  filter?.sigunguOff.forEach((n) => on.delete(n));
  return on;
}

/**
 * 수신처의 시·군·구가 켜진 시·군·구에 드는지.
 * 구가 있는 시를 '수원시'처럼 시 단위로만 정한 수신처는 그 시의 구가 하나라도 켜져 있으면 든다.
 * 지역이 정해지지 않은 수신처(빈 값)는 들지 않는다.
 */
export function sigMatch(sigungu: string, on: Set<string>): boolean {
  if (!sigungu) return false;
  if (on.has(sigungu)) return true;
  if (!sigungu.endsWith("시")) return false;
  for (const n of on) if (n.length > sigungu.length && n.startsWith(sigungu)) return true;
  return false;
}
/** 보낼 연락처가 하나라도 있는지 (팩스가 없는 가져온 수신처는 발송 대상에서 빠진다) */
export const hasContact = (r: Pick<Recipient, "fax" | "mobile" | "email">) => !!(r.fax || r.mobile || r.email);

export type Target = {
  /** 실제로 보낼 곳 */
  list: Recipient[];
  /** 포함한 시·군·구 안의 수신거부 */
  optout: number;
  /** 직원이 개별로 뺀 곳 */
  excluded: number;
  /** 연락처(팩스 등)가 없어 빠진 곳 */
  noContact: number;
  /** 유형 전체(시·군·구 필터 전) */
  all: Recipient[];
};

/**
 * 묶음에 드는 수신처 분류. 기타(회사·상점 등)는 아파트 묶음에 함께 들어 같은 승인·같은 안내문으로 받는다 (팀 결정 2026-12-01).
 * 시·군·구가 정해지지 않은 기타는 아파트와 같이 sigMatch 에서 빠진다.
 */
export const BUNDLE_TYPES: Record<RecipientKind, readonly RecipientType[]> = { apt: ["apt", "etc"], gov: ["gov"] };
export const inBundle = (r: Pick<Recipient, "kind">, kind: RecipientKind) => BUNDLE_TYPES[kind].includes(r.kind);

export function bundleTargets(recipients: Recipient[], regionKey: string, kind: RecipientKind, on: Set<string>, unitOff: Set<string>): Target {
  const all = recipients.filter((r) => r.regionKey === regionKey && inBundle(r, kind));
  const inSig = all.filter((r) => sigMatch(r.sigungu, on));
  const keep = inSig.filter((r) => !r.optout && !unitOff.has(r.id));
  return {
    list: keep.filter(hasContact),
    optout: inSig.filter((r) => r.optout).length,
    excluded: inSig.filter((r) => !r.optout && unitOff.has(r.id)).length,
    noContact: keep.filter((r) => !hasContact(r)).length,
    all,
  };
}

/**
 * 수신처 유형별 기본 채널: 아파트는 팩스(휴대폰이 있으면 문자 추가).
 * 관공서는 연락처가 있는 채널 — 가져온 관공서는 팩스만 있으므로 팩스, 휴대폰·메일이 있으면 문자·메일.
 */
export const defaultChannels = (kind: RecipientKind, list: Recipient[]): readonly ("fax" | "sms" | "mail")[] => {
  if (kind === "apt") return list.some((r) => r.mobile) ? ["fax", "sms"] : ["fax"];
  const ch: ("fax" | "sms" | "mail")[] = [];
  if (list.some((r) => r.fax)) ch.push("fax");
  if (list.some((r) => r.mobile)) ch.push("sms");
  if (list.some((r) => r.email)) ch.push("mail");
  return ch.length ? ch : ["fax"];
};

/** 채널별로 실제 연락처가 있는 곳 수 */
export const reach = (list: Recipient[]) => ({
  fax: list.filter((r) => r.fax).length,
  sms: list.filter((r) => r.mobile).length,
  talk: list.filter((r) => r.mobile).length,
  mail: list.filter((r) => r.email).length,
});

/** 수신처마다 붙는 확인 배지 (서랍 · 확인 필요 필터) */
export type Issue = "번호 확인" | "분류 확인" | "지역 확인 필요" | "지역 미정" | "팩스 없음";
export function issues(r: Recipient): Issue[] {
  const a: Issue[] = [];
  if ((r.faxCandidates.length > 1 && !r.faxSelected) || (r.officeCandidates.length > 1 && !r.officeSelected)) a.push("번호 확인");
  if (r.typeSource === "auto" && /^규칙 7/.test(r.typeReason ?? "")) a.push("분류 확인");
  if (r.regionStatus === "check" || (r.regionStatus === "ok" && r.regionKey && !r.sigungu)) a.push("지역 확인 필요");
  if (r.regionStatus === "unknown" || !r.regionKey) a.push("지역 미정");
  if (!r.fax) a.push("팩스 없음");
  return a;
}

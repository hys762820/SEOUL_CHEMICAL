import type { RegionAgg } from "./aggregate";
import { maxCells, regionInfo, strongerWarn, type Cell, type SnowWarn } from "./engine";
import type { Rules } from "./settings";
import { normPhones } from "./recipient-import";
import type { FilterRow, Recipient, RecipientKind, RecipientType } from "./types";

// 발송 묶음(수신처 유형 × 시·도)의 대상 고르기.
// 판단은 기상청 단위로 하고, 그 결과를 수신처마다 붙인 뒤 묶음으로 모은다.

export type BundleKey = string;
export const bundleKey = (kind: RecipientKind, k: string): BundleKey => `${kind}|${k}`;
export const splitBundle = (b: BundleKey) => {
  const [kind, k] = b.split("|");
  return { kind: kind as RecipientKind, k };
};

/**
 * 발송할 수 있는 시·군·구: 눈 강수확률 70% 이상(발송 준비) 또는 대설 특보인 곳만.
 * 60~69%는 내부 알림만이라 넣지 않는다. 해당하는 곳이 없으면 빈 목록(예전에는 '모두'였는데 45% 구까지 켜져 바로잡음, 2026-12-04)
 */
export function defaultSigOn(region: RegionAgg, rules: Rules, win: number, from = 0): Set<string> {
  return new Set(region.sigs.filter((s) => regionInfo(s.cells, win, rules, s.warn, from).ev).map((s) => s.name));
}

/**
 * 구가 있는 시를 '수원시'처럼 시 한 줄로 묶어 보여 주는 시·도.
 * 경기(수원·성남·안양·부천·안산·고양·용인·화성) · 충북 청주시 (2026-12-04), 충남 천안시 · 경북 포항시 · 경남 창원시 · 전북 전주시 (2026-12-05).
 * 구가 있는 시는 이 13곳이 전부라, 이제 모든 시·도에서 구가 시 한 줄로 묶인다.
 * 수신처 보기와 승인 창의 '포함한 시·군·구'가 이 규칙을 함께 쓴다.
 */
export const CITY_GROUP_REGIONS: ReadonlySet<string> = new Set(["gyeonggi", "chungbuk", "chungnam", "gyeongbuk", "gyeongnam", "jeonbuk"]);
/** 묶는 시·도의 '○○시○○구'이면 '○○시', 아니면 null */
export const cityOfSig = (regionKey: string, name: string) => (CITY_GROUP_REGIONS.has(regionKey) ? (/^(.+?시)(.+구)$/.exec(name)?.[1] ?? null) : null);

/**
 * 승인 창 '포함한 시·군·구': 수신처 보기에서 실제로 보낼 곳(발송 n/m 의 n)이 1곳 이상인 줄의 이름을, 수신처 보기와 같은 순서로.
 * - 경기·충북은 구를 시 한 줄로 묶는다 · 시 단위로만 정한 수신처는 묶는 시·도면 그 시 줄, 아니면 '○○시 (구 미정)' 줄
 * - 순서: 대설 특보 → 기간 중 눈 강수확률 높은 순(같으면 원래 순서), '(구 미정)' 줄은 뒤
 */
export function includedRowNames(region: RegionAgg, list: Pick<Recipient, "sigungu">[], rules: Rules, win: number, from = 0): string[] {
  const k = region.key;
  const rankOf = (s: RegionAgg["sigs"][number]) => (s.warn?.status === "on" ? 1000 : 0) + regionInfo(s.cells, win, rules, s.warn, from).maxP;
  const rowKey = new Map<string, { v: number; i: number }>();
  region.sigs.forEach((s, i) => {
    const name = cityOfSig(k, s.name) ?? s.name;
    const v = rankOf(s);
    const cur = rowKey.get(name);
    if (!cur || v > cur.v || (v === cur.v && i < cur.i)) rowKey.set(name, { v, i });
  });
  const names = new Set<string>();
  for (const u of list) {
    if (!u.sigungu) continue;
    const c = cityOfSig(k, u.sigungu);
    names.add(c ?? (rowKey.has(u.sigungu) || CITY_GROUP_REGIONS.has(k) ? u.sigungu : `${u.sigungu} (구 미정)`));
  }
  const at = (n: string) => rowKey.get(n) ?? { v: -1, i: 1e9 };
  return [...names].sort((a, b) => at(b).v - at(a).v || at(a).i - at(b).i || a.localeCompare(b, "ko"));
}

/**
 * 고객 안내문 단위 (2026-12-07): 승인 창 '포함한 시·군·구' 한 줄 = 안내문 한 장.
 * 고객에게 나가는 강수확률·예보 기간·신적설·대설 특보 문장은 시·도 최고값이 아니라 그 고객이 있는 줄의 값이다.
 * 구가 있는 시를 묶는 시·도(CITY_GROUP_REGIONS)는 시 한 줄(켜진 구 중 칸마다 가장 높은 값), 나머지는 시·군·구 그대로.
 */
export type SigUnit = { name: string; cells: Cell[]; warn: SnowWarn | null };
export function sigUnits(region: RegionAgg, on: Set<string>): Map<string, SigUnit> {
  const groups = new Map<string, RegionAgg["sigs"]>();
  for (const s of region.sigs) {
    if (!on.has(s.name)) continue;
    const n = cityOfSig(region.key, s.name) ?? s.name;
    groups.set(n, [...(groups.get(n) ?? []), s]);
  }
  const out = new Map<string, SigUnit>();
  for (const [name, list] of groups)
    out.set(name, { name, cells: maxCells(list.map((s) => s.cells)), warn: list.reduce<SnowWarn | null>((w, s) => strongerWarn(w, s.warn), null) });
  return out;
}
/** 수신처가 받을 안내문 줄 이름. 맞는 줄이 없으면(시·군·구 미정 등) null → 시·도 안내문 (서버 발송도 같은 함수를 쓴다) */
export const unitNameOf = (regionKey: string, sigungu: string | null | undefined) => (sigungu ? (cityOfSig(regionKey, sigungu) ?? sigungu) : null);

/** 직원이 끈 것을 뺀 포함 시·군·구. 켜기는 발송할 수 있는 시·군·구 안에서만(60~69%·그 아래는 켤 수 없음) */
export function sigOn(region: RegionAgg, filter: FilterRow | undefined, rules: Rules, win: number, from = 0): Set<string> {
  const ok = defaultSigOn(region, rules, win, from);
  const on = new Set(ok);
  filter?.sigunguOff.forEach((n) => on.delete(n));
  filter?.sigunguOn.forEach((n) => ok.has(n) && on.add(n));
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
/** 휴대폰번호(010·011·016·017·018·019)인지. 사무실번호 칸에 적힌 휴대폰번호는 문자·알림톡 번호로 쓴다 */
export const isMobileNo = (v: string | null | undefined) => !!v && /^01[016789]-?\d{3,4}-?\d{4}$/.test(v.trim());

/** 번호 하나 정리 (가져오기·서버 저장과 같은 함수). 숫자가 없으면 null */
const oneNumber = (v: string) => normPhones(v).nums[0] ?? null;
/** 사무실번호 칸에 적힌 휴대폰번호 (서버 toRecipient 와 같은 규칙) */
const officeMobileOf = (r: Pick<Recipient, "officeSelected" | "officeCandidates">) => [r.officeSelected, ...r.officeCandidates].find(isMobileNo) ?? null;

/**
 * 거래처 목록 '수정'을 저장한 직후, 서버에서 다시 받기 전에 화면의 수신처에 바로 반영한다.
 * 수신처 보기·묶음 발송·지도·승인 창이 모두 같은 수신처 목록을 쓰므로 한 번에 바뀐다. (지역은 좌표가 필요해 서버에서 다시 받을 때 바뀐다)
 */
export function applyRecipientPatch(
  r: Recipient,
  p: { name?: string; kind?: RecipientType; fax?: string; office?: string; mobile?: string; detailAddress?: string; email?: string },
): Recipient {
  const x = { ...r };
  // 화면의 휴대폰번호 = DB 휴대폰번호, 없으면 사무실번호 칸의 휴대폰번호. 먼저 DB 값을 되찾는다
  let dbMobile = r.mobile && r.mobile === officeMobileOf(r) ? null : r.mobile;
  if (p.name !== undefined && p.name.trim()) x.name = p.name.replace(/\s+/g, " ").trim();
  if (p.kind) x.kind = p.kind;
  if (p.fax !== undefined) {
    const n = oneNumber(p.fax);
    x.fax = n;
    x.faxSelected = n;
    x.faxCandidates = n ? [n, ...r.faxCandidates.filter((c) => c !== n)] : [];
  }
  if (p.office !== undefined) {
    const n = oneNumber(p.office);
    x.office = n;
    x.officeSelected = n;
    x.officeCandidates = n ? [n, ...r.officeCandidates.filter((c) => c !== n)] : [];
  }
  if (p.mobile !== undefined) dbMobile = oneNumber(p.mobile);
  x.mobile = dbMobile ?? officeMobileOf(x);
  if (p.detailAddress !== undefined) x.detailAddress = p.detailAddress.trim() || null;
  if (p.email !== undefined) x.email = p.email.trim() || null;
  return x;
}

/**
 * 실제로 보낼 수 있는 연락처가 하나라도 있는지 (팩스=팩스번호, 문자·알림톡=휴대폰번호, 메일=메일 주소).
 * 사무실번호로 보내는 채널은 없으므로 사무실번호만 있는 곳은 '연락처 없음'이다.
 * 연락처가 없으면 눈 강수확률이 70% 이상이어도 발송 목록·묶음 발송에서 뺀다 (팀 요청 2026-12-04, 모든 지역 같음)
 */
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
 * 묶음에 드는 수신처 분류. 아파트·관공서·기타가 각자 묶음이다 (팀 결정 2026-12-04: 기타를 아파트 묶음에서 떼어 따로 승인·발송).
 * 시·군·구가 정해지지 않은 수신처는 sigMatch 에서 빠진다.
 */
export const BUNDLE_TYPES: Record<RecipientKind, readonly RecipientType[]> = { apt: ["apt"], gov: ["gov"], etc: ["etc"] };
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

import { SUMMARY_FIELDS, SUMMARY_GROUPS, type SummaryField, type SummaryFieldKey, type SummaryGroupKey } from "../_adapters/claude";
import { formatNumber } from "./format";
import { matchDeadline, matchFloorRate, matchJoint, matchQuantity, matchRegion, type Verdict } from "./match";
import type { NoticeRow } from "./queries";

/**
 * 조건 표. 조달청이 정해진 값으로 주는 칸은 그 값을 쓰고, 나머지는 AI가 공고서에서 읽은 값을 쓴다.
 * DB를 부르지 않는 함수만 둔다. 공고 상세와 알림이 함께 쓴다.
 */

export type ConditionNotice = Pick<
  NoticeRow,
  "contract_method" | "award_method" | "award_floor_rate" | "delivery_days" | "delivery_condition" | "joint_method" | "regions" | "licenses" | "limits_checked_at" | "item_count" | "quantity" | "unit"
>;

export type ConditionCell = {
  key: SummaryFieldKey;
  label: string;
  /** 조달청이 준 값. 없으면 null */
  official: string | null;
  /**
   * 조달청에 물어봤지만 등록된 제한이 없는 칸(지역 제한, 인허가).
   * '제한 없음'으로 단정하지 않는다. 조달청에는 비어 있는데 공고서에는 제한이 적힌 공고가 있다.
   */
  officialEmpty: boolean;
  /** AI가 공고서에서 읽은 값. 없으면 null */
  read: string | null;
  quote: string | null;
  /**
   * 조달청 값과 AI 값이 같은지. 둘 다 있을 때만 판정하고, 판정하지 않는 조건과 애매한 경우는 unknown 이다.
   * 규칙은 match.ts 에 있다.
   */
  verdict: Verdict;
};

export type ConditionGroup = { key: SummaryGroupKey; label: string; note: string; cells: ConditionCell[] };

/** 지역이 많으면 앞의 몇 곳만 보여 준다 */
const MAX_REGIONS_SHOWN = 4;

function regionText(regions: string[]): string {
  // "전북특별자치도 완주군"과 "전북특별자치도 군산시"처럼 앞부분이 같으면 한 번만 적는다.
  const parts = regions.map((region) => region.split(" "));
  const head = parts[0][0];
  const sameHead = parts.length > 1 && parts.every((part) => part.length > 1 && part[0] === head);
  const names = sameHead ? parts.map((part) => part.slice(1).join(" ")) : regions;
  const shown = names.slice(0, MAX_REGIONS_SHOWN).join(", ");
  const rest = names.length > MAX_REGIONS_SHOWN ? ` 외 ${names.length - MAX_REGIONS_SHOWN}곳` : "";
  return sameHead ? `${head} ${shown}${rest}` : `${shown}${rest}`;
}

/** 같은 묶음의 면허는 모두, 다른 묶음은 그중 하나만 갖추면 된다. */
function licenseText(licenses: NonNullable<NoticeRow["licenses"]>): string {
  const groups = new Map<string, string[]>();
  for (const license of licenses) groups.set(license.group, [...(groups.get(license.group) ?? []), license.name]);
  return [...groups.values()].map((names) => names.join(" + ")).join(" 또는 ");
}

/** 조달청 값. 그 칸을 조달청이 주지 않거나 비어 있으면 null */
function officialValue(key: SummaryFieldKey, notice: ConditionNotice): string | null {
  switch (key) {
    case "region":
      return notice.regions?.length ? regionText(notice.regions) : null;
    case "license":
      return notice.licenses?.length ? licenseText(notice.licenses) : null;
    case "quantity":
      // 품목이 여럿이거나 '1식'이면 수량이 뜻이 없어 AI가 읽은 값을 쓴다.
      if (notice.item_count > 1 || !notice.quantity || !notice.unit || /식|건|회|lot/i.test(notice.unit)) return null;
      return `${formatNumber(notice.quantity, 3)}${notice.unit}`;
    case "delivery_terms":
      return notice.delivery_condition;
    case "delivery_deadline":
      return notice.delivery_days ? `납품 일수 ${notice.delivery_days}일` : null;
    case "contract_type":
      return notice.contract_method;
    case "award_method":
      // "소액수의견적-소액수의견적(2인 이상 견적 제출)" 처럼 온다. 앞부분만 쓴다.
      return notice.award_method && notice.award_method !== "공고서참조" ? notice.award_method.split("-")[0] : null;
    case "floor_rate":
      return notice.award_floor_rate ? `${notice.award_floor_rate}%` : null;
    case "joint":
      return notice.joint_method;
    default:
      return null;
  }
}

/** 조달청에 물어봤는데 등록된 제한이 없는 칸인지 */
function officialEmpty(key: SummaryFieldKey, notice: ConditionNotice): boolean {
  if (notice.limits_checked_at === null) return false;
  if (key === "region") return !notice.regions?.length;
  if (key === "license") return !notice.licenses?.length;
  return false;
}

/** 조달청 값과 AI 값이 같은지. 화면에 보이는 조달청 값(officialValue)이 있을 때만 부른다. */
function verdictOf(key: SummaryFieldKey, notice: ConditionNotice, read: string): Verdict {
  switch (key) {
    case "region":
      return matchRegion(notice.regions ?? [], read);
    case "quantity":
      return matchQuantity(notice.quantity!, notice.unit!, read);
    case "floor_rate":
      return matchFloorRate(Number(notice.award_floor_rate), read);
    case "joint":
      return matchJoint(notice.joint_method!, read);
    case "delivery_deadline":
      return matchDeadline(Number(notice.delivery_days), read);
    default:
      return "unknown";
  }
}

export function buildConditions(notice: ConditionNotice, fields: SummaryField[] | null): ConditionGroup[] {
  const byKey = new Map((fields ?? []).map((field) => [field.key, field]));
  return SUMMARY_GROUPS.map((group) => ({
    ...group,
    cells: SUMMARY_FIELDS.filter((field) => field.group === group.key).map((field) => {
      const read = byKey.get(field.key);
      const official = officialValue(field.key, notice);
      const readValue = read?.value || null;
      return {
        key: field.key,
        label: field.label,
        official,
        officialEmpty: officialEmpty(field.key, notice),
        read: readValue,
        quote: read?.quote || null,
        verdict: official && readValue ? verdictOf(field.key, notice, readValue) : "unknown",
      };
    }),
  }));
}

/** 알림에 싣는 줄. 참가 조건과 하한율·수량·납품 기한 가운데 값이 있는 것만 짧게 */
const ALERT_KEYS: SummaryFieldKey[] = ["region", "size_cert", "license", "supply_docs", "quantity", "floor_rate", "delivery_deadline"];

export function alertConditions(notice: ConditionNotice, fields: SummaryField[] | null): Array<{ label: string; value: string }> {
  const cells = buildConditions(notice, fields).flatMap((group) => group.cells);
  return ALERT_KEYS.flatMap((key) => {
    const cell = cells.find((row) => row.key === key);
    const value = cell?.official ?? cell?.read;
    // 제한이 없다는 것은 알림에서 굳이 알리지 않는다. 조달청에 제한이 없으면 공고서에서 읽은 값을 쓴다.
    return cell && value && value !== "없음" ? [{ label: cell.label, value }] : [];
  });
}

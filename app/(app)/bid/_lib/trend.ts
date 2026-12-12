import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { bidPriceInput, NOTICE_ITEM_COLUMNS, type NoticeItemRow } from "./notice-items";
import { bundleReason, checkReason } from "./bundle";
import { gradeOf, isGradedItem, type GradeValue } from "./grade";
import { getBidTonPrice, getNoticeTonPrice, toTons, type PriceInput } from "./price";
import { currentSource } from "./queries";

/**
 * 낙찰 단가 화면. 한 점은 개찰된 공고 하나의 '낙찰 단가'다.
 * - 낙찰 단가: 최종 낙찰자의 낙찰 금액을 톤으로 나눈 값(부가세 제외). 계약 금액은 쓰지 않는다.
 *   다음 입찰에 얼마를 쓸지 판단하는 데 쓰므로, 개찰에서 정해진 값 하나로 맞춘다(2026-12-10 결정).
 * - 가성소다는 농도에 따라 값이 크게 달라 점마다 농도 구간(grade)을 적는다(grade.ts).
 * - 톤수를 알 수 없는 공고(묶음 입찰한 여러 품목, '1식', 수량 1)는 뺀다.
 * - 품목을 나눠 입찰한 공고는 입찰 분류마다 한 점으로 센다.
 * - 묶음 공고(여러 물건을 한 금액으로 산 공고)와 값을 믿기 어려운 점은 setAside 로 따로 뺀다(bundle.ts).
 */

type Db = ReturnType<typeof createSupabaseAdminClient>;

export type TrendPoint = {
  noticeId: number;
  resultId: number;
  noticeNo: string;
  noticeName: string;
  instName: string | null;
  /** 공고의 계약방법(수의계약, 제한경쟁, 일반경쟁 등) */
  contractMethod: string | null;
  /** 공고의 낙찰방법(적격심사, 희망수량경쟁 등) */
  awardMethod: string | null;
  /** 공고의 낙찰하한율(%). 없으면 null */
  floorRate: number | null;
  /** 낙찰하한율로 낙찰이 정해지는 공고인지. 희망수량경쟁처럼 하한율이 없는 공고는 false */
  hasFloor: boolean;
  /** 이 공고(분류)의 추정 톤당 단가(부가세 제외). 모르면 null */
  noticeTonPrice: number | null;
  itemId: number | null;
  /** 개찰 일시(ISO) */
  openedAt: string;
  /** 톤당 단가(부가세 제외) */
  tonPrice: number;
  tons: number | null;
  /** 최종 낙찰자 */
  winner: string | null;
  /** 가성소다의 농도 구간. 농도로 나누지 않는 품목은 null */
  grade: GradeValue | null;
};

/** 낙찰 단가 화면에서 뺀 점과 그 이유 */
export type SetAsidePoint = TrendPoint & { kind: "bundle" | "check"; reason: string };

/**
 * 낙찰됐지만 톤당 단가를 계산하지 못해 점을 찍지 못한 공고(톤수를 모름: 품목 여러 개, '1식' 등).
 * 낙찰 단가 화면 화면이 '낙찰 공고 N건 중 그래프에 찍은 M건'을 셀 때, 점과 같은 조건(품목, 기간, 계약방법, 하한율, 농도)으로 거르려고 남긴다.
 */
export type UnpricedPoint = Pick<TrendPoint, "resultId" | "itemId" | "openedAt" | "contractMethod" | "hasFloor" | "grade">;

export type TrendData = { points: TrendPoint[]; excluded: number; total: number; setAside: SetAsidePoint[]; unpriced: UnpricedPoint[] };

/** 낙찰하한율로 낙찰이 정해지는 공고인지. 하한율이 0이거나 없거나, 희망수량경쟁이면 아니다. */
export function hasAwardFloor(floorRate: number | null, awardMethod: string | null): boolean {
  return !!floorRate && floorRate > 0 && !(awardMethod ?? "").includes("희망수량");
}

/** 1,000줄씩 끊어 끝까지 읽는다. */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(`${what} 조회 실패: ${error.message}`);
    all.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return all;
}

type NoticeLite = {
  id: number;
  notice_no: string;
  notice_ord: string;
  is_latest: boolean;
  notice_name: string;
  demand_inst_name: string | null;
  contract_method: string | null;
  award_method: string | null;
  award_floor_rate: number | null;
  budget_amount: number | null;
  estimated_price: number | null;
  vat_amount: number | null;
  item_count: number;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  matched_item_id: number | null;
};
type ResultLite = { id: number; notice_no: string; notice_ord: string; bid_class_no: string; winner_name: string | null; winner_amount: number | null; opened_at: string | null };
type ContractLite = { contract_no: string; unty_contract_no: string | null; notice_no: string | null; amount: number | null; suppliers: Array<{ name: string; share: number | null }> };

/** 계약번호에서 변경 차수(끝 두 자리)를 뗀 번호. 같은 계약의 변경 계약끼리 같다. */
export function contractBase(contractNo: string): string {
  return /^.{6,}\d{2}$/.test(contractNo) ? contractNo.slice(0, -2) : contractNo;
}

/**
 * 계약 한 공고의 금액 합계와 업체.
 * 변경 계약은 같은 계약의 처음 것(차수가 가장 낮은 것)만 센다. 변경 계약은 물량을 늘리거나 줄인 것이라 공고 수량과 맞지 않는다.
 * 업체 이름은 차수와 상관없이 모은다.
 */
export function summarizeContracts(contracts: ContractLite[]): { amount: number | null; suppliers: string[]; count: number } {
  const first = new Map<string, ContractLite>();
  const suppliers = new Set<string>();
  for (const contract of contracts) {
    const key = contractBase(contract.contract_no);
    const current = first.get(key);
    if (!current || contract.contract_no < current.contract_no) first.set(key, contract);
    for (const supplier of contract.suppliers ?? []) if (supplier.name) suppliers.add(supplier.name);
  }
  let amount = 0;
  for (const contract of first.values()) amount += contract.amount ?? 0;
  return { amount: amount > 0 ? amount : null, suppliers: [...suppliers], count: first.size };
}

export async function loadTrend(db: Db = createSupabaseAdminClient()): Promise<TrendData> {
  const source = currentSource();
  const [results, notices, summaries, noticeItems, items] = await Promise.all([
    fetchAll<ResultLite>(
      (from, to) => db.from("bid_results").select("id, notice_no, notice_ord, bid_class_no, winner_name, winner_amount, opened_at").eq("source", source).not("winner_amount", "is", null).order("id").range(from, to),
      "개찰 결과",
    ),
    fetchAll<NoticeLite>(
      (from, to) =>
        db
          .from("bid_notices")
          .select("id, notice_no, notice_ord, is_latest, notice_name, demand_inst_name, contract_method, award_method, award_floor_rate, budget_amount, estimated_price, vat_amount, item_count, quantity, unit, unit_price, matched_item_id")
          .eq("source", source)
          .order("id")
          .range(from, to),
      "공고",
    ),
    fetchAll<{ notice_id: number; tons: number | null }>(
      (from, to) => db.from("bid_notice_summaries").select("notice_id, tons").not("tons_confirmed_at", "is", null).order("id").range(from, to),
      "요약",
    ),
    fetchAll<NoticeItemRow>((from, to) => db.from("bid_notice_items").select(NOTICE_ITEM_COLUMNS).eq("source", source).order("id").range(from, to), "품목별 수량"),
    fetchAll<{ id: number; name: string }>((from, to) => db.from("bid_items").select("id, name").order("id").range(from, to), "품목"),
  ]);
  const itemNames = new Map(items.map((item) => [item.id, item.name]));

  const noticeByKey = new Map<string, NoticeLite>();
  const latestByNo = new Map<string, NoticeLite>();
  for (const notice of notices) {
    noticeByKey.set(`${notice.notice_no}|${notice.notice_ord}`, notice);
    if (notice.is_latest) latestByNo.set(notice.notice_no, notice);
  }
  const tonsByNotice = new Map(summaries.map((row) => [row.notice_id, row.tons]));
  const itemsByKey = new Map<string, NoticeItemRow[]>();
  for (const item of noticeItems) {
    const key = `${item.notice_no}|${item.notice_ord}`;
    itemsByKey.set(key, [...(itemsByKey.get(key) ?? []), item]);
  }

  // 한 입찰 분류에 개찰 결과가 여러 줄(재입찰 등)이면 마지막 것만 쓴다.
  const resultByNo = new Map<string, ResultLite>();
  for (const result of results) {
    const key = `${result.notice_no}|${result.bid_class_no}`;
    const current = resultByNo.get(key);
    if (!current || (result.opened_at ?? "") >= (current.opened_at ?? "")) resultByNo.set(key, result);
  }

  const candidates: Array<{ point: TrendPoint; bundle: string | null }> = [];
  const unpriced: UnpricedPoint[] = [];
  for (const result of resultByNo.values()) {
    const notice = noticeByKey.get(`${result.notice_no}|${result.notice_ord}`) ?? latestByNo.get(result.notice_no);
    if (!notice || !result.opened_at) continue; // 공고를 아직 받지 않은 낙찰은 세지 않는다.
    const base: PriceInput = {
      budgetAmount: notice.budget_amount,
      estimatedPrice: notice.estimated_price,
      vatAmount: notice.vat_amount,
      quantity: notice.quantity,
      unit: notice.unit,
      unitPrice: notice.unit_price,
      itemCount: notice.item_count,
      confirmedTons: tonsByNotice.get(notice.id) ?? null,
    };
    // 나눠 입찰한 공고는 그 분류의 품목 하나로 계산한다. 등록된 품목이 아니면 세지 않는다.
    const { input, lot } = bidPriceInput(base, itemsByKey.get(`${notice.notice_no}|${notice.notice_ord}`) ?? [], result.bid_class_no);
    if (lot && !lot.matched_item_id) continue;
    const itemId = lot ? lot.matched_item_id : notice.matched_item_id;
    const itemName = itemId ? itemNames.get(itemId) : undefined;
    const noticeItemRows = itemsByKey.get(`${notice.notice_no}|${notice.notice_ord}`) ?? [];
    const specs = (lot ? [lot] : noticeItemRows.filter((row) => !itemId || row.matched_item_id === itemId)).map((row) => row.spec);
    const floorRate = notice.award_floor_rate === null ? null : Number(notice.award_floor_rate);
    const grade = isGradedItem(itemName) ? gradeOf([notice.notice_name, ...specs]) : null;
    const price = getBidTonPrice(result.winner_amount, input);
    if (!price.withoutVat) {
      unpriced.push({ resultId: result.id, itemId, openedAt: result.opened_at, contractMethod: notice.contract_method, hasFloor: hasAwardFloor(floorRate, notice.award_method), grade });
      continue;
    }
    const noticeTon = getNoticeTonPrice(input).withoutVat;
    const point: TrendPoint = {
      noticeId: notice.id,
      resultId: result.id,
      noticeNo: result.notice_no,
      noticeName: notice.notice_name,
      instName: notice.demand_inst_name,
      contractMethod: notice.contract_method,
      awardMethod: notice.award_method,
      floorRate,
      hasFloor: hasAwardFloor(floorRate, notice.award_method),
      noticeTonPrice: noticeTon ? Math.round(noticeTon) : null,
      itemId,
      openedAt: result.opened_at,
      tonPrice: Math.round(price.withoutVat),
      tons: input.confirmedTons ?? toTons(input.quantity, input.unit),
      winner: result.winner_name,
      grade,
    };
    // 나눠 입찰한 분류는 품목 하나씩 따로 낙찰되므로 공고명에 여러 물건이 있어도 묶음이 아니다.
    candidates.push({ point, bundle: !lot && itemName ? bundleReason(notice.notice_name, itemName) : null });
  }

  // 묶음 공고를 뺀 뒤의 품목 중앙값으로, 값이 지나치게 큰 점을 가린다.
  const itemMedians = new Map<number, number | null>();
  for (const { point, bundle } of candidates) {
    if (bundle || point.itemId === null || itemMedians.has(point.itemId)) continue;
    itemMedians.set(point.itemId, median(candidates.filter((one) => !one.bundle && one.point.itemId === point.itemId).map((one) => one.point.tonPrice)));
  }
  const points: TrendPoint[] = [];
  const setAside: SetAsidePoint[] = [];
  for (const { point, bundle } of candidates) {
    const check = bundle ? null : checkReason(point.tons, point.tonPrice, point.itemId === null ? null : (itemMedians.get(point.itemId) ?? null));
    if (bundle) setAside.push({ ...point, kind: "bundle", reason: bundle });
    else if (check) setAside.push({ ...point, kind: "check", reason: check });
    else points.push(point);
  }
  points.sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1));
  setAside.sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1));
  return { points, excluded: unpriced.length, total: points.length + unpriced.length + setAside.length, setAside, unpriced };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

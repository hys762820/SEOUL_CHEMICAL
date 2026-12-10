import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { G2bClient, G2bContract } from "../_adapters/g2b";
import { saveContracts } from "./backfill";
import { contractBase } from "./trend";

type Db = ReturnType<typeof createSupabaseAdminClient>;

/** 업체 이름을 받으러 계약 목록을 부르는 횟수의 상한(공고 하나에) */
export const MAX_SUPPLIER_LOOKUPS = 3;

/**
 * 공고번호로 찾은 계약에는 업체 이름이 없다. 계약마다 계약일 하루를 계약명으로 다시 찾아 업체 이름을 받는다(계약마다 1회, 최대 3회).
 * 다시 찾은 줄은 계약번호로 맞춘다. 2024년 이전 계약은 그 응답의 공고번호가 형식이 달라(13자리) 공고번호로는 맞지 않는다.
 * 업체 이름을 받은 계약 수를 돌려준다.
 */
export async function fetchContractSuppliers(client: G2bClient, db: Db, noticeNo: string, contracts: G2bContract[], itemId: number | null): Promise<number> {
  // 같은 계약의 변경 계약은 업체가 같으므로 계약마다 처음 것 하나만 찾는다.
  const firstOfEach = new Map<string, G2bContract>();
  for (const contract of contracts) {
    const key = contractBase(contract.contractNo);
    const current = firstOfEach.get(key);
    if (!current || contract.contractNo < current.contractNo) firstOfEach.set(key, contract);
  }
  let named = 0;
  for (const contract of [...firstOfEach.values()].slice(0, MAX_SUPPLIER_LOOKUPS)) {
    if (!contract.contractDate) continue;
    const from = new Date(`${contract.contractDate}T00:00:00+09:00`);
    const to = new Date(from.getTime() + 24 * 60 * 60 * 1000 - 60 * 1000);
    const base = contractBase(contract.contractNo);
    const detailed = (await client.listContracts({ from, to, keyword: contract.name }))
      .filter((row) => contractBase(row.contractNo) === base)
      // 공고와 이어지게 우리 공고번호로 적는다.
      .map((row) => ({ ...row, noticeNo }));
    await saveContracts(db, "g2b", detailed, itemId);
    named += detailed.filter((row) => row.suppliers.length > 0).length;
  }
  return named;
}

/** 예약 실행이 업체 이름을 채우는 계약의 범위(계약일 기준). 오래된 계약은 다시 찾아도 이름이 오지 않는 경우가 많다. */
const SUPPLIER_WINDOW_DAYS = 60;

/**
 * 계약일이 최근 60일 안이고 업체 이름이 빈 계약의 업체 이름을 채운다. 예약 실행용. 권한 확인은 부르는 쪽에서 한다.
 * 이름을 못 받은 계약은 기록해 두지 않아 다음 실행에서 다시 찾는다. 그래서 한 번에 부르는 횟수를 maxCalls 로 묶는다.
 */
export async function fillMissingSuppliers(client: G2bClient, db: Db, now: Date, maxCalls: number): Promise<{ checked: number; named: number }> {
  const since = new Date(now.getTime() - SUPPLIER_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await db
    .from("bid_contracts")
    .select("contract_no, unty_contract_no, notice_no, contract_name, contract_date, amount, contract_method, inst_name, detail_url, matched_item_id")
    .eq("source", "g2b")
    .not("notice_no", "is", null)
    .gte("contract_date", since)
    .eq("suppliers", "[]")
    .order("contract_date", { ascending: false })
    .limit(200);
  if (error) throw new Error(`업체 이름이 빈 계약 조회 실패: ${error.message}`);

  const byNotice = new Map<string, { itemId: number | null; contracts: G2bContract[] }>();
  for (const row of data ?? []) {
    const noticeNo = row.notice_no as string;
    const entry = byNotice.get(noticeNo) ?? { itemId: (row.matched_item_id as number | null) ?? null, contracts: [] };
    entry.contracts.push({
      contractNo: row.contract_no as string,
      untyContractNo: (row.unty_contract_no as string | null) ?? null,
      noticeNo,
      name: (row.contract_name as string | null) ?? "",
      contractDate: (row.contract_date as string | null) ?? null,
      amount: row.amount === null ? null : Number(row.amount),
      method: (row.contract_method as string | null) ?? null,
      instName: (row.inst_name as string | null) ?? null,
      suppliers: [],
      detailUrl: (row.detail_url as string | null) ?? null,
    });
    byNotice.set(noticeNo, entry);
  }

  let checked = 0;
  let named = 0;
  const start = client.callCount();
  for (const [noticeNo, entry] of byNotice) {
    if (client.callCount() - start + MAX_SUPPLIER_LOOKUPS > maxCalls) break;
    named += await fetchContractSuppliers(client, db, noticeNo, entry.contracts.filter((contract) => contract.name), entry.itemId);
    checked++;
  }
  return { checked, named };
}

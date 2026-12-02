// 접수 임시저장. 이 브라우저(localStorage)에만 남고 DB 로 보내지 않는다.

import type { CustomerDetail } from "./db";
import { readStored, writeStored } from "./use-stored";
import type { VatMode } from "./estimate";
import { emptyReceipt, type CustomerFields, type ItemInput, type ReceiptInput } from "./receipt";

export const DRAFT_KEY = "seoul-chemical:quote-drafts";
/** 오래된 것부터 지우고 이만큼만 남긴다. */
const MAX_DRAFTS = 10;

export type DraftData = {
  input: ReceiptInput;
  phoneQuery: string;
  selected: CustomerDetail | null;
  autoFilled: Partial<CustomerFields>;
  updateCustomer: boolean;
  sourceUrl: string;
  step: number;
  vatMode?: VatMode;
};

export type Draft = DraftData & { id: string; savedAt: string };

export function parseDrafts(stored: string): Draft[] {
  try {
    const list: unknown = JSON.parse(stored || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((d): d is Draft => typeof d?.id === "string" && Array.isArray(d?.input?.items));
  } catch {
    return [];
  }
}

export function saveDraft(draft: Draft): boolean {
  const others = parseDrafts(readStored(DRAFT_KEY)).filter((d) => d.id !== draft.id);
  return writeStored(DRAFT_KEY, JSON.stringify([draft, ...others].slice(0, MAX_DRAFTS)));
}

export function removeDraft(id: string): void {
  writeStored(DRAFT_KEY, JSON.stringify(parseDrafts(readStored(DRAFT_KEY)).filter((d) => d.id !== id)));
}

/** 예전에 '직접입력'으로 임시저장한 품목은 직접 적은 값을 품목·규격으로 옮긴다. */
export function upgradeItem(item: ItemInput & { customProduct?: string; customSpec?: string }): ItemInput {
  const { customProduct, customSpec, ...rest } = item;
  return {
    ...rest,
    product: rest.product === "__custom" ? (customProduct ?? "") : rest.product,
    spec: rest.spec === "__custom" ? (customSpec ?? "") : rest.spec,
  };
}

/** 처음 화면에서 바뀐 것이 있는지 */
export function hasContent(input: ReceiptInput, phoneQuery: string, today: string): boolean {
  return phoneQuery !== "" || JSON.stringify(input) !== JSON.stringify(emptyReceipt(today));
}

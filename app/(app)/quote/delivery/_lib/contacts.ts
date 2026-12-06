// 배송지 담당자: 배차에서 직접 적은 이름 (견적번호 → 이름). 엑셀·이력관리 값보다 우선.
// DB 에만 저장한다: store.ts 로 바뀐 것만 보낸다 (표 quote_delivery_contacts).

import type { Stop } from "./types";

export type SavedContacts = Record<string, string>;

const keysOf = (s: Stop) => s.orders.map((o) => o.quoteNo || `row-${o.row}`);

/** 직접 적은 담당자를 배송지에 입힌다. 없으면 엑셀·이력관리 값 */
export function withContact(s: Stop, saved: SavedContacts): Stop {
  const k = keysOf(s).find((x) => saved[x]);
  if (k) return { ...s, contactName: saved[k], contactSource: "manual" };
  return { ...s, contactName: s.sheetContactName, contactSource: s.sheetContactName ? "sheet" : null };
}

/** 배송지의 담당자를 바꾼다. 비우면 직접 값을 지우고 엑셀·이력관리 값으로 돌아간다 */
export function setSavedContact(saved: SavedContacts, s: Stop, name: string | null): SavedContacts {
  const v = (name ?? "").trim().slice(0, 40);
  const next = { ...saved };
  for (const k of keysOf(s)) {
    if (v) next[k] = v;
    else delete next[k];
  }
  return next;
}

/** 현장 전화: 휴대폰이 있으면 휴대폰, 없으면 사무실번호 */
export const siteTelOf = (s: Pick<Stop, "contactMobile" | "contactOffice">) => s.contactMobile || s.contactOffice || "";

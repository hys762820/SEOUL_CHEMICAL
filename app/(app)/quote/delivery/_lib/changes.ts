// 이력관리 → 배차 변경 알림. 접수및견적이 연 quote_delivery_changes_list / _ack 함수의 결과를 다룬다 (changes-db.ts).
// 배차 화면은 30초마다(탭으로 돌아올 때도) 읽지 않은 알림을 받아 가운데 창으로 보여 주고, [확인]하면 이력관리에 '배차 확인함'으로 남는다.

export type ChangeKind = "ordered" | "unordered" | "updated" | "deleted";

export type DeliveryChange = {
  id: number;
  receipt_id: number | null;
  quote_no: string;
  apartment_name: string | null;
  kind: ChangeKind;
  kind_label: string;
  changes: { field: string; label: string; before: string | null; after: string | null }[] | null;
  changed_by: string | null;
  created_at: string;
  updated_at: string | null;
};

/** 바뀐 칸을 한 줄로: "상세주소 가상로 1 → 가상로 1 2동 · 품목 …" */
/** 알림 꼬리표: 새로 발주 확정된 건은 '새로 추가' (배차 쪽에서 보면 새 주문이 들어온 것) */
export const kindLabel = (c: DeliveryChange) => (c.kind === "ordered" ? "새로 추가" : c.kind_label);

export function changeText(c: DeliveryChange): string {
  const list = c.changes ?? [];
  if (!list.length) return c.kind === "ordered" ? "발주 확정 · 배차할 주문으로 새로 추가됨" : c.kind_label;
  return list.map((x) => `${x.label} ${x.before?.trim() || "(없음)"} → ${x.after?.trim() || "(없음)"}`).join(" · ");
}

/** 배차에서 빼야 하는 알림 (발주 확정 취소, 접수 삭제) */
export const mustPull = (c: DeliveryChange) => c.kind === "unordered" || c.kind === "deleted";

/** 같은 견적번호 알림을 모아 배송지별로 (가장 최근 것이 앞) */
export function byQuote(list: DeliveryChange[]): Map<string, DeliveryChange[]> {
  const out = new Map<string, DeliveryChange[]>();
  for (const c of [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))) out.set(c.quote_no, [...(out.get(c.quote_no) ?? []), c]);
  return out;
}

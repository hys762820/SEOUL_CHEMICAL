// 규격 칸 읽기 (엑셀 · 이력관리 공통). exceljs 없이 쓰는 순수 함수.

export function toNumber(s: string): number | null {
  const t = s.replace(/,/g, "").trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/**
 * 규격 칸 → 한 포(개)의 kg. 숫자면 그대로("25" → 25), "500kg" 처럼 kg 이 적혀 있으면 그 숫자.
 * 톤백은 1개 = 1톤(1,000kg)으로 본다. "0.5톤백"·"1.2톤 톤백"처럼 톤 수가 붙으면 그 톤 수.
 * 리터는 1리터 = 1kg 으로 본다("17리터" · "17L" → 17). 메탄올 등은 실제로 더 가볍지만, 무겁게 잡아야 차에 덜 싣는다.
 * 그 밖은 알 수 없음(null).
 */
export function unitKgOf(raw: string): number | null {
  const n = toNumber(raw);
  if (n != null) return n;
  const t = raw.replace(/,/g, "").trim();
  if (/톤\s*백|jumbo|점보|fibc/i.test(t)) {
    const ton = t.match(/(\d+(?:\.\d+)?)\s*톤/);
    const kg = t.match(/(\d+(?:\.\d+)?)\s*kg/i);
    if (kg) return Number(kg[1]);
    return ton ? Number(ton[1]) * 1000 : 1000;
  }
  const kg = t.match(/^(\d+(?:\.\d+)?)\s*kg$/i);
  if (kg) return Number(kg[1]);
  const liter = t.match(/^(\d+(?:\.\d+)?)\s*(?:리터|ℓ|l)$/i);
  return liter ? Number(liter[1]) : null;
}

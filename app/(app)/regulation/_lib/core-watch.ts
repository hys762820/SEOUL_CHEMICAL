// RFP 13·14장. 품목 번호나 공통 HS가 같아도 다른 물질로 대체하지 않는다.
const core = [
  ["인산", "7664-38-2"], ["요소", "57-13-6"], ["글리세린", "56-81-5"],
  ["MAP", "7722-76-1"], ["MKP", "7778-77-0"], ["DKP", "7758-11-4"],
] as const;

export function missingCoreItems(items: readonly { cas: string }[]) {
  const active = new Set(items.map(item => item.cas.trim()));
  return core.filter(([, cas]) => !active.has(cas)).map(([name, cas]) => `${name} (CAS ${cas})`);
}

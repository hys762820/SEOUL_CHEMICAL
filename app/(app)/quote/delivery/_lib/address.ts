// 좌표를 찾기 전에 주소를 다듬는다. 엑셀 주소에는 우편번호, 괄호 메모, "번지"가 붙어 있어 검색이 실패하곤 한다.
//   "경기도 수원시 팔달구 고등로 15 (우)16452" → "경기도 수원시 팔달구 고등로 15"
//   "경기도 시흥시 거모동 293번지"            → "경기도 시흥시 거모동 293"
//   "경기 용인시 수지구 수풍로 89(동천동)"     → "경기 용인시 수지구 수풍로 89"

export function cleanAddress(address: string): string {
  return address
    .replace(/\(?\s*우\s*\)?\s*\d{5}/g, " ") // (우)16452, 우 16452
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\([^)]*\)/g, " ") // 괄호 안 메모·동 이름
    .replace(/(\d)\s*번지/g, "$1")
    .replace(/\s+\d{5}\s*$/, " ") // 끝에 붙은 우편번호
    .replace(/[,·]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 검색해 볼 주소들: 원래 주소, 다듬은 주소 (같으면 하나) */
export function addressCandidates(address: string): string[] {
  return [...new Set([address.trim(), cleanAddress(address)].filter(Boolean))];
}

/**
 * 주소에서 동네 이름 하나 (배차 계획 '오늘 일' 칸에 씀). 구가 있으면 구, 없으면 시·군.
 * 예: "경기 성남시 분당구 …" → "분당", "경기도 광주시 오포읍 …" → "광주", "서울특별시 강남구 …" → "강남"
 */
export function areaOfAddress(address: string): string {
  const words = address.trim().split(/\s+/);
  const gu = words.find((w, i) => i > 0 && /^[가-힣]+구$/.test(w) && w.length > 1);
  // 한 글자만 남으면(인천 서구 → '서') 알아보기 어려워 그대로 둔다
  const short = (w: string) => (w.length > 2 ? w.slice(0, -1) : w);
  if (gu) return short(gu);
  const si = words.find((w, i) => i > 0 && /^[가-힣]+[시군]$/.test(w) && w.length > 1) ?? words.find((w) => /^[가-힣]+[시군]$/.test(w) && !/(특별|광역|자치)/.test(w));
  if (si) return short(si);
  const sido = words[0]?.replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, "");
  return sido || "";
}

/** 여러 주소가 가는 동네: 많이 가는 순 2곳까지 (예: "분당·광주 외 1"). 하나도 못 뽑으면 "" */
export function areaLabel(addresses: string[]): string {
  const counts = new Map<string, number>();
  for (const ad of addresses) {
    const a = areaOfAddress(ad);
    if (a) counts.set(a, (counts.get(a) ?? 0) + 1);
  }
  const areas = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([a]) => a);
  return areas.slice(0, 2).join("·") + (areas.length > 2 ? ` 외 ${areas.length - 2}` : "");
}

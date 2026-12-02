// 업체·단지 이름으로 주소를 찾을 때 쓰는 이름 정리와 결과 고르기.

/** 검색에 방해되는 말을 뺀다: 괄호 안 메모, (주)·주식회사, 입주자대표회의·관리사무소 등 */
export function placeQueryName(name: string): string {
  return name
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/\(주\)|㈜|주식회사|유한회사/g, " ")
    .replace(/입주자\s*대표\s*회의|관리\s*사무소|관리\s*단|관리\s*소/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 괄호 안이 메모가 아니라 장소 이름일 때만 (예: "가랩 (나대학교 다관)") */
const MEMO = /신규|인터넷|기존|업체|전화|문의|재구매|담당|견적|확인|예정|택배|직접/;

/** 찾아볼 이름들: 정리한 업체명, 그다음 괄호 안 장소 이름 */
export function placeQueries(name: string): string[] {
  const inner = [...name.matchAll(/\(([^)]*)\)|\[([^\]]*)\]/g)].map((m) => (m[1] ?? m[2] ?? "").trim()).filter((t) => t.length >= 2 && !MEMO.test(t));
  return [...new Set([placeQueryName(name), ...inner.map(placeQueryName)].filter((q) => q.length >= 2))];
}

/** 지역 글자(예: "경기도 용인시 기흥구")에서 시·군·구 낱말만 ("용인시", "기흥구") */
export function areaWords(area: string): string[] {
  return area.split(/\s+/).filter((w) => /(시|군|구)$/.test(w) && w.length >= 2);
}

/**
 * 장소 검색 결과 중 지역이 맞는 첫 곳. 지역 낱말(시·군·구)이 주소에 모두 들어 있어야 한다.
 * 지역 낱말이 없으면 결과가 딱 1곳일 때만 쓴다 (엉뚱한 동명 업체를 고르지 않게).
 */
export function pickPlace<T extends { address: string; roadAddress: string }>(hits: T[], area: string): T | null {
  const words = areaWords(area);
  if (words.length === 0) return hits.length === 1 ? hits[0] : null;
  return hits.find((h) => words.every((w) => `${h.address} ${h.roadAddress}`.includes(w))) ?? null;
}

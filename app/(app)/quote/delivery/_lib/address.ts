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

import { toTons } from "./price";

/**
 * 조달청 값과 AI가 공고서에서 읽은 값이 같은지 판정한다.
 * same 은 같음, diff 는 다름, unknown 은 판정하지 않음이다.
 * 틀리게 '같다'고 하는 것이 가장 나쁘므로, 조금이라도 애매하면 unknown 으로 둔다.
 * 판정하는 조건은 수량, 낙찰하한율, 공동수급, 지역, 납품 기한 다섯 가지다.
 */
export type Verdict = "same" | "diff" | "unknown";

const flat = (text: string) => text.replace(/\s/g, "");

/** AI 글에서 무게를 모두 뽑아 톤으로 바꾼다. "1,000kg/포"처럼 한 포장의 무게는 뺀다. */
export function tonsIn(text: string): number[] {
  const out: number[] = [];
  const pattern = /(\d[\d,]*(?:\.\d+)?)\s*(톤|ton|t|kg|㎏|킬로그램)(?![a-z가-힣])\s*(\/|당)?/gi;
  for (const match of text.matchAll(pattern)) {
    // "600,425kg/년"은 한 해 수량이라 포장 무게로 보지 않는다.
    if (match[3] && !/^\s*년/.test(text.slice(match.index + match[0].length))) continue;
    const value = Number(match[1].replace(/,/g, ""));
    out.push(/kg|㎏|킬로/i.test(match[2]) ? value / 1000 : value);
  }
  return out;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 1e-6;

export function matchQuantity(quantity: number, unit: string, read: string): Verdict {
  const tons = toTons(quantity, unit);
  if (tons !== null) {
    const found = tonsIn(read).filter((value, index, all) => all.findIndex((other) => near(value, other)) === index);
    if (found.length === 0) return "unknown";
    return found.length === 1 && near(found[0], tons) ? "same" : "diff";
  }
  // 톤으로 못 바꾸는 단위(포, L 등)는 숫자와 단위가 그대로 맨 앞에 있을 때만 같다고 본다.
  const head = flat(read).replace(/,/g, "");
  return head.startsWith(`${quantity}${flat(unit)}`) && !/\//.test(read.replace(/\([^)]*\)/g, "")) ? "same" : "unknown";
}

export function matchFloorRate(rate: number, read: string): Verdict {
  const found = [...new Set([...read.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((match) => Number(match[1])))];
  if (found.length === 0) return "unknown";
  return found.length === 1 && found[0] === rate ? "same" : "diff";
}

export function matchJoint(official: string, read: string): Verdict {
  const want = /불허/.test(official) ? "no" : /허용|가능/.test(official) ? "yes" : null;
  if (!want) return "unknown";
  // "단독이행만 가능"의 '가능'은 공동수급을 허용한다는 뜻이 아니다.
  const rest = read.replace(/단독[^·,/]*?(가능|허용)/g, "");
  const no = /불허|불가/.test(read);
  const yes = /허용|가능/.test(rest);
  if (no === yes) return "unknown";
  return (no ? "no" : "yes") === want ? "same" : "diff";
}

const SIDO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충청", "충북", "충남", "전라", "전북", "전남", "경상", "경북", "경남", "제주"];

/** AI 글에 조달청 지역이 모두 들어 있고 그 밖의 지역 이름이 없을 때만 같다고 본다. 다르다고는 하지 않는다. */
export function matchRegion(regions: string[], read: string): Verdict {
  let rest = flat(read);
  for (const region of regions) {
    const parts = region.split(" ");
    const last = parts.at(-1)!;
    if (!rest.includes(last)) return "unknown";
    for (const part of parts) rest = rest.replaceAll(part, "");
  }
  // 남은 글에 다른 지역 이름이 있으면 범위가 다르다(조달청보다 넓거나 좁다).
  rest = rest.replace(/입찰공고일|공고일|입찰일|개찰일|계약체결일|기준일|전일|전날|본점|주된영업소|영업소|소재지|소재|업체|관내/g, "");
  if (SIDO.some((name) => rest.includes(name))) return "unknown";
  return /[가-힣]{1,4}[시군구](?![가-힣])/.test(rest) ? "unknown" : "same";
}

export function matchDeadline(days: number, read: string): Verdict {
  // 날짜로 적힌 기한은 일수와 견줄 수 없다.
  if (/\d{4}\s*[.년]/.test(read)) return "unknown";
  // 계약일이 아니라 납품 요청·지시일부터 세는 기한은 조달청 일수와 기준이 다르다.
  if (/요청|요구|지시|발주|착수/.test(read)) return "unknown";
  const found = [...new Set([...read.matchAll(/(?<![\d.])(\d+)\s*일(?!\s*전)/g)].map((match) => Number(match[1])))];
  if (found.length !== 1) return "unknown";
  return found[0] === days ? "same" : "diff";
}

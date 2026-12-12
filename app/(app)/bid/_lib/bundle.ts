/**
 * 묶음 공고 가려내기. DB나 외부 서비스를 부르지 않는다.
 * 묶음 공고는 서로 다른 물건(여러 약품, 염화칼슘과 소금 등)을 한 금액으로 산 공고다.
 * 품목 줄이 하나뿐이어도 금액이 여러 물건의 합이라, 톤으로 나눈 값이 어느 물건의 단가도 아니다.
 * 그래서 낙찰 단가 화면와 예상 낙찰 단가의 근거에서 뺀다. 공고명으로만 가리므로 놓치거나 잘못 걸리는 공고가 있을 수 있다.
 */

/** 같은 물건을 가리키는 이름들. 등록 품목 이름에 이 중 하나가 들어 있으면 그 무리로 본다. */
const PRODUCT_GROUPS: string[][] = [
  ["염화칼슘"],
  ["소금", "염화나트륨", "정제염", "천일염"],
  ["가성소다", "수산화나트륨", "가성소오다"],
];

/** 위 무리 말고 공고명에 나오면 다른 약품을 함께 산 것으로 보는 이름 */
const OTHER_CHEMICALS = ["차아염소산", "메탄올", "염화제일철", "염화제이철", "황산", "염산", "소석회", "생석회", "활성탄", "응집제", "과산화수소", "탄산나트륨", "중탄산", "질산", "인산", "구연산", "탄소원", "폴리염화", "요소수"];

/** '외 4종', '8종', '소금외 1' */
const MANY_KINDS = /외\d|\d+종/;

/** 등록 품목 이름이 속한 무리의 이름들. 어느 무리에도 없으면 품목 이름 자체다. */
function ownNames(itemName: string): string[] {
  const name = itemName.replace(/\s/g, "");
  return PRODUCT_GROUPS.find((group) => group.some((word) => name.includes(word))) ?? [name];
}

/**
 * 공고명으로 본 묶음 공고의 이유. 묶음이 아니면 null.
 * 나눠 입찰한 공고의 분류(품목 하나씩 따로 낙찰)는 공고명에 여러 물건이 있어도 묶음이 아니므로 부르지 않는다.
 */
export function bundleReason(noticeName: string, itemName: string): string | null {
  const name = noticeName.replace(/\s/g, "");
  const own = ownNames(itemName);
  const hasOwn = own.some((word) => name.includes(word));
  if (MANY_KINDS.test(name)) return "여러 물건을 함께 산 공고(공고명에 '외 N', 'N종')";
  const chemicals = OTHER_CHEMICALS.filter((word) => name.includes(word));
  if (chemicals.length) return `다른 약품을 함께 산 공고(${chemicals.join(", ")})`;
  const others = PRODUCT_GROUPS.filter((group) => group !== own && !group.some((word) => own.includes(word)))
    .map((group) => group.find((word) => name.includes(word)))
    .filter((word): word is string => !!word);
  if (others.length) return hasOwn ? `두 물건을 한 금액으로 산 공고(${others.join(", ")})` : `다른 물건의 공고(${others.join(", ")})`;
  if (!hasOwn && name.includes("약품") && !name.includes("제설")) return "품목 이름 없이 '약품'만 적힌 공고";
  return null;
}

/** 묶음은 아니지만 값을 믿기 어려워 따로 빼는 기준 */
export const CHECK_MIN_TONS = 10;
export const CHECK_MAX_TIMES_MEDIAN = 5;

/** 수량이 아주 작거나 톤당 값이 품목 중앙값보다 지나치게 큰 점. 확인이 필요하다. 아니면 null. */
export function checkReason(tons: number | null, tonPrice: number, itemMedian: number | null): string | null {
  if (tons !== null && tons < CHECK_MIN_TONS) return `수량이 ${CHECK_MIN_TONS}톤 미만`;
  if (itemMedian && tonPrice > itemMedian * CHECK_MAX_TIMES_MEDIAN) return `톤당 값이 품목 중앙값의 ${CHECK_MAX_TIMES_MEDIAN}배 넘음`;
  return null;
}

/** 농도가 다른 물건이 한 품목에 섞이는 품목이면 알릴 문장. 아니면 null. */
export function mixedGradeNote(itemName: string): string | null {
  const name = itemName.replace(/\s/g, "");
  if (!PRODUCT_GROUPS[2].some((word) => name.includes(word))) return null;
  return "가성소다는 농도(4.5%~50%)가 다른 공고가 한 품목에 섞여 있어, 품목 전체로 낸 값은 농도에 따라 두세 배까지 다릅니다. 참고로만 보세요.";
}

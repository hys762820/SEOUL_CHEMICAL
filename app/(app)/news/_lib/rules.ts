// 이 파일은 뉴스 수집 규칙을 하나로 합치는 역할을 한다.
// 기본 규칙(keywords.ts)에 직원이 "품목·키워드" 화면에서 바꾼 것(DB 설정 표)을 더해 실제로 쓸 규칙을 만든다.
//   - 품목 켜고 끄기, 품목별로 더한 검색어·제외어
//   - 모든 기사에 공통으로 더한 제외어 (국내 / 해외)
// DB를 읽지 않는 순수한 계산만 있어서 화면(브라우저) 코드에서도 불러 쓸 수 있다. DB 읽기는 settings-store.ts 가 한다.

import {
  DOMESTIC_COMMON_EXCLUDE,
  OVERSEAS_EXCLUDE_WORDS,
  PRODUCTS,
  type Product,
} from "./keywords";

/** 화면에서 바꾼 품목 설정 한 줄 (DB news_product_overrides) */
export type ProductOverride = {
  product: string;
  enabled: boolean | null; // null 이면 코드 기본값
  extraEnTerms: string[];
  extraKoQueries: string[];
  extraKoExclude: string[];
};

/** 화면에서 더한 공통 제외어 한 줄 (DB news_exclude_words) */
export type ExtraExcludeWord = { id: number; scope: "domestic" | "overseas"; word: string };

/** 실제로 쓰는 규칙 */
export type NewsRules = {
  products: Product[]; // 전체 품목 (화면 설정이 더해진 것)
  activeProducts: Product[]; // 사용 중인 품목만
  domesticExclude: string[]; // 국내 기사 공통 제외어 (기본 + 화면에서 더한 것)
  overseasExclude: string[]; // 해외 기사 제목 제외어 (기본 + 화면에서 더한 것, 소문자)
  productWords: string[]; // 제목에 회사 품목이 나오는지 볼 때 쓰는 말 (중요도 판단, 브리핑, 회사 관련 표시)
};

function unique(words: string[]): string[] {
  return [...new Set(words.map((w) => w.trim()).filter(Boolean))];
}

/** 기본 규칙에 화면 설정을 더한다. 설정을 못 읽었으면 빈 목록을 넘기면 기본 규칙이 된다. */
export function buildRules(overrides: ProductOverride[] = [], extraWords: ExtraExcludeWord[] = []): NewsRules {
  const byProduct = new Map(overrides.map((o) => [o.product, o]));

  const products: Product[] = PRODUCTS.map((p) => {
    const o = byProduct.get(p.ko);
    if (!o) return p;
    return {
      ...p,
      enabled: o.enabled ?? p.enabled,
      enTerms: unique([...p.enTerms, ...o.extraEnTerms]),
      koQueries: unique([...p.koQueries, ...o.extraKoQueries]),
      // 더한 국내 검색어는 제목에 있어야 할 말로도 쓴다.
      koTitleWords: unique([...p.koTitleWords, ...o.extraKoQueries]),
      koExclude: unique([...(p.koExclude ?? []), ...o.extraKoExclude]),
    };
  });
  // 직원이 화면에서 직접 더한 품목: 설정 표에 기본 품목에 없는 이름으로 저장된 줄 (2026-12-03 팀 의견)
  // 해외 검색어(영어)·국내 검색어는 그 줄에 더한 말을 쓴다. 국내 검색어가 없으면 품목 이름으로 찾는다.
  const known = new Set(PRODUCTS.map((p) => p.ko));
  for (const o of overrides) {
    if (known.has(o.product)) continue;
    const koWords = o.extraKoQueries.length > 0 ? o.extraKoQueries : [o.product];
    products.push({
      ko: o.product,
      en: o.extraEnTerms[0] ?? o.product,
      enabled: o.enabled ?? true,
      enTerms: o.extraEnTerms,
      koQueries: koWords,
      koTitleWords: koWords,
      koExclude: o.extraKoExclude,
      custom: true,
    });
  }
  const activeProducts = products.filter((p) => p.enabled);

  return {
    products,
    activeProducts,
    domesticExclude: unique([...DOMESTIC_COMMON_EXCLUDE, ...extraWords.filter((w) => w.scope === "domestic").map((w) => w.word)]),
    overseasExclude: unique([
      ...OVERSEAS_EXCLUDE_WORDS,
      ...extraWords.filter((w) => w.scope === "overseas").map((w) => w.word.toLowerCase()),
    ]),
    // 품목 이름 그대로(p.ko)가 아니라 제목 단어(koTitleWords)를 쓴다. "요소"처럼 다른 뜻이 있는 이름은
    // 제목 단어를 "요소수·요소비료"로 좁혀 두었기 때문이다 ("리스크 요소"가 품목 기사로 잡히지 않게).
    productWords: unique(activeProducts.flatMap((p) => [...p.koTitleWords, ...p.enTerms])),
  };
}

/** 화면 설정 없이 기본 규칙만 */
export const DEFAULT_RULES: NewsRules = buildRules();

/**
 * 환경설정(톱니바퀴) 뉴스 탭의 품목 한 줄. 환경설정의 getNewsSettings()(app/(app)/settings/_lib/public.ts)가 돌려주는 모양과 같다.
 * 기본 품목 + news_product_overrides 위에 환경설정에서 바꾼 값을 덮은 "최종 값"이다 (2026-12-10 민지 요청).
 */
export type NewsSettingsProduct = {
  product: string; // 품목 이름 (Product.ko 와 같음)
  en: string | null; // 영문명
  enabled: boolean; // 수집 여부
  enTerms: string[]; // 켜진 해외 검색어
  koQueries: string[]; // 켜진 국내 검색어
  koExclude: string[]; // 켜진 국내 제외어
  added: boolean; // 환경설정에서 새로 더한 품목
};

/**
 * 지금 규칙의 품목을 환경설정 값으로 덮는다.
 *   - 품목마다 켜고 끄기·해외 검색어·국내 검색어·국내 제외어를 환경설정 값으로 바꾼다 (더하는 게 아니라 최종 목록).
 *   - 제목 단어는 기본 제목 단어에서 끈 국내 검색어를 빼고, 켜진 국내 검색어를 더한다.
 *   - 환경설정에서 새로 더한 품목은 '직원이 더한 품목'처럼 넣는다.
 *   - 공통 제외어는 환경설정에 없어서 뉴스 쪽 값을 그대로 쓴다.
 */
export function applyNewsSettings(rules: NewsRules, settings: NewsSettingsProduct[]): NewsRules {
  const byProduct = new Map(settings.map((s) => [s.product, s]));
  const products: Product[] = rules.products.map((p) => {
    const s = byProduct.get(p.ko);
    if (!s) return p;
    const koQueries = unique(s.koQueries);
    const turnedOff = new Set(p.koQueries.filter((q) => !koQueries.includes(q)));
    return {
      ...p,
      enabled: s.enabled,
      enTerms: unique(s.enTerms),
      koQueries,
      koTitleWords: unique([...p.koTitleWords.filter((w) => !turnedOff.has(w)), ...koQueries]),
      koExclude: unique(s.koExclude),
    };
  });
  const known = new Set(products.map((p) => p.ko));
  for (const s of settings) {
    if (!s.added || known.has(s.product)) continue;
    const koWords = s.koQueries.length > 0 ? unique(s.koQueries) : [s.product];
    products.push({
      ko: s.product,
      en: s.en ?? s.enTerms[0] ?? s.product,
      enabled: s.enabled,
      enTerms: unique(s.enTerms),
      koQueries: koWords,
      koTitleWords: koWords,
      koExclude: unique(s.koExclude),
      custom: true,
    });
  }
  const activeProducts = products.filter((p) => p.enabled);
  return {
    ...rules,
    products,
    activeProducts,
    productWords: unique(activeProducts.flatMap((p) => [...p.koTitleWords, ...p.enTerms])),
  };
}

/** NewsData 검색어: `"caustic soda" OR "sodium hydroxide"` 모양. (100자 제한) */
export function overseasQuery(product: Product): string {
  return product.enTerms.map((t) => (t.includes(" ") ? `"${t}"` : t)).join(" OR ");
}

/** NewsData 검색어 길이 제한 */
export const OVERSEAS_QUERY_MAX = 100;

/** 품목에 해외 검색어 하나를 더했을 때의 검색어 길이. 100자를 넘으면 더할 수 없다. */
export function overseasQueryLengthWith(product: Product, newTerm: string): number {
  return overseasQuery({ ...product, enTerms: [...product.enTerms, newTerm] }).length;
}

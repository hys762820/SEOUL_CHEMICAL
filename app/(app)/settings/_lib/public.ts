// 환경설정이 다른 분야에 내놓는 값. 값만 돌려주고 화면 조각은 돌려주지 않는다.
// 서버에서만 부른다(secret 키로 읽음). 로그인 확인은 부르는 쪽이 한다(예약 실행 경로는 CRON_SECRET).
// 이름이나 값을 바꿀 때는 쓰는 쪽 담당에게 먼저 알린다.
//
// 2026-12-10: 뉴스 연동(1단계). 뉴스가 수집 · 화면 규칙(loadRules)을 만들 때 이 값을 최종 값으로 쓴다.
//   환경설정 팝업에 보이는 그대로다: 뉴스 기본 품목(keywords.ts) + 뉴스 화면에서 바꾼 값(news_product_overrides)
//   위에 환경설정에서 켜고 끈 값 · 더한 품목 · 더한 검색어/제외어(settings_toggles)를 덮은 결과.
//   규제 · 입찰은 아직 연동하지 않는다.

import { loadTopicItems } from "./settings-db";

/** 뉴스 품목 하나(환경설정에 보이는 최종 값) */
export type NewsSettingsProduct = {
  /** 품목 이름(뉴스의 Product.ko 와 같은 값) */
  product: string;
  /** 영문명(없으면 null) */
  en: string | null;
  /** 수집할지(꺼져 있으면 수집 · 화면에서 뺀다) */
  enabled: boolean;
  /** 켜진 해외 검색어 · 국내 검색어 · 국내 제외어(끈 말은 빠져 있다) */
  enTerms: string[];
  koQueries: string[];
  koExclude: string[];
  /** 환경설정에서 더한 품목(뉴스 기본 품목 · 뉴스 화면에서 더한 품목에 없음) */
  added: boolean;
};

/**
 * 뉴스 품목 설정(환경설정 기준 최종 값). 표를 못 읽으면 오류를 던진다 → 부르는 쪽이 잡아서 지금 규칙(뉴스 자기 값)을 쓴다.
 */
export async function getNewsSettings(): Promise<NewsSettingsProduct[]> {
  const items = await loadTopicItems("news");
  const on = (item: (typeof items)[number], kind: "en_term" | "ko_query" | "ko_exclude") =>
    item.keywords.filter((k) => k.kind === kind && k.enabled).map((k) => k.keyword);
  return items.map((item) => ({
    product: item.key,
    en: item.sub ?? null,
    enabled: item.enabled,
    enTerms: on(item, "en_term"),
    koQueries: on(item, "ko_query"),
    koExclude: on(item, "ko_exclude"),
    added: item.added === true,
  }));
}

// 이 파일은 따로 버튼을 두지 않는 분류의 기사를 화면에서 다른 버튼에 함께 넣는 역할을 한다 (2026-12-10 사용자 결정).
// 수집 규칙과 저장 이름은 그대로 두고, 화면에 보낼 때만 옮긴다.
//   - 거래국 무역(해외): 관세·반덤핑·무역 협상 기사 → "반덤핑·관세", 수출 통제 기사 → "수출 통제"
//   - 거래국 무역(국내): 관세·반덤핑·무역 협상 기사 → "수입 규제·관세", 수출 통제 기사 → "공급 차질"
//   - 해외 시장 주제 4개(비료·원료 / 기초 화학 / 알칼리·염소 / 제설제) → "원료 시장"

import type { DomesticGroup, NewsArticle } from "./collect";
import { PARTNER_TRADE_LABEL, overseasShownTopic, partnerTradeShownAs } from "./keywords";

const byNewest = (a: NewsArticle, b: NewsArticle) => b.publishedAt.localeCompare(a.publishedAt);

/**
 * 국내 "거래국 무역" 분류를 없애고 그 기사를 받을 분류에 함께 넣는다.
 * 이미 그 분류에 같은 기사(같은 주소)가 있으면 한 번만. 기사를 받은 분류는 최신순으로 다시 놓는다.
 */
export function mergePartnerDomestic(issues: DomesticGroup[]): DomesticGroup[] {
  const partner = issues.find((g) => g.label === PARTNER_TRADE_LABEL);
  if (!partner) return issues;
  const rest = issues.filter((g) => g !== partner).map((g) => ({ ...g, articles: [...g.articles] }));
  const touched = new Set<DomesticGroup>();
  for (const a of partner.articles) {
    const label = partnerTradeShownAs("domestic", a.title);
    const target = rest.find((g) => g.label === label);
    if (!target || target.articles.some((b) => b.url === a.url)) continue;
    target.articles.push({ ...a, category: label });
    touched.add(target);
  }
  return rest.map((g) => (touched.has(g) ? { ...g, articles: g.articles.sort(byNewest) } : g));
}

/**
 * 해외 기사의 주제를 화면에서 보일 버튼 이름으로 바꾼다 (규칙으로 거른 뒤에 부른다).
 *   - 거래국 무역 → "반덤핑·관세" 또는 "수출 통제" (제목에 따라)
 *   - 비료·원료 시장 / 기초 화학 원료 / 알칼리·염소 시장 / 제설제 시장 → "원료 시장" (2026-12-10)
 * 주제가 없거나(품목 기사) 그대로인 기사는 바꾸지 않는다.
 */
export function showOverseasTopic(a: NewsArticle): NewsArticle {
  if (!a.topic) return a;
  const shown = overseasShownTopic(a.topic, `${a.title} ${a.titleKo ?? ""}`);
  return shown === a.topic ? a : { ...a, topic: shown };
}

// 이 파일은 뉴스 분야가 홈 화면(과 다른 분야)에 내놓는 값 창구 역할을 한다. (AGENTS.md "분야 사이 연결", 2026-12-05)
// 다른 분야와 홈은 뉴스의 표(news_articles 등)나 다른 파일을 직접 읽지 않고, 이 파일의 함수만 불러 쓴다.
//   - 값(글자·숫자·목록)만 돌려준다. 화면 모양·배치·디자인은 홈 담당(minji)이 정한다
//   - 로그인·허용 목록 확인은 이 함수를 부르는 화면이 한다 (이 함수 안에서는 하지 않는다)
//   - 뉴스 화면과 같은 규칙으로 고른다: 숨긴·스크랩한 기사 제외, 꺼 둔 품목 제외, AI 가 "관련 적음"으로 본 기사 제외, 최근 7일
//   - 함수 이름이나 돌려주는 값의 모양을 바꿀 때는 홈 담당에게 먼저 알린다
// 서버에서만 부른다(Supabase secret 키를 쓰는 함수를 거친다).

import { NAVER_ENABLED } from "./keywords";
import { BRIEF_DAYS, HOME_TOP_LIMIT, pickHomeTop } from "./briefing";
import type { NewsArticle } from "./collect";
import { loadNewsForHome } from "./screen-data";

const DAY_MS = 24 * 60 * 60 * 1000;

/** 홈에 보여 줄 기사 한 건 */
export type NewsHomeItem = {
  /** 보여 줄 제목. 해외 기사는 한국어 번역 제목(번역 전이면 원문 제목) */
  title: string;
  /** 원문 주소 (새 창으로 열면 된다) */
  url: string;
  /** 언론사·기관 이름 (예: "연합뉴스", "산업통상부") */
  press: string;
  /** 기사 날짜 (ISO 문자열). 날짜가 없는 기사는 null */
  publishedAt: string | null;
  /** 중요도 */
  importance: "긴급" | "주의" | "일반";
  /** 국내 기사인지 해외 기사인지 */
  region: "국내" | "해외";
  /** 정부 발표(국내 부처·미국·EU)면 true */
  isGov: boolean;
};

/** 홈에 보여 줄 뉴스 값 묶음 */
export type NewsHomeSummary = {
  /** 주요 소식 (긴급 → 주의 → 일반, 최신순. 최대 3건). 없으면 빈 목록 */
  items: NewsHomeItem[];
  /** 마지막으로 수집에 성공한 시각 (ISO). 한 번도 없으면 null. "12.05 13:00 기준"처럼 쓰면 된다 */
  lastCollectedAt: string | null;
  /**
   * 기사를 읽지 못했으면 true. 이때 items 는 빈 목록이다.
   * "소식 없음"과 구분해 "뉴스를 불러오지 못했습니다"처럼 보여 주면 된다 (홈 화면 전체가 깨지지 않게 이 함수는 오류를 던지지 않는다)
   */
  failed: boolean;
};

/**
 * 홈 화면용 뉴스 요약을 돌려준다. 읽기에 실패한 출처는 빼고 나머지로 만든다.
 * 국내·해외를 모두 못 읽었거나 예상 못 한 오류가 나면 failed: true 를 돌려준다 (오류를 던지지 않는다).
 * 샘플(가짜) 기사는 홈에 보내지 않는다 (API 키가 없거나 수집 전인 출처). 진짜 기사로 오해하지 않게.
 * 예) const news = await getNewsHomeSummary(); news.items[0]?.title
 */
export async function getNewsHomeSummary(): Promise<NewsHomeSummary> {
  // 브라우저 쪽 화면 조각("use client")에서 부르면 비밀 키가 없어 늘 "불러오지 못함"으로만 보인다. 원인을 바로 알 수 있게 막는다
  if (typeof window !== "undefined") {
    throw new Error("getNewsHomeSummary 는 서버에서만 부를 수 있습니다 (\"use client\" 파일에서 부르지 마세요).");
  }
  try {
    return await buildSummary();
  } catch (e) {
    console.warn("[news] 홈 화면용 뉴스 요약 실패:", e instanceof Error ? e.message : e);
    return { items: [], lastCollectedAt: null, failed: true };
  }
}

async function buildSummary(): Promise<NewsHomeSummary> {
  const data = await loadNewsForHome();
  const since = data.now - BRIEF_DAYS * DAY_MS;
  // 뉴스 화면 "주요 소식"과 같은 조건: 최근 7일, AI 가 업무 관련 적다고 본 기사 제외
  const keep = (a: NewsArticle) => (!a.publishedAt || new Date(a.publishedAt).getTime() >= since) && !a.aiNote;
  const domestic =
    data.domestic.ok && data.domestic.data.mode === "db"
      ? [...data.domestic.data.products, ...data.domestic.data.issues].flatMap((g) => g.articles).filter(keep)
      : [];
  const overseas = data.overseas.ok && data.overseas.data.mode === "db" ? data.overseas.data.articles.filter(keep) : [];
  const domesticUrls = new Set(domestic.map((a) => a.url));

  const top = pickHomeTop(domestic, overseas, data.productWords, { keepOrder: NAVER_ENABLED, limit: HOME_TOP_LIMIT });
  const items: NewsHomeItem[] = top.map((a) => ({
    title: a.titleKo ?? a.title,
    url: a.url,
    press: a.press,
    publishedAt: a.publishedAt || null,
    importance: a.importance,
    region: domesticUrls.has(a.url) ? "국내" : "해외",
    isGov: a.source === "gov",
  }));

  const lastOk = data.status
    .filter((s) => s.state !== "sample")
    .map((s) => (s.state === "ok" || s.state === "partial" ? s.at : s.lastSuccessAt))
    .filter((t): t is string => Boolean(t))
    .sort()
    .at(-1);

  return { items, lastCollectedAt: lastOk ?? null, failed: !data.domestic.ok && !data.overseas.ok };
}

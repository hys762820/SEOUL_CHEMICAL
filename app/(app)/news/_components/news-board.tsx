"use client";

// 이 파일은 뉴스 화면의 본문(게시판) 역할을 한다.
// 위쪽 탭으로 나눠 보여 준다. 순서: 해외 무역 이슈(첫 화면) → 국내 무역 이슈 → 품목 뉴스 → KOTRA 소식 → 중국 원문 뉴스 → 스크랩
//   - 해외 무역 이슈: KOTRA 통상·규제·경제·무역 소식(KOTRA 를 켰을 때) | 해외 뉴스 주제(수출 통제·반덤핑·공급 차질·해상 물류·시장 등)
//   - 국내 무역 이슈: 정부 발표 + 국내 기사 4분류 (수입 규제·관세 / 공급 차질 / 화학물질 규제 / 물류·통관)
//   - 품목 뉴스: 품목 버튼으로 고른 품목의 국내·해외 뉴스를 나란히 (국내 기사가 적어 2026-12-03 첫 화면에서 3번째로 옮김)
//   - 국내 뉴스는 네이버(NAVER_ENABLED) 또는 NewsData 한국어 기사. KOTRA 소식 탭은 KOTRA_ENABLED 일 때만 보인다.
//   - KOTRA 소식: 중국·인도·베트남·미국 해외시장뉴스와 단신속보 (회사 품목·화학 관련 기사를 위로)
//   - 중국 원문 뉴스: 중국 언론의 중국어 원문 기사 (품목 중국어 이름이 제목에 있는 것), 한국어 번역 제목을 위에 크게
//   - 스크랩: 직원이 "스크랩"을 누른 기사 모음. 모든 직원이 함께 보고, 직원이 뺄 때까지 남는다 (기사 표는 90일 뒤 지워져도 남음).
//     스크랩한 기사는 다른 탭과 주요 소식에서 빠지고 여기서만 보인다 (2026-12-04 회사 의견)
// 버튼과 검색칸은 DB나 외부 API를 다시 부르지 않고, 이미 받은 기사 안에서만 거른다.
// 세 출처는 서로 다른 칸에 따로 보여 주고 섞지 않는다. 네이버 기사는 제목·언론사·날짜·링크만 보인다.
// 오른쪽 위 "지금 수집" 버튼은 서버에서 수집을 한 번 돌린 뒤 화면을 새로 그린다.
// 맨 위에는 수집 상태와 주요 소식(news-overview.tsx)을 보여 준다.
// 기사마다 "숨기기" 버튼이 있다. 숨긴 기사는 품목·키워드 화면에서 되돌릴 수 있다.
// AI 가 "업무 관련 적음"으로 본 기사에는 작은 회색 "관련 적음(AI)" 표시가 붙고 목록 맨 뒤로 간다 (keywords.ts AI_FILTER_MODE = "mark" 동안).

import { pressText } from "../_lib/paywall";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { BRIEF_DAYS, isRelated } from "../_lib/briefing";
import { BreakingBadge, isBreaking } from "./breaking-badge";
import { NewsChat } from "./news-chat";
import { NEWS_CHAT_ENABLED } from "../_lib/chat";
import { collectNewsNow, type CollectNowResult } from "../_lib/actions";
import { hideArticleAction } from "../_lib/settings-actions";
import { scrapArticleAction, unscrapArticleAction } from "../_lib/scrap-actions";
import type { Scrap, ScrapSection } from "../_lib/scrap";
import type { CollectionStatus } from "../_lib/screen-data";
import { Briefing, CollectionStatusBar, CollectionStatusInline } from "./news-overview";
import type { ArticleListResult, DomesticResult, NewsArticle, Outcome, SourceMode } from "../_lib/collect";
import {
  DATE_ONLY_PRESS,
  KOTRA_COUNTRIES,
  KOTRA_DAYS as KOTRA_DAYS_LABEL,
  KOTRA_ENABLED,
  KOTRA_TRADE_INFO_TYPES,
  NAVER_ENABLED,
  FOREIGN_GOV_TOPIC,
  OVERSEAS_TRADE_TOPICS,
  ZH_TOPIC,
} from "../_lib/keywords";

// 칸 아래에는 NewsData 표시(약관: 데이터 옆에 표시)만 짧게 둔다. 나머지 출처·이용 조건은 화면 맨 아래 SourcesFooter 에 모은다.
const domesticFooter = NAVER_ENABLED ? "출처: NAVER" : <NewsDataCredit />;

function NewsDataCredit() {
  return (
    <a href="https://newsdata.io" target="_blank" rel="noopener noreferrer" className="hover:text-brand-sky hover:underline">
      Powered by NewsData.io API
    </a>
  );
}

/**
 * 화면 맨 아래 출처·이용 조건 안내. 기사마다 언론사·기관 이름과 원문 링크가 붙고, 이용 조건은 여기에 한 번 모아 밝힌다.
 *   - finlight 약관: 언론사 이름과 원문 링크 표시 / 정부 보도자료: 공공누리 제1유형(출처 표시)
 *   - EU 집행위 자료: CC BY 4.0(출처와 변경(번역) 사실 표시) / 미국 관보·USTR: 미국 정부 저작물
 */
function SourcesFooter() {
  const link = "hover:text-brand-sky hover:underline";
  return (
    // 2026-12-03 팀 의견: 평소에는 접어 두고 눌러서 펼친다. NewsData 표시(약관)는 접혀 있어도 늘 보인다
    <footer className="mt-6 border-t border-line-soft pt-3 text-[12.5px] leading-[1.7] text-faint">
      <details>
        <summary className="cursor-pointer font-semibold text-muted select-none hover:text-brand-navy">
          출처와 이용 조건 <span className="font-normal text-faint">· <NewsDataCredit /></span>
        </summary>
      <ul className="mt-1 list-disc pl-4">
        {!NAVER_ENABLED && (
          <li>
            국내·해외·중국 기사: <NewsDataCredit /> · 국내 경제지 기사:{" "}
            <a href="https://finlight.me" target="_blank" rel="noopener noreferrer" className={link}>
              finlight
            </a>{" "}
            (기사마다 언론사 이름과 원문 링크 표시)
          </li>
        )}
        <li>정부 발표: 산업통상부·재정경제부·관세청 보도자료 (공공누리 제1유형, 출처 표시)</li>
        <li>해외 정부 발표: 미국 관보·미국 무역대표부(미국 정부 저작물), EU 집행위원회(CC BY 4.0)</li>
        {KOTRA_ENABLED && <li>KOTRA 소식: KOTRA 해외시장뉴스·단신속보뉴스 (KOTRA 이용 허락, 제목·링크만 표시)</li>}
        <li>영어·중국어 제목은 AI(Claude)로 한국어로 번역했습니다. 정확한 내용은 원문을 확인하세요.</li>
      </ul>
      </details>
    </footer>
  );
}
import { hasProductWord, productsByHs, type ProductFilter } from "../_lib/product-filter";
import { dedupeSimilar, formatSeoulDate, formatSeoulDateTime, moveAiLowLast, shortSeoulDate, shortSeoulDateTime, similarGroupIds } from "../_lib/text";
import { pageWindow } from "../_lib/paging";

type Props = {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  kotra: Outcome<ArticleListResult>;
  domesticDays: number;
  kotraDays: number;
  status: CollectionStatus[];
  productNames: string[]; // 사용 중인 품목 이름 (품목·키워드 화면 설정이 반영된 것)
  productWords: string[]; // 회사 품목 이름들 (한국어·영어). 브리핑에서 품목 관련 기사인지 볼 때 쓴다
  productFilters: ProductFilter[]; // 무역 이슈 탭 "품목" 거르기: 품목마다 제목에서 찾을 말과 HS 코드
  hiddenCount: number; // 숨긴 기사 수
  homeRanking: string[]; // 주요 소식 AI 순위 (기사 주소, 1위부터. 홈 "알아둘 소식"과 같은 순서)
  now: number; // 서버가 화면을 만든 시각. 기간 계산에 쓴다 (서버·브라우저 화면이 같게)
  scraps: Scrap[]; // 스크랩한 기사 (최근 스크랩 순)
  scrapReady: boolean; // 스크랩 표가 준비됐는지 (마이그레이션 반영 전이면 false: 스크랩 버튼을 숨긴다)
};

type Tab = "products" | "issues" | "trade" | "kotra" | "china" | "scrap" | "chat";

const ALL = "전체";
const DAY_MS = 24 * 60 * 60 * 1000;

/** 화면 위쪽 검색칸과 기간 버튼으로 정한 거르기 조건 */
type Filter = {
  text: string; // 제목 검색어 (소문자)
  words?: string[]; // (있으면) 제목에 이 말 중 하나가 있어야 한다. 검색칸에 HS 코드를 넣었을 때 그 품목의 이름들
  since: number | null; // 이 시각 이후 기사만 (null 이면 받은 기사 전체)
  until?: number | null; // 이 시각 이전 기사만 (직접 설정한 끝 날짜, 그날 끝까지)
};

/**
 * 기사 목록에 보이는 날짜. 정부 발표와 시각이 틀리게 오는 언론사(DATE_ONLY_PRESS)는 날짜만 보인다.
 * (2026-12-07: NewsData 가 SMM 기사의 오후 시각을 오전으로 줘서 "16:56" 기사가 "04:56"으로 보였다. 날짜는 맞다)
 */
function articleWhen(a: NewsArticle): string {
  return a.source === "gov" || DATE_ONLY_PRESS.includes(a.press) ? shortSeoulDate(a.publishedAt) : shortSeoulDateTime(a.publishedAt);
}

/** 기간 버튼: 전체 / 최근 7일 / 최근 3일 / 직접 설정 (2026-12-03 팀 의견: 기간을 직접 고르고, 언제부터 언제까지인지 보이게) */
const PERIODS = [
  { key: "30", label: "최근 30일", days: 30 },
  { key: "7", label: "최근 7일", days: 7 },
  { key: "3", label: "최근 3일", days: 3 },
  { key: "custom", label: "직접 설정", days: null },
] as const;

/** 기본으로 보여 주는 기간 (최근 30일) */
const DEFAULT_DAYS = 30;
/** "직접 설정"으로 고를 수 있는 가장 오래된 날 (DB 에 90일 보관) */
const MAX_DAYS = 90;

/** 서울 날짜 "2026-12-03" → 그날 0시(서울)의 시각. 끝 날짜면 그날 23:59:59 */
function seoulDayMs(ymd: string, end = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const t = new Date(`${ymd}T${end ? "23:59:59" : "00:00:00"}+09:00`).getTime();
  return Number.isFinite(t) ? t : null;
}
type PeriodKey = (typeof PERIODS)[number]["key"];

/** 기사가 검색어(번역 제목 포함, 대소문자 무시)와 기간 조건에 맞는지 */
function matchesSearch(a: NewsArticle, f: Filter): boolean {
  if (f.since !== null || f.until) {
    const t = new Date(a.publishedAt).getTime();
    if (Number.isFinite(t) && f.since !== null && t < f.since) return false;
    if (Number.isFinite(t) && f.until && t > f.until) return false;
  }
  if (f.words?.length && !hasProductWord(a, f.words)) return false;
  return !f.text || a.title.toLowerCase().includes(f.text) || (a.titleKo?.toLowerCase().includes(f.text) ?? false);
}

/** 무역 이슈 탭(해외·국내) 위쪽의 품목 거르기 줄. 두 탭이 같은 자리·같은 모양 */
function ProductBar({ filters, value, onChange }: { filters: ProductFilter[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <ProductSelect filters={filters} value={value} onChange={onChange} />
      {value !== ALL && <span className="text-[13px] text-muted">제목에 {value} 이름(한국어·영어)이 들어간 무역 이슈만 보입니다</span>}
    </div>
  );
}

/** 품목 고르기 (무역 이슈 탭). 품목 이름 옆에 HS 코드를 보인다 */
function ProductSelect({ filters, value, onChange }: { filters: ProductFilter[]; value: string; onChange: (v: string) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-muted">
      품목
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-semibold text-ink outline-none focus:border-brand-sky"
      >
        <option value={ALL}>전체 품목</option>
        {filters.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name}
            {p.hs.length ? ` (HS ${p.hs.join("·")})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

/** 검색어나 기간으로 거르고 있는지 (빈 목록 안내 문구를 고를 때 쓴다) */
function isFiltering(f: Filter): boolean {
  return !!f.text || f.since !== null || !!f.until;
}

/** 스크랩한 기사 주소들. 스크랩 표가 준비되지 않았으면 null (스크랩 버튼을 숨긴다) */
const ScrapContext = createContext<Set<string> | null>(null);

/** 서버가 화면을 만든 시각. NewsBoard 가 넣어 준다 (Date.now() 를 그때그때 쓰면 서버·브라우저 화면이 어긋날 수 있다) */
const NowContext = createContext(0);
/** 기사 칸이 두 줄로 놓이는 넓은 칸인지 (NewsCard 의 wide). 쪽 목록(MoreList)이 기사를 두 줄로 놓을 때 쓴다 */
const WideContext = createContext(false);

/** 칸 설명 줄 뒤에 붙는 "새 기사 저장" 시각 (새 기사가 없던 수집은 시각이 바뀌지 않는다) */
function savedNote(result: Outcome<{ savedAt?: string }>): string {
  return result.ok && result.data.savedAt ? ` · 새 기사 저장 ${shortSeoulDateTime(result.data.savedAt)}` : "";
}

/**
 * 기사마다 "거의 같은 기사 묶음" 번호. 데이터가 바뀔 때 NewsBoard 가 한 번만 계산해 넣는다 (registerSimilarGroups).
 * 화면을 그릴 때마다 비슷한 제목을 서로 비교하지 않아도 되게 해서, 기사가 쌓여도 검색칸 입력이 느려지지 않게 한다.
 */
const similarGroup = new WeakMap<NewsArticle, number>();
let similarGroupBase = 0;

/** 출처 하나의 기사 전체에 묶음 번호를 매긴다 (출처끼리 번호가 겹치지 않게 시작 번호를 늘린다) */
function registerSimilarGroups(items: NewsArticle[]) {
  const news = items.filter((a) => a.source !== "gov");
  const ids = similarGroupIds(news);
  news.forEach((a, i) => similarGroup.set(a, similarGroupBase + ids[i]));
  similarGroupBase += news.length;
  // 정부 보도자료는 제목이 비슷해도 다른 자료다 ("11월 수출입 동향"(산업통상부)과 "11월 수출입 현황"(관세청)). 하나씩 따로 둔다
  for (const a of items) if (a.source === "gov") similarGroup.set(a, similarGroupBase++);
}

/**
 * 같은 주소의 기사는 처음 것만 남긴다. (한 기사가 여러 품목·분류에 걸렸거나, DB에 겹쳐 저장된 경우)
 * 다른 날 수집된 거의 같은 제목의 기사도 처음 것 하나만 남긴다 (미리 매긴 묶음 번호로 비교).
 * 목록마다 꼭 거친다. 같은 기사가 두 번 들어가면 화면이 헷갈려, 버튼을 바꿔도 지난 기사가 남는 문제가 생긴다.
 */
function uniqueByUrl(items: NewsArticle[]): NewsArticle[] {
  // 묶음 번호가 없는 기사가 섞였으면(예외적인 경우) 예전처럼 제목을 직접 비교한다
  if (items.some((a) => !similarGroup.has(a))) {
    const seen = new Set<string>();
    return dedupeSimilar(items.filter((a) => (seen.has(a.url) ? false : (seen.add(a.url), true))));
  }
  const seenUrl = new Set<string>();
  const seenGroup = new Set<number>();
  return items.filter((a) => {
    const group = similarGroup.get(a)!;
    if (seenUrl.has(a.url) || seenGroup.has(group)) return false;
    seenUrl.add(a.url);
    seenGroup.add(group);
    return true;
  });
}

export function NewsBoard({
  domestic,
  overseas,
  kotra,
  domesticDays,
  kotraDays,
  status,
  productNames,
  productWords,
  productFilters,
  hiddenCount,
  homeRanking,
  now,
  scraps,
  scrapReady,
}: Props) {
  const scrapLinks = useMemo(() => (scrapReady ? new Set(scraps.map((s) => s.link)) : null), [scraps, scrapReady]);
  // 데이터가 바뀔 때만 "거의 같은 기사" 묶음을 한 번 계산한다 (아래 목록·숫자 계산이 모두 이것을 쓴다)
  useMemo(() => {
    if (domestic.ok) registerSimilarGroups([...domestic.data.issues, ...domestic.data.products].flatMap((g) => g.articles));
    if (overseas.ok) registerSimilarGroups(overseas.data.articles);
    if (kotra.ok) registerSimilarGroups(kotra.data.articles);
  }, [domestic, overseas, kotra]);
  // 첫 화면은 해외 무역 이슈 (2026-12-03: 기사가 가장 많고 수입 업무에 직접 영향. 품목 뉴스는 국내 기사가 적어 비어 보여 3번째로)
  const [tab, setTab] = useState<Tab>("trade");
  const [search, setSearch] = useState("");
  // 무역 이슈 탭(해외·국내)이 함께 쓰는 품목 거르기. 탭을 옮겨도 고른 품목이 유지되고, 탭 옆 숫자에도 반영된다 (2026-12-07)
  const [tradeProduct, setTradeProduct] = useState(ALL);
  const tradeProductWords = productFilters.find((p) => p.name === tradeProduct)?.words;
  const byTradeProduct = (a: NewsArticle) => !tradeProductWords || hasProductWord(a, tradeProductWords);
  const [period, setPeriod] = useState<PeriodKey>("30");
  const days = PERIODS.find((p) => p.key === period)?.days ?? null;
  // 기간 기준 시각은 버튼을 누를 때마다 다시 잡는다. (화면을 오래 열어 둬도 크게 어긋나지 않음)
  // 처음에는 최근 30일 (서버가 화면을 만든 시각 기준이라 서버·브라우저 화면이 같다)
  const [periodStart, setPeriodStart] = useState<number | null>(now - DEFAULT_DAYS * DAY_MS);
  // 직접 설정: 시작·끝 날짜 (서울 날짜 "2026-11-20"). 처음에는 최근 30일 전체
  const todayYmd = formatSeoulDate(new Date(now).toISOString());
  const minYmd = formatSeoulDate(new Date(now - MAX_DAYS * DAY_MS).toISOString());
  const [customFrom, setCustomFrom] = useState(formatSeoulDate(new Date(now - DEFAULT_DAYS * DAY_MS).toISOString()));
  const [customTo, setCustomTo] = useState(todayYmd);
  const custom = period === "custom";
  const q: Filter = custom
    ? { text: search.trim().toLowerCase(), since: seoulDayMs(customFrom), until: seoulDayMs(customTo, true) }
    : {
        text: search.trim().toLowerCase(),
        // 2026-12-06: 버튼 옆에 보이는 시작 날짜의 0시부터 센다. (전에는 지금 시각에서 30일 전부터라,
        // 같은 "11.06 ~ 12.06"인데 직접 설정보다 기사 수가 적게 나왔다)
        since: days === null || periodStart === null ? null : seoulDayMs(formatSeoulDate(new Date(periodStart).toISOString())),
      };
  // 검색칸에 HS 코드를 넣으면 그 품목 이름으로 거른다 (2026-12-07 서울케미칼 미팅)
  const hsHits = productsByHs(search.trim(), productFilters);
  if (hsHits.length) {
    q.text = "";
    q.words = hsHits.flatMap((p) => p.words);
  }
  // 지금 보이는 기간 (언제부터 언제까지인지 버튼 옆에 보인다)
  const rangeFrom = custom ? customFrom : formatSeoulDate(new Date(periodStart ?? now - DEFAULT_DAYS * DAY_MS).toISOString());
  const rangeTo = custom ? customTo : todayYmd;

  // 탭 옆 숫자는 지금 검색어·기간으로 거른 건수 (거르면 숫자도 함께 줄어든다)
  const match = (a: NewsArticle) => matchesSearch(a, q);
  const issueCount = domestic.ok ? uniqueByUrl(domestic.data.issues.flatMap((g) => g.articles).filter((a) => match(a) && byTradeProduct(a))).length : 0;
  // KOTRA 탭 숫자는 회사 관련 기사 수 (2026-12-08 사용자 결정: 30일 104건 중 업무에 도움 되는 기사는 5~8건뿐인데
  // 탭 숫자가 104로 가장 커서, 실제로 읽을 양보다 부풀어 보였다). 접힌 기사는 탭 안 "더 보기"로 그대로 본다.
  // 제목 검색 중에는 접지 않고 다 보여 주므로 검색 결과 전체 수를 센다 (KotraCard 의 canFold 와 같은 기준)
  const kotraAll = kotra.ok ? uniqueByUrl(kotra.data.articles.filter(match)) : [];
  const kotraRelated = kotraAll.filter((a) => isKotraCompanyRelated(a, productWords));
  // 회사 관련 기사가 0건이어도 접어 두므로 0으로 센다 (2026-12-08: 3일로 좁히면 관련 0건이라 전부 펼쳐져 숫자가 오히려 7로 늘었다)
  const kotraCount = q.text ? kotraAll.length : kotraRelated.length;
  const tradeCount =
    (kotra.ok ? uniqueByUrl(kotra.data.articles.filter((a) => isKotraTrade(a) && isKotraTradeRelevant(a, productWords) && match(a) && byTradeProduct(a))).length : 0) +
    (overseas.ok ? uniqueByUrl(overseas.data.articles.filter((a) => isTradeTopic(a) && match(a) && byTradeProduct(a))).length : 0);
  const chinaCount = overseas.ok ? uniqueByUrl(overseas.data.articles.filter((a) => isChinese(a) && match(a))).length : 0;
  // 품목 뉴스: 탭 안의 "전체" 버튼 숫자와 같은 수 (국내 품목 기사 + 해외 품목 기사)
  const productCount =
    (domestic.ok ? uniqueByUrl(domestic.data.products.flatMap((g) => g.articles).filter(match)).length : 0) +
    (overseas.ok ? uniqueByUrl(overseas.data.articles.filter((a) => a.product && !isChinese(a) && match(a))).length : 0);

  return (
    <NowContext value={now}>
    <ScrapContext value={scrapLinks}>
    <CollectionStatusBar status={status} now={now} />
    <Briefing domestic={domestic} overseas={overseas} productWords={productWords} productNames={productNames} ranking={homeRanking} since={now - BRIEF_DAYS * DAY_MS} />
    <section className="rounded-xl border border-line bg-white px-3 py-3 sm:px-5">
      {/* 탭, 검색칸, 지금 수집 */}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {/* 탭은 첫 줄 전체, 검색·기간·지금 수집은 둘째 줄 (2026-12-03: 한 줄에 몰려 꺾이지 않게).
            수집 상태는 탭 줄 오른쪽 끝에 작게 둔다 (2026-12-04: 따로 한 줄을 차지하지 않게, 한 화면에 뉴스가 다 보이도록) */}
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
        <div role="tablist" aria-label="뉴스 종류" className="flex flex-wrap gap-1.5">
          <TabButton active={tab === "trade"} onClick={() => setTab("trade")}>
            해외 무역 이슈 <span className="ml-1 opacity-70">{tradeCount}</span>
          </TabButton>
          <TabButton active={tab === "issues"} onClick={() => setTab("issues")}>
            국내 무역 이슈 <span className="ml-1 opacity-70">{issueCount}</span>
          </TabButton>
          <TabButton active={tab === "products"} onClick={() => setTab("products")}>
            품목 뉴스 <span className="ml-1 opacity-70">{productCount}</span>
          </TabButton>
          {/* KOTRA 는 꺼 둘 수 있다 (_lib/keywords.ts 의 KOTRA_ENABLED, 이용허락범위 확인 전까지 꺼 둠) */}
          {KOTRA_ENABLED && (
            <TabButton active={tab === "kotra"} onClick={() => setTab("kotra")}>
              KOTRA 소식 <span className="ml-1 opacity-70">{kotraCount}</span>
            </TabButton>
          )}
          <TabButton active={tab === "china"} onClick={() => setTab("china")}>
            중국 원문 뉴스 <span className="ml-1 opacity-70">{chinaCount}</span>
          </TabButton>
          {scrapReady && (
            <TabButton active={tab === "scrap"} onClick={() => setTab("scrap")}>
              스크랩 <span className="ml-1 opacity-70">{scraps.length}</span>
            </TabButton>
          )}
          {/* 뉴스에게 묻기는 꺼 둘 수 있다 (_lib/chat.ts 의 NEWS_CHAT_ENABLED) */}
          {NEWS_CHAT_ENABLED && (
            <TabButton active={tab === "chat"} onClick={() => setTab("chat")}>
              뉴스에게 묻기 <span className="ml-1 rounded bg-brand-sky px-1 py-px text-[11px] text-white">AI</span>
            </TabButton>
          )}
        </div>
        {tab !== "chat" && tab !== "scrap" && (
          <span className="ml-auto">
            <CollectionStatusInline status={status} />
          </span>
        )}
        </div>
        {/* 검색칸·기간은 기사 목록 탭에서만 쓴다 */}
        {tab !== "chat" && (
          <>
        <label className="relative w-full max-w-[300px] min-w-[200px] flex-1">
          <span className="sr-only">기사 검색</span>
          <SearchIcon />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="제목 검색 (예: 요소, 관세, HS 2815)"
            className="w-full rounded-lg border border-line bg-canvas py-2 pr-3 pl-9 text-[14.5px] outline-none placeholder:text-faint focus:border-brand-sky focus:bg-white"
          />
        </label>
        {/* HS 코드로 찾을 때 어느 품목으로 거르는지 보인다 (2026-12-07 직원 입장 점검) */}
        {hsHits.length > 0 && (
          <span className="text-[13px] font-semibold text-brand-sky">
            HS {search.trim()} = {hsHits.map((p) => p.name).join(", ")} 기사
          </span>
        )}
        {/* 스크랩은 기간과 상관없이 모아 두는 곳이라 기간 버튼을 두지 않는다 (제목 검색만) */}
        {tab !== "scrap" && (
        <div role="group" aria-label="기간" className="flex flex-wrap items-center gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={period === p.key}
              onClick={() => {
                setPeriod(p.key);
                setPeriodStart(p.days === null ? null : Date.now() - p.days * DAY_MS);
              }}
              className={`cursor-pointer rounded-lg border px-2.5 py-2 text-[13.5px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
                period === p.key ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:text-brand-navy"
              }`}
            >
              {p.label}
            </button>
          ))}
          {custom ? (
            <span className="flex items-center gap-1 text-[13.5px] text-muted">
              <input
                type="date"
                aria-label="시작 날짜"
                value={customFrom}
                min={minYmd}
                max={customTo}
                onChange={(e) => setCustomFrom(e.target.value || minYmd)}
                className="rounded-lg border border-line bg-white px-2 py-1.5 text-[13.5px] text-ink"
              />
              ~
              <input
                type="date"
                aria-label="끝 날짜"
                value={customTo}
                min={customFrom}
                max={todayYmd}
                onChange={(e) => setCustomTo(e.target.value || todayYmd)}
                className="rounded-lg border border-line bg-white px-2 py-1.5 text-[13.5px] text-ink"
              />
            </span>
          ) : (
            <span className="ml-1 text-[13px] whitespace-nowrap text-muted">
              {rangeFrom.slice(5).replace("-", ".")} ~ {rangeTo.slice(5).replace("-", ".")}
            </span>
          )}
        </div>
        )}
          </>
        )}
        {/* 대화창 탭에서는 검색칸이 없으므로 "지금 수집"을 오른쪽 끝으로 */}
        <div className={tab === "chat" ? "ml-auto" : "contents"}>
          <CollectButton status={status} />
        </div>
      </div>

      {tab === "products" && (
        <ProductsView
          domestic={domestic}
          overseas={overseas}
          q={q}
          days={domesticDays}
          productNames={productNames}
          onShowIssues={() => setTab("issues")}
        />
      )}
      {tab === "issues" && <IssuesCard result={domestic} q={q} days={domesticDays} productFilters={productFilters} product={tradeProduct} onProduct={setTradeProduct} />}
      {tab === "trade" && (
        <TradeView kotra={kotra} overseas={overseas} q={q} days={kotraDays} productWords={productWords} productFilters={productFilters} product={tradeProduct} onProduct={setTradeProduct} />
      )}
      {tab === "china" && <ChinaCard result={overseas} q={q} productNames={productNames} />}
      {KOTRA_ENABLED && tab === "kotra" && <KotraCard result={kotra} q={q} days={kotraDays} productWords={productWords} />}
      {scrapReady && tab === "scrap" && <ScrapView scraps={scraps} text={q.text} />}
      {/* 대화창은 다른 탭을 보고 와도 대화가 남도록 늘 그려 두고 감추기만 한다 */}
      {NEWS_CHAT_ENABLED && (
        <div hidden={tab !== "chat"}>
          <NewsChat />
        </div>
      )}
      {tab !== "chat" && tab !== "scrap" && hiddenCount > 0 && (
        <p className="mt-3 text-right text-[13px] text-faint">
          숨긴 기사 {hiddenCount}건은 보이지 않습니다 ·{" "}
          <a href="/news/settings#hidden" className="underline hover:text-brand-sky">
            숨긴 기사 보기
          </a>
        </p>
      )}
      {tab !== "chat" && <SourcesFooter />}
    </section>
    </ScrapContext>
    </NowContext>
  );
}

// ───────── 지금 수집 버튼 ─────────

/** 누르면 서버에서 세 출처를 수집·저장·번역한 뒤 화면을 새로 그린다. 1~2분쯤 걸린다. */
/** NewsData 를 "지금 수집"으로 다시 받을 수 있는 시각 (마지막 정상 수집 + 6시간). 지금 받을 수 있으면 null */
function nextNewsDataAt(status: CollectionStatus[], now: number): number | null {
  const s = status.find((x) => x.source === "newsdata");
  const last = s?.state === "ok" || s?.state === "partial" ? (s.lastSuccessAt ?? s.at) : s?.lastSuccessAt;
  if (!last) return null;
  const next = new Date(last).getTime() + 6 * 60 * 60 * 1000;
  return next > now ? next : null;
}

function CollectButton({ status }: { status: CollectionStatus[] }) {
  const now = useContext(NowContext);
  // 2026-12-03 팀 의견: 지금 수집으로 무엇을 받을 수 있는지 보이게. NewsData(국내·해외·중국 기사)는 6시간마다만 받는다
  const nextAt = nextNewsDataAt(status, now);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CollectNowResult | null>(null);

  function onClick() {
    setResult(null);
    startTransition(async () => {
      try {
        const r = await collectNewsNow();
        setResult(r);
        router.refresh();
      } catch {
        // 인터넷이 끊기거나 서버가 다시 시작되면 결과만 못 받고, 수집은 서버에서 끝났을 수 있다.
        // 그래서 "다시 누르라"(10분 안에는 막힘) 대신 새 화면과 수집 상태를 확인하게 안내하고, 화면을 한 번 새로 읽는다.
        setResult({
          ok: false,
          message:
            "수집 결과를 받지 못했습니다(인터넷 연결이 끊겼거나 서버가 응답하지 않음). 수집은 서버에서 끝났을 수 있으니, 1~2분 뒤 화면을 새로고침해 \"수집 상태\"를 확인해 주세요.",
        });
        router.refresh();
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand-navy bg-white px-3.5 py-2 text-[14px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky disabled:cursor-wait disabled:opacity-60 disabled:hover:bg-white disabled:hover:text-brand-navy"
      >
        <RefreshIcon spinning={pending} />
        {pending ? "수집 중… (1~2분)" : "지금 수집"}
      </button>
      {nextAt && !pending && (
        <span
          className="text-[12.5px] whitespace-nowrap text-muted"
          title="NewsData(국내·해외·중국 기사)는 무료 사용량 때문에 6시간마다 받습니다. 그 전에 누르면 정부 보도자료·KOTRA·경제지만 받습니다."
        >
          {formatSeoulDateTime(new Date(nextAt).toISOString()).slice(11)}부터 전체 기사 다시 받기 가능
        </span>
      )}
      {result && (
        <p
          role="status"
          className={`w-full rounded-md px-3 py-2 text-[13.5px] ${
            result.ok ? "bg-[#eaf5ee] text-[#1f7a43]" : "bg-[#fff7e0] text-[#7a5200]"
          }`}
        >
          {result.message}
        </p>
      )}
    </>
  );
}

// ───────── 품목 뉴스 (국내 네이버 | 해외 NewsData) ─────────

/**
 * 위쪽 품목 버튼으로 고른 품목의 국내·해외 뉴스를 나란히 보여 준다.
 * 국내(네이버)와 해외는 서로 다른 칸에 두고 섞지 않는다.
 */
function ProductsView({
  domestic,
  overseas,
  q,
  days,
  productNames,
  onShowIssues,
}: {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  q: Filter;
  days: number;
  productNames: string[];
  /** "국내 무역 이슈" 탭으로 옮기기 (국내 품목 기사가 적을 때 안내 버튼) */
  onShowIssues: () => void;
}) {
  const [product, setProduct] = useState(ALL);

  // 국내: 품목 순서대로, 각 품목 안에서는 네이버가 준 순서대로
  const domesticAll = useMemo(() => (domestic.ok ? domestic.data.products.flatMap((g) => g.articles) : []), [domestic]);
  const domesticSearched = domesticAll.filter((a) => matchesSearch(a, q));
  // 해외: 품목 검색으로 찾은 기사만. (무역 이슈 주제로 찾은 기사는 "해외 무역 이슈" 탭에 보인다)
  const overseasSearched = overseas.ok
    ? overseas.data.articles.filter((a) => a.product && !isChinese(a) && matchesSearch(a, q))
    : [];

  // 품목 버튼의 숫자 = 국내 + 해외 기사 수.
  // 기사가 0건인 품목은 버튼을 숨기고, 기사가 들어오면 다시 보인다. (지금 고른 품목은 0건이어도 남겨 둔다)
  const chips: [string, number][] = productNames.map((name): [string, number] => [
    name,
    uniqueByUrl(domesticSearched.filter((a) => a.category === name)).length +
      uniqueByUrl(overseasSearched.filter((a) => a.product === name)).length,
  ]).filter(([name, n]) => n > 0 || name === product);
  const hiddenCount = productNames.length - chips.length;
  const total = uniqueByUrl(domesticSearched).length + uniqueByUrl(overseasSearched).length;

  const domesticShown =
    uniqueByUrl(product === ALL ? domesticSearched : domesticSearched.filter((a) => a.category === product));
  const overseasShown =
    uniqueByUrl(product === ALL ? overseasSearched : overseasSearched.filter((a) => a.product === product));
  const suffix = product === ALL ? "" : ` · ${product}`;
  // 국내 품목 기사가 한 쪽(4건)보다 적으면 칸 아래 빈 곳에 안내와 "국내 무역 이슈" 바로가기를 둔다
  // (검색 중에는 숫자가 검색 결과라 안내 대신 "검색 결과 없음"만 보인다)
  const fewDomestic = domestic.ok && !q.text && domesticShown.length < PAGE_SIZE;

  return (
    <>
      {/* 2026-12-06: 이름·버튼·"기사가 없는 품목"을 한 줄에 둬서 화면 높이를 줄인다. 품목 목록은 누르면 위에 겹쳐 뜬다 */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line-soft bg-canvas px-3 py-2">
        <p className="shrink-0 text-[13.5px] font-bold text-ink">품목</p>
        <div className="min-w-0 flex-1">
          <ChipRow chips={chips} total={total} value={product} onChange={setProduct} />
        </div>
        {hiddenCount > 0 && (
          <details className="relative shrink-0 text-[13px] text-muted">
            <summary className="cursor-pointer select-none hover:text-brand-navy">
              기사가 없는 품목 {hiddenCount}개
            </summary>
            <p className="absolute right-0 z-20 mt-1.5 w-[min(440px,80vw)] rounded-lg border border-line bg-white p-3 leading-[1.6] text-ink shadow-lg">
              {productNames.filter((name) => !chips.some(([c]) => c === name)).join(", ")}
            </p>
          </details>
        )}
      </div>
      {/* 국내·해외를 나란히 둔다 (주요 소식·해외 무역 이슈와 같은 좌우 배치).
          2026-12-06: 제목에 품목 이름이 든 국내 기사는 30일에 몇 건뿐이라 국내 칸 아래가 하얗게 비었다.
          → 품목 뉴스 칸에는 품목 기사만 둔다(다른 국내 기사로 채우지 않음, 사용자 의견). 대신 빈 곳 가운데에
            "국내 품목 기사는 몇 건뿐" 안내와 "국내 무역 이슈 보기" 버튼을 둔다(DomesticFewNote).
          나란한 두 칸은 머리·분류 버튼·목록·아래 안내를 같은 줄(subgrid)에 놓는다 (2026-12-04) */}
      <div className="grid items-stretch gap-4 lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr_auto] lg:gap-y-0">
        <NewsCard
          tag="국내"
          tagClass="bg-brand-sky-pale text-brand-sky"
          title={`국내 뉴스${suffix}`}
          even
          sub={`최근 ${days}일${savedNote(domestic)}`}
          mode={domestic.ok ? domestic.data.mode : undefined}
          count={domestic.ok ? domesticShown.length : undefined}
          footer={domesticFooter}
        >
          {!domestic.ok ? (
            <ErrorNote message={domestic.error} />
          ) : (
            <>
              {domesticShown.length === 0 && !fewDomestic ? (
                <li className="py-3 text-center text-[14px] text-muted">
                  {q.text ? `‘${q.text}’ 국내 품목 기사가 없습니다.` : `선택한 기간에 국내 ${product === ALL ? "품목" : product} 기사가 없습니다.`}
                </li>
              ) : domesticShown.length > 0 ? (
                <MoreList items={domesticShown} render={(a) => <NaverItem key={a.url} a={a} showTag={product === ALL} />} />
              ) : null}
              {/* 남는 빈 곳 가운데에 안내 (칸 목록 영역이 flex-1 이라 이 줄이 남은 높이를 차지한다) */}
              {fewDomestic && <DomesticFewNote count={domesticShown.length} days={days} product={product === ALL ? null : product} onShowIssues={onShowIssues} />}
            </>
          )}
        </NewsCard>

        <NewsCard
          tag="해외"
          tagClass="bg-[#fff1e6] text-[#b4530f]"
          title={`해외 뉴스${suffix}`}
          even
          sub={`최근 ${KOTRA_DAYS_LABEL}일 · 한국어 번역 제목 · 아래 작은 글씨가 영어 원문${savedNote(overseas)}`}
          mode={overseas.ok ? overseas.data.mode : undefined}
          count={overseas.ok ? overseasShown.length : undefined}
          footer={
            <a href="https://newsdata.io" target="_blank" rel="noopener noreferrer" className="hover:text-brand-sky hover:underline">
              Powered by NewsData.io API
            </a>
          }
        >
          {!overseas.ok ? (
            <ErrorNote message={overseas.error} />
          ) : overseasShown.length === 0 ? (
            <EmptyNote text={q.text} what={`해외 ${product === ALL ? "품목" : product} 기사가`} />
          ) : (
            <MoreList items={overseasShown} render={(a) => (
              <ArticleItem
                key={a.url}
                source={a.source}
                article={a}
                href={a.url}
                title={a.titleKo ?? a.title}
                original={a.titleKo ? a.title : undefined}
                tags={
                  <>
                    {product === ALL && a.product && <Tag>{a.product}</Tag>}
                  </>
                }
                meta={`${pressText(a)} · ${articleWhen(a)}`}
              />
            )} />
          )}
        </NewsCard>
      </div>
    </>
  );
}

/**
 * 국내 기사 한 건 (예전 네이버 기사 모양 그대로): 제목·언론사·날짜·원문 링크만 보여 준다. 번역·요약·중요도 표시는 붙이지 않는다.
 * showTag 이면 어느 품목·분류에서 찾았는지 작은 꼬리표를 단다.
 */
function NaverItem({ a, showTag }: { a: NewsArticle; showTag: boolean }) {
  return (
    <ArticleItem
      source="naver"
      // 스크랩은 네이버가 아닌 국내 기사(NewsData 한국어·finlight·정부 보도자료)만 (네이버는 약관상 스크랩 안 함)
      article={a.source === "naver" ? undefined : a}
      href={a.url}
      title={a.title}
      tags={
        a.source === "gov" ? (
          <>
            {/* 부처 이름은 제목 아래 "관세청 · 날짜"에 이미 있어 표시 옆에는 다시 쓰지 않는다 (2026-12-04) */}
            <GovBadge />
          </>
        ) : showTag && a.category ? (
          <Tag>{a.category}</Tag>
        ) : null
      }
      // 정부 보도자료는 날짜만 보인다 (산업통상부는 시각 없이 날짜만 준다)
      meta={`${pressText(a)} · ${articleWhen(a)}`}
    />
  );
}

// ───────── 국내 무역 이슈 (NewsData 한국어 기사 + 정부 보도자료) ─────────

function IssuesCard({
  result,
  q,
  days,
  productFilters,
  product,
  onProduct: setProduct,
}: {
  result: Outcome<DomesticResult>;
  q: Filter;
  days: number;
  productFilters: ProductFilter[];
  product: string;
  onProduct: (v: string) => void;
}) {
  const [category, setCategory] = useState(ALL);
  const productWordsOf = productFilters.find((p) => p.name === product)?.words;

  const all = useMemo(() => (result.ok ? result.data.issues.flatMap((g) => g.articles) : []), [result]);
  const searched = all.filter((a) => matchesSearch(a, q) && (!productWordsOf || hasProductWord(a, productWordsOf)));
  const chips: [string, number][] = result.ok
    ? result.data.issues.map((g) => [g.label, uniqueByUrl(searched.filter((a) => a.category === g.label)).length])
    : [];
  const shown = uniqueByUrl(category === ALL ? searched : searched.filter((a) => a.category === category));

  return (
    <>
    {/* 품목 거르기는 해외 무역 이슈 탭과 같은 자리(칸 위)에 둔다 */}
    <ProductBar filters={productFilters} value={product} onChange={setProduct} />
    <NewsCard
      tag="국내"
      tagClass="bg-brand-sky-pale text-brand-sky"
      title="국내 무역 이슈"
      sub={`최근 ${days}일 · ${result.ok ? result.data.issues.map((g) => g.label).join(" / ") : ""}${savedNote(result)}`}
      mode={result.ok ? result.data.mode : undefined}
      count={result.ok ? shown.length : undefined}
      chips={<ChipRow chips={chips} total={uniqueByUrl(searched).length} value={category} onChange={setCategory} />}
      footer={domesticFooter}
      wide
    >
      {!result.ok ? (
        <ErrorNote message={result.error} />
      ) : shown.length === 0 ? (
        <EmptyNote
          text={q.text}
          what={`${product === ALL ? "" : `${product} 관련 `}${category === ALL ? "국내 무역 이슈" : category} 기사가`}
          hint={product === ALL ? undefined : "위 '품목'을 '전체 품목'으로 바꾸면 다른 소식도 볼 수 있습니다."}
        />
      ) : (
        <MoreList items={shown} pageSize={WIDE_PAGE_SIZE} render={(a) => <NaverItem key={a.url} a={a} showTag={category === ALL} />} />
      )}
    </NewsCard>
    </>
  );
}

// ───────── 해외 무역 이슈 (KOTRA | 해외 뉴스) ─────────

/** KOTRA 해외시장뉴스 중 무역 이슈(통상·규제, 경제·무역)인지 */
/** 중국 원문 뉴스(NewsData 중국어 기사)인지. "중국 원문 뉴스" 탭에만 보인다. */
function isChinese(a: NewsArticle): boolean {
  return a.source === "newsdata" && a.topic === ZH_TOPIC;
}

/** 해외 뉴스 중 무역 이슈 주제(수출 통제 등)로 찾은 기사인지 (중국 원문 뉴스는 빼고) */
function isTradeTopic(a: NewsArticle): boolean {
  return !!a.topic && a.topic !== ZH_TOPIC;
}

function isKotraTrade(a: NewsArticle): boolean {
  return !!a.topic && KOTRA_TRADE_INFO_TYPES.includes(a.topic);
}

/**
 * 해외에서 먼저 생기는 무역 이슈를 모아 본다. 두 출처는 섞지 않고 칸을 나눈다.
 *   - 왼쪽: KOTRA 해외시장뉴스 중 "통상·규제", "경제·무역" 기사 (한국어)
 *   - 오른쪽: 해외 뉴스 주제 검색 (수출 통제, 반덤핑·관세, 해상 물류). 한국어 번역 제목
 */
/** KOTRA 무역 이슈 중 해외 무역 이슈 칸에 남길 무역 조치 말 */
const KOTRA_TRADE_MEASURE_WORDS = ["관세", "반덤핑", "덤핑", "수출통제", "수출 통제", "수입규제", "수입 규제", "통관", "물류비", "운송비", "화물", "세이프가드"];

/**
 * 무역 조치 기사라도 회사와 먼 산업만 다루면 KOTRA 칸에 올리지 않는다 (거래국 무역 규칙과 같은 기준, 2026-12-07).
 * 예: "미 첨단 반도체 수출통제 강화", "美 자동차부품 수출 관세 리스크". 회사 품목·화학 관련 말이 있으면 남긴다.
 */
const KOTRA_TRADE_OTHER_INDUSTRY = ["반도체", "자동차", "드론", "AI ", "인공지능", "배터리", "전기차", "철강", "스마트폰"];

/** 해외 무역 이슈의 KOTRA 칸에 보일 기사인지: 회사 품목·화학 관련이거나, 다른 산업만 다루지 않는 무역 조치 기사 */
function isKotraTradeRelevant(a: NewsArticle, productWords: string[]): boolean {
  if (isRelated(a, productWords)) return true;
  if (KOTRA_TRADE_OTHER_INDUSTRY.some((w) => a.title.includes(w))) return false;
  return KOTRA_TRADE_MEASURE_WORDS.some((w) => a.title.includes(w));
}

function TradeView({
  kotra,
  overseas,
  q,
  days,
  productWords,
  productFilters,
  product,
  onProduct: setProduct,
}: {
  kotra: Outcome<ArticleListResult>;
  overseas: Outcome<ArticleListResult>;
  q: Filter;
  days: number;
  productWords: string[];
  productFilters: ProductFilter[];
  product: string;
  onProduct: (v: string) => void;
}) {
  const [kotraType, setKotraType] = useState(ALL);
  const [topic, setTopic] = useState(ALL);
  // 품목 거르기 (2026-12-07 서울케미칼 미팅: 해외 무역 이슈를 회사 품목·HS 코드로 걸러 보고 싶다)
  const productWordsOf = productFilters.find((p) => p.name === product)?.words;
  const byProduct = (a: NewsArticle) => !productWordsOf || hasProductWord(a, productWordsOf);

  // KOTRA 칸은 화학·품목 관련이거나 관세·수출 통제·통관 같은 무역 조치 기사만 (2026-12-03: 치약·완구 기준 등은 KOTRA 소식 탭에서 본다)
  const kotraSearched = kotra.ok
    ? kotra.data.articles.filter((a) => isKotraTrade(a) && isKotraTradeRelevant(a, productWords) && matchesSearch(a, q) && byProduct(a))
    : [];
  const kotraChips: [string, number][] = KOTRA_TRADE_INFO_TYPES.map((t) => [
    t,
    uniqueByUrl(kotraSearched.filter((a) => a.topic === t)).length,
  ]);
  const kotraShown = uniqueByUrl(kotraType === ALL ? kotraSearched : kotraSearched.filter((a) => a.topic === kotraType));

  const overseasSearched = overseas.ok ? overseas.data.articles.filter((a) => isTradeTopic(a) && matchesSearch(a, q) && byProduct(a)) : [];
  // 맨 앞에 "해외 정부 발표"(미국 관보·USTR·EU), 그 뒤에 해외 뉴스 주제
  const topicChips: [string, number][] = [FOREIGN_GOV_TOPIC, ...OVERSEAS_TRADE_TOPICS.map((t) => t.label)].map((label) => [
    label,
    uniqueByUrl(overseasSearched.filter((a) => a.topic === label)).length,
  ]);
  const overseasShown = uniqueByUrl(topic === ALL ? overseasSearched : overseasSearched.filter((a) => a.topic === topic));

  return (
    <>
    <ProductBar filters={productFilters} value={product} onChange={setProduct} />
    {/* KOTRA 를 꺼 두면 해외 뉴스 칸 하나만 넓게 보인다 */}
    <div className={`grid items-stretch gap-4 ${KOTRA_ENABLED ? "lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr_auto] lg:gap-y-0" : ""}`}>
      {KOTRA_ENABLED && (
      <NewsCard
        tag="KOTRA"
        tagClass="bg-[#eaf5ee] text-[#1f7a43]"
        title="KOTRA 통상·규제 소식"
        even
        sub={`KOTRA 소식 중 "통상·규제", "경제·무역" 기사만 모았습니다 (전체는 KOTRA 소식 탭) · 최근 ${days}일 · ${KOTRA_COUNTRIES.join("·")}${savedNote(kotra)}`}
        mode={kotra.ok ? kotra.data.mode : undefined}
        count={kotra.ok ? kotraShown.length : undefined}
        chips={<ChipRow oneLine chips={kotraChips} total={uniqueByUrl(kotraSearched).length} value={kotraType} onChange={setKotraType} />}
        footer="출처: KOTRA 해외시장뉴스"
      >
        {!kotra.ok ? (
          <ErrorNote message={kotra.error} />
        ) : kotraShown.length === 0 ? (
          <EmptyNote
            text={q.text}
            what={`${product === ALL ? "" : `${product} 관련 `}KOTRA ${kotraType === ALL ? "통상·규제" : kotraType} 소식이`}
            hint={product === ALL ? undefined : "위 '품목'을 '전체 품목'으로 바꾸면 다른 소식도 볼 수 있습니다."}
          />
        ) : (
          <MoreList items={kotraShown} render={(a) => (
            <ArticleItem
              key={a.url}
              source={a.source}
              article={a}
              href={a.url}
              title={a.title}
              tags={
                <>
                  <Tag>{a.country}</Tag>
                  {kotraType === ALL && a.topic && <Tag>{a.topic}</Tag>}
                </>
              }
              meta={`${pressText(a)} · ${shortSeoulDate(a.publishedAt)}`}
            />
          )} />
        )}
      </NewsCard>
      )}

      <NewsCard
        tag="해외"
        tagClass="bg-[#fff1e6] text-[#b4530f]"
        title="해외 무역 이슈"
        even={KOTRA_ENABLED}
        sub={`최근 ${KOTRA_DAYS_LABEL}일 · ${[FOREIGN_GOV_TOPIC, ...OVERSEAS_TRADE_TOPICS.map((t) => t.label)].join(" · ")} · 한국어 번역 제목${savedNote(overseas)}`}
        mode={overseas.ok ? overseas.data.mode : undefined}
        count={overseas.ok ? overseasShown.length : undefined}
        chips={<ChipRow oneLine chips={topicChips} total={uniqueByUrl(overseasSearched).length} value={topic} onChange={setTopic} />}
        footer={<NewsDataCredit />}
      >
        {!overseas.ok ? (
          <ErrorNote message={overseas.error} />
        ) : overseasShown.length === 0 ? (
          <EmptyNote
            text={q.text}
            what={`${product === ALL ? "" : `${product} 관련 `}${topic === ALL ? "해외 무역 이슈" : CHIP_SHORT[topic] ?? topic} 기사가`}
            hint={product === ALL ? undefined : "위 '품목'을 '전체 품목'으로 바꾸면 다른 소식도 볼 수 있습니다."}
          />
        ) : (
          <MoreList items={overseasShown} render={(a) => (
            <ArticleItem
              key={a.url}
              source={a.source}
              article={a}
              href={a.url}
              title={a.titleKo ?? a.title}
              original={a.titleKo ? a.title : undefined}
              tags={
                <>
                  {a.source === "gov" ? (
                    <>
                      <GovBadge label={`${a.country ?? ""} 정부 발표`.trim()} />
                    </>
                  ) : (
                    topic === ALL && a.topic && <Tag>{a.topic}</Tag>
                  )}
                </>
              }
              meta={`${pressText(a)} · ${articleWhen(a)}`}
            />
          )} />
        )}
      </NewsCard>
    </div>
    </>
  );
}

// ───────── KOTRA 소식 ─────────

// ───────── 중국 원문 뉴스 (NewsData 중국어 기사) ─────────

/**
 * 중국 언론의 중국어 원문 기사. 품목 중국어 이름(尿素·烧碱·纯碱 등)이 제목에 있는 기사만 모은다.
 * 한국어 번역 제목을 크게 위에, 중국어 원문 제목을 아래에 보여 준다. 품목 버튼으로 거른다.
 */
/** 중국 원문 뉴스에서 품목이 정해지지 않은 업계 기사 묶음 이름 */
const CHINA_GENERAL = "업계 일반";

function ChinaCard({ result, q, productNames }: { result: Outcome<ArticleListResult>; q: Filter; productNames: string[] }) {
  const [product, setProduct] = useState(ALL);
  const searched = result.ok ? result.data.articles.filter((a) => isChinese(a) && matchesSearch(a, q)) : [];
  // 품목 버튼: 기사가 있는 품목만 (품목·키워드 화면의 순서대로).
  // 품목이 정해지지 않은 업계 기사(인광석·복합비료 시장 등)는 맨 뒤 "업계 일반"으로 모은다
  // (2026-12-07 직원 입장 점검: 버튼 숫자를 더해도 "전체"와 맞지 않아 몇 건이 어디 있는지 몰랐다)
  const ofChip = (a: NewsArticle, name: string) => (name === CHINA_GENERAL ? !a.product || !productNames.includes(a.product) : a.product === name);
  const chips: [string, number][] = [...productNames, CHINA_GENERAL]
    .map((name): [string, number] => [name, uniqueByUrl(searched.filter((a) => ofChip(a, name))).length])
    .filter(([name, n]) => n > 0 || name === product);
  const shown = uniqueByUrl(product === ALL ? searched : searched.filter((a) => ofChip(a, product)));

  return (
    <NewsCard
      tag="중국"
      tagClass="bg-[#fdeeee] text-[#c62828]"
      title="중국 원문 뉴스"
      sub={`최근 ${KOTRA_DAYS_LABEL}일 · 중국 언론의 중국어 원문 기사 · 위 큰 글씨가 한국어 번역 제목, 아래가 중국어 원문${savedNote(result)}`}
      mode={result.ok ? result.data.mode : undefined}
      count={result.ok ? shown.length : undefined}
      chips={<ChipRow chips={chips} total={uniqueByUrl(searched).length} value={product} onChange={setProduct} />}
      footer={
        <a href="https://newsdata.io" target="_blank" rel="noopener noreferrer" className="hover:text-brand-sky hover:underline">
          Powered by NewsData.io API (중국어 기사)
        </a>
      }
      wide
    >
      {!result.ok ? (
        <ErrorNote message={result.error} />
      ) : shown.length === 0 ? (
        <EmptyNote text={q.text} what={`중국 원문 ${product === ALL ? "" : `${product} `}기사가`} />
      ) : (
        <MoreList items={shown} pageSize={WIDE_PAGE_SIZE} render={(a) => (
          <ArticleItem
            key={a.url}
            source={a.source}
            article={a}
            href={a.url}
            title={a.titleKo ?? a.title}
            original={a.titleKo ? a.title : undefined}
            keepOriginal
            tags={
              <>
                {/* "중국어 원문" 꼬리표는 탭 이름과 같은 말이라 기사마다 붙이지 않는다 (2026-12-04) */}
                {product === ALL && a.product && <Tag>{a.product}</Tag>}
              </>
            }
            meta={`${pressText(a)} · ${articleWhen(a)}`}
          />
        )} />
      )}
    </NewsCard>
  );
}

/** KOTRA 소식에서 "회사 관련"으로 위에 보여 줄 기사: 제목에 회사 품목·관련 말이 있거나 KOTRA 산업 분류가 화학. 탭 숫자도 이 기준 */
function isKotraCompanyRelated(a: NewsArticle, productWords: string[]): boolean {
  return isRelated(a, productWords) || (a.industry?.includes("화학") ?? false);
}

/** KOTRA 소식의 4개 나라 밖 기사 묶음 이름 */
const OTHER_COUNTRIES = "그 밖의 나라";

function KotraCard({
  result,
  q,
  days,
  productWords,
}: {
  result: Outcome<ArticleListResult>;
  q: Filter;
  days: number;
  productWords: string[];
}) {
  const [country, setCountry] = useState(ALL);
  const [chemicalOnly, setChemicalOnly] = useState(false);
  const [showUnrelated, setShowUnrelated] = useState(false);

  const searched = result.ok
    ? result.data.articles.filter((a) => matchesSearch(a, q) && (!chemicalOnly || (a.industry?.includes("화학") ?? false)))
    : [];
  // 나라 버튼은 늘 중국 → 인도 → 베트남 → 미국 순서로 보인다.
  // 품목 이름 검색으로 들어온 다른 나라 기사(예: 알제리 요소비료)는 "그 밖의 나라"로 묶는다.
  const isOther = (a: NewsArticle) => !KOTRA_COUNTRIES.includes(a.country ?? "");
  const inCountry = (a: NewsArticle) => (country === OTHER_COUNTRIES ? isOther(a) : a.country === country);
  // 회사 품목·화학 관련 기사를 위로 올린다. 같은 무리 안에서는 원래 순서(최신순)를 지킨다.
  const related = (a: NewsArticle) => isKotraCompanyRelated(a, productWords);
  // 버튼 숫자는 지금 보이는 기사 기준 (2026-12-08 사용자 의견: 탭은 "5"인데 버튼은 "전체 104·중국 45"라 이상했다).
  // 관련이 적은 기사가 접혀 있으면 회사 관련 기사만 세고, "더 보기"로 펼치면 전체를 센다. 접는 조건은 아래 canFold 와 같다
  const folded = !showUnrelated && !q.text && !chemicalOnly && searched.some((a) => !related(a));
  const pool = folded ? searched.filter(related) : searched;
  // 버튼 숫자는 목록과 같게 같은 기사를 하나로 센다
  const otherCount = uniqueByUrl(searched.filter(isOther)).length;
  const otherShown = uniqueByUrl(pool.filter(isOther)).length;
  const chips: [string, number][] = [
    ...KOTRA_COUNTRIES.map((c): [string, number] => [c, uniqueByUrl(pool.filter((a) => a.country === c)).length]),
    ...(otherShown > 0 ? [[OTHER_COUNTRIES, otherShown] as [string, number]] : []),
  ];
  // "그 밖의 나라"를 고른 뒤 새 수집으로 그 기사가 없어지면 버튼이 사라지므로 전체로 돌린다
  const selected = country === OTHER_COUNTRIES && otherCount === 0 ? ALL : country;
  // 순서: 초록 "회사 관련"(제목에 회사 품목) → 산업 분류만 화학 → 나머지 (2026-12-05: 회사 관련 기사가 화학 일반 기사 아래 묻히지 않게)
  const rank = (a: NewsArticle) => (isRelated(a, productWords) ? 0 : related(a) ? 1 : 2);
  const shown = uniqueByUrl(selected === ALL ? searched : searched.filter(inCountry)).sort((a, b) => rank(a) - rank(b));
  // 회사와 관련이 적은 기사(K-뷰티, 치약 표시 기준 등)는 접어 두고 버튼으로 펼친다.
  // 관련 기사가 하나도 없거나, 검색·화학 관련만으로 이미 좁혔으면 접지 않는다.
  const relatedCount = shown.filter(related).length;
  const unrelatedCount = shown.length - relatedCount;
  // 제목 검색 중일 때만 접지 않는다. (2026-12-04 고침: 예전엔 기간 버튼(최근 30일 등)도 "거르는 중"으로 쳐서,
  // 기간이 늘 정해져 있는 화면에서는 한 번도 접히지 않고 관련 없는 기사까지 91건이 다 보였다)
  // 회사 관련 기사가 하나도 없어도 접는다. 그때는 "회사 관련 기사가 없습니다" 안내와 "더 보기"만 보인다 (2026-12-08)
  const canFold = unrelatedCount > 0 && !q.text && !chemicalOnly;
  const visible = canFold && !showUnrelated ? shown.filter(related) : shown;

  return (
    <NewsCard
      tag="KOTRA"
      tagClass="bg-[#eaf5ee] text-[#1f7a43]"
      title="KOTRA 소식"
      sub={`최근 ${days}일 · ${KOTRA_COUNTRIES.join("·")} (다른 나라는 회사 품목 기사만) · 해외시장뉴스와 단신속보 · 회사 품목·화학 관련 기사를 먼저 보여 줌${savedNote(result)}`}
      mode={result.ok ? result.data.mode : undefined}
      // 칸 숫자도 탭 숫자처럼 지금 보이는 기사 수 (접혀 있으면 회사 관련 기사만, 펼치면 전체)
      count={result.ok ? visible.length : undefined}
      chips={
        <div className="flex flex-wrap items-center gap-1.5">
          <ChipRow chips={chips} total={uniqueByUrl(pool).length} value={selected} onChange={setCountry} />
          <button
            type="button"
            aria-pressed={chemicalOnly}
            onClick={() => setChemicalOnly((v) => !v)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-[13.5px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
              chemicalOnly ? "border-[#1f7a43] bg-[#1f7a43] text-white" : "border-dashed border-[#1f7a43] bg-white text-[#1f7a43]"
            }`}
          >
            {chemicalOnly ? "✓ 화학 관련만" : "화학 관련만"}
          </button>
        </div>
      }
      footer="출처: KOTRA 해외시장뉴스 · KOTRA 단신속보뉴스"
      wide
    >
      {!result.ok ? (
        <ErrorNote message={result.error} />
      ) : shown.length === 0 ? (
        <EmptyNote message={isFiltering(q) || chemicalOnly ? undefined : `최근 ${days}일 동안 수집된 ${KOTRA_COUNTRIES.join("·")} 소식이 없습니다.`} />
      ) : (
        <>
        {visible.length === 0 ? (
          // 회사 관련 기사가 없는 기간(예: 최근 3일): 안내와 "더 보기"만 보인다
          <ul>
            <li className="py-6 text-center text-[14px] text-muted">
              {/* 기간 버튼(7일·3일 등)으로 좁힌 기간일 수 있어 날짜 수는 적지 않는다 */}
              {selected === ALL ? "이 기간에 회사 관련 KOTRA 기사가 없습니다." : `이 기간에 ${selected} 회사 관련 KOTRA 기사가 없습니다.`}
            </li>
            <li className="mt-2">
            <button
              type="button"
              aria-expanded={showUnrelated}
              onClick={() => setShowUnrelated((v) => !v)}
              className="w-full cursor-pointer rounded-lg border border-line bg-canvas py-2.5 text-[14px] font-semibold text-muted hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              {showUnrelated
                ? `회사와 관련이 적은 기사 ${unrelatedCount}건 접기 ▲`
                : `회사와 관련이 적은 기사 ${unrelatedCount}건 더 보기 ▼`}
            </button>
          </li>
          </ul>
        ) : (
        <MoreList items={visible} pageSize={WIDE_PAGE_SIZE} render={(a) => (
          <ArticleItem
            key={a.url}
            source={a.source}
            article={a}
            href={a.url}
            title={a.title}
            breaking={isBreaking(a)}
            tags={
              <>
                {isBreaking(a) && <BreakingBadge />}
                {/* 초록 "회사 관련"은 제목에 회사 품목·관련 말이 있을 때만. KOTRA 산업 분류가 "화학"이기만 한 기사
                    (바이오플라스틱, 스티렌 등)는 위로 올리기만 하고 표시는 붙이지 않는다 (2026-12-04 직원 입장 점검) */}
                {isRelated(a, productWords) && (
                  <span className="rounded bg-[#1f7a43] px-1.5 py-px text-[12px] font-bold text-white">회사 관련</span>
                )}
                <Tag>{a.country}</Tag>
                {a.industry && <Tag>{shortIndustry(a.industry)}</Tag>}
              </>
            }
            meta={`${pressText(a)} · ${shortSeoulDate(a.publishedAt)}`}
          />
        )}
          after={
            canFold && (
              <li className="mt-2">
            <button
              type="button"
              aria-expanded={showUnrelated}
              onClick={() => setShowUnrelated((v) => !v)}
              className="w-full cursor-pointer rounded-lg border border-line bg-canvas py-2.5 text-[14px] font-semibold text-muted hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              {showUnrelated
                ? `회사와 관련이 적은 기사 ${unrelatedCount}건 접기 ▲`
                : `회사와 관련이 적은 기사 ${unrelatedCount}건 더 보기 ▼`}
            </button>
          </li>
            )
          }
        />
        )}
        </>
      )}
    </NewsCard>
  );
}

// ───────── 공통 조각 ─────────

/**
 * 한 쪽에 보여 줄 기사 수. 2026-12-04 회사 의견: 스크롤을 내리지 않고 한 화면에서 뉴스를 다 보게
 * 15건 → 4건으로 줄였다. 두 줄로 놓이는 넓은 칸은 6건(3줄 × 2, WIDE_PAGE_SIZE. 4건이면 2줄만 보여 휑했다).
 */
const PAGE_SIZE = 4;
const WIDE_PAGE_SIZE = 6;

/**
 * 기사 목록을 4건씩 쪽으로 나눠 보여 준다 (아래에 "‹ 1 2 3 ›" 쪽 번호).
 * 2026-12-04 팀 의견(김민정): "더 보기"로 계속 늘리는 것보다 쪽 넘기기가 보기 편하다.
 * 목록이 바뀌면(품목·검색어·기간을 바꾸면) 1쪽부터 다시 보여 준다.
 */
function MoreList({
  items: given,
  render,
  pageSize = PAGE_SIZE,
  after,
}: {
  items: NewsArticle[];
  render: (a: NewsArticle) => React.ReactNode;
  pageSize?: number;
  /** 기사 목록 바로 아래, 쪽 번호 위에 둘 것 (예: KOTRA "관련이 적은 기사 더 보기") */
  after?: React.ReactNode;
}) {
  const wide = useContext(WideContext);
  // AI 가 "업무 관련 적음"으로 본 기사는 목록 맨 뒤로 보낸다 (2026-12-05: 1쪽에 꼭 볼 기사가 먼저 오게).
  // 나머지 기사끼리의 순서는 그대로 둔다 (네이버 기사는 AI 판단을 하지 않아 순서가 바뀌지 않는다)
  const items = moveAiLowLast(given);
  // 목록이 "다른 목록"으로 바뀌었을 때만(품목·검색어·기간을 바꿔 맨 앞 기사가 달라짐) 1쪽으로 돌아간다.
  // 기사 하나를 숨기거나 새로 수집해 건수만 바뀐 경우에는 보던 쪽을 그대로 둔다.
  const listId = items[0]?.url ?? "";
  const [shownFor, setShownFor] = useState(listId);
  const [page, setPage] = useState(0);
  // 목록이 바뀌었으면 1쪽부터 (React 가 권하는 "그리는 중에 상태 맞추기" 방식)
  if (shownFor !== listId) {
    setShownFor(listId);
    setPage(0);
  }
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages - 1);
  const go = (next: number) => setPage(next);
  const btn =
    "min-w-8 cursor-pointer rounded-md border px-2 py-1 text-[13.5px] font-semibold focus-visible:outline-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-40";
  return (
    <>
      {/* 기사들은 칸 위쪽에, 쪽 번호는 칸 아래 테두리 바로 위에 붙인다 (2026-12-04: 나란한 두 칸의 쪽 번호 높이를 맞추기) */}
      <li className="min-w-0">
        <ul className={`grid gap-x-6 ${wide ? "md:grid-cols-2" : ""}`}>
          {items.slice(current * pageSize, (current + 1) * pageSize).map(render)}
        </ul>
      </li>
      {after}
      {pages > 1 && (
        <li className="mt-auto py-2">
          <nav aria-label="쪽 넘기기" className="flex flex-wrap items-center justify-center gap-1">
            <button
              type="button"
              aria-label="이전 쪽"
              disabled={current === 0}
              onClick={() => go(current - 1)}
              className={`${btn} border-line bg-white text-muted hover:border-brand-navy hover:text-brand-navy`}
            >
              ‹
            </button>
            {pageWindow(current, pages).map((i, k) =>
              i === "gap" ? (
                <span key={`gap-${k}`} className="px-1 text-[13px] text-faint" aria-hidden="true">
                  …
                </span>
              ) : (
              <button
                key={i}
                type="button"
                aria-current={i === current ? "page" : undefined}
                aria-label={`${i + 1}쪽`}
                onClick={() => go(i)}
                className={`${btn} ${
                  i === current ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:border-brand-navy hover:text-brand-navy"
                }`}
              >
                {i + 1}
              </button>
              ),
            )}
            <button
              type="button"
              aria-label="다음 쪽"
              disabled={current === pages - 1}
              onClick={() => go(current + 1)}
              className={`${btn} border-line bg-white text-muted hover:border-brand-navy hover:text-brand-navy`}
            >
              ›
            </button>
            <span className="ml-2 text-[12.5px] text-faint">총 {items.length}건</span>
          </nav>
        </li>
      )}
    </>
  );
}

/** 기사 칸 하나: 머리(출처 표시, 제목, 건수) · 버튼 줄 · 기사 목록(넓은 화면에서는 칸 안에서 스크롤) · 출처 문구 */
function NewsCard(props: {
  tag: string;
  tagClass: string;
  title: string;
  sub: string;
  mode?: SourceMode;
  count?: number;
  chips?: React.ReactNode;
  footer: React.ReactNode;
  wide?: boolean;
  /**
   * 나란히 놓인 두 칸(국내·해외 등)은 언제나 높이가 같다 (2026-12-03 팀 의견 맹민지: 기사 수에 따라 칸 크기가 달라지지 않게 규격 통일).
   * 높이는 기사가 더 많은 칸에 맞추고(바깥 grid 의 items-stretch), 최대 640px 에서 칸 안 스크롤.
   * 그래서 두 칸 모두 기사가 적으면 둘 다 작고, 한쪽만 많으면 둘 다 640px 이다 (예전처럼 늘 640px 로 고정하지는 않는다).
   */
  even?: boolean;
  /** 칸 맨 아래에 붙는 안내 (기사 목록 밖). 칸이 옆 칸에 맞춰 길어져도 빈 곳은 기사와 안내 사이로 간다 */
  bottomNote?: React.ReactNode;
  children: React.ReactNode;
}) {
  // 2026-12-03 팀 의견: 칸 머리의 출처 꼬리표("국내 | 국내 뉴스"처럼 겹침)·설명 줄·칸 아래 출처 글씨는 보이지 않는다.
  // 출처와 이용 조건은 화면 맨 아래 "출처와 이용 조건"에 모았다. (tag·sub·footer 값은 받기만 한다)
  return (
    // 넓은 화면에서는 부모 칸의 줄을 그대로 쓴다(subgrid, 4줄: 머리 / 분류 버튼 / 목록 / 아래 안내). 나란한 두 칸의 줄 높이가 맞는다.
    // 부모가 줄을 정하지 않은 곳(칸 하나만 있는 탭)에서는 그냥 위에서 아래로 쌓인다.
    <div className="flex min-w-0 flex-col rounded-xl border border-line-soft lg:row-span-4 lg:grid lg:grid-rows-subgrid">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-4 pt-2.5 pb-2">
        <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{props.title}</h2>
        {props.mode === "sample" && (
          <span className="rounded-md border border-[#e0a100] bg-[#fff7e0] px-1.5 py-0.5 text-[12px] font-semibold text-[#7a5200]">
            샘플 데이터 (저장된 기사 없음)
          </span>
        )}
        {props.count !== undefined && <span className="ml-auto text-[13.5px] font-semibold text-muted">{props.count}건</span>}
      </div>
      {/* 분류 버튼이 없어도 자리(빈 줄)는 둔다: 줄 수가 같아야 옆 칸과 맞는다 */}
      <div className={props.chips ? "min-w-0 px-4 pt-2" : "min-w-0"}>{props.chips}</div>
      {/* 2026-12-04: 한 쪽 4건이라 칸 안 스크롤(최대 높이)을 없앴다. 세로로 쌓고, 쪽 번호(MoreList)는 맨 아래에 붙는다.
          넓은 칸의 두 줄 배치는 MoreList 안쪽 목록이 한다 (WideContext) */}
      <ul className="flex flex-1 flex-col px-3 py-0.5 sm:px-4">
        <WideContext.Provider value={!!props.wide}>{props.children}</WideContext.Provider>
      </ul>
      <div>{props.bottomNote}</div>
    </div>
  );
}

/** 기사 한 건. 제목을 누르면 원문이 새 창으로 열린다. 중국어 원문(keepOriginal)은 제목 아래에, 영어 원문은 제목에 마우스를 올리면 보인다. */
function ArticleItem({
  href,
  title,
  original,
  tags,
  meta,
  source,
  breaking = false,
  keepOriginal = false,
  article,
}: {
  /** 스크랩할 때 저장할 기사 (없으면 스크랩 버튼을 두지 않는다) */
  article?: NewsArticle;
  href: string;
  title: string;
  original?: string;
  /** 원문 제목을 줄이지 않고 다 보인다 (중국 원문 뉴스). 아니면 영어 원문은 옅게 한 줄로 */
  keepOriginal?: boolean;
  tags: React.ReactNode;
  meta: string;
  source: NewsArticle["source"]; // 숨길 때 제외어를 국내/해외 어디에 더할지 정한다
  breaking?: boolean; // KOTRA 단신속보: 빨간 왼쪽 띠와 옅은 빨간 바탕으로 눈에 띄게
}) {
  return (
    // 2026-12-03: 기사마다 상자를 두지 않고 옅은 구분선만 둔다 (한 화면에 더 많이, 훑어보기 쉽게)
    <li
      // min-w-0: 한 줄로 줄인 영어 원문이 칸 폭을 넓혀 제목이 칸 밖으로 나가지 않게
      className={`group min-w-0 border-b border-line-soft py-2 ${
        breaking ? "rounded border-l-4 border-l-[#c62828] bg-[#fff6f6] pl-2.5 hover:bg-[#ffeeee]" : "px-1 hover:bg-canvas"
      }`}
    >
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          // 영어 원문은 제목에 마우스를 올리면 보인다 (2026-12-04: 한 화면에 뉴스가 다 보이게 원문 줄을 뺐다)
          title={original && !keepOriginal ? `원문: ${original}` : undefined}
          // AI 가 "관련 적음"으로 본 기사는 제목을 옅게 (훑어볼 때 눈이 덜 가게, 2026-12-05)
          className={`block text-[17px] leading-[1.45] font-semibold hover:text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky ${
            article?.aiNote ? "text-muted" : "text-ink"
          }`}
        >
          {title}
        </a>
      ) : (
        <span className="block text-[17px] leading-[1.45] font-semibold text-ink">{title}</span>
      )}
      {/* 중국어 원문은 제목 아래에 그대로 둔다. 영어 원문은 제목에 마우스를 올리면 보인다 (제목 검색은 원문도 찾음) */}
      {original && keepOriginal && <p className="mt-0.5 text-[14px] leading-[1.4] text-muted">{original}</p>}
      {/* 언론사·날짜 줄 끝에 "숨기기" (제목 폭을 줄이지 않게 제목 옆이 아니라 아래 줄에 둔다) */}
      {/* 2026-12-04: 한 화면에 더 많이 보이게 분류 꼬리표·AI 표시를 제목 위 줄이 아니라 언론사·날짜 줄 앞에 둔다 */}
      <div className="mt-1 flex items-center gap-2 text-[13.5px] text-faint">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 break-words">
          {tags}
          {/* AI 가 "업무 관련 적음"으로 본 기사 (AI_FILTER_MODE = "mark" 인 동안만 보인다). 이유는 마우스를 올리면 보인다 */}
          {article?.aiNote && (
            <span
              title={`AI 판단: ${article.aiNote}`}
              className="cursor-help text-[12px] text-faint"
            >
              관련 적음(AI) ·
            </span>
          )}
          <span>{meta}</span>
        </span>
        {href && article && <ScrapButton article={article} />}
        {href && <HideButton href={href} title={original ?? title} titleKo={original ? title : undefined} source={source} />}
      </div>
    </li>
  );
}

/** KOTRA 산업 분류를 짧게: "농림수산식품,생활소비재,기계류,기타" → "농림수산식품 · 생활소비재 외 2" */
function shortIndustry(industry: string): string {
  const parts = industry.split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length <= 2 ? parts.join(" · ") : `${parts.slice(0, 2).join(" · ")} 외 ${parts.length - 2}`;
}

/**
 * "전체"와 항목별 건수 버튼 줄.
 * 0건인 항목은 숨긴다 (2026-12-04: 누를 필요가 없고, 버튼이 두 줄로 넘어가 나란한 두 칸의 기사 줄 높이가 어긋났다).
 * 다만 지금 골라 둔 항목은 0건이 돼도 남긴다 (기간을 좁혔을 때 보던 버튼이 사라져 헷갈리지 않게). "전체"는 늘 보인다.
 */
/**
 * 분류 버튼에 보이는 짧은 이름 (2026-12-04: 버튼이 두 줄로 넘어가 옆 칸에 빈 줄이 생기지 않게).
 * 거르는 값과 기사 꼬리표는 원래 이름 그대로이고, 버튼에 마우스를 올리면 원래 이름이 보인다.
 */
const CHIP_SHORT: Record<string, string> = {
  "해외 정부 발표": "정부 발표",
  "비료·원료 시장": "비료·원료",
  "알칼리·염소 시장": "알칼리·염소",
  "제설제 시장": "제설제",
  "거래국 무역": "거래국",
  "기초 화학 원료": "기초 화학",
  "화학 원료 시장": "화학 원료",
};

function ChipRow({
  chips,
  total,
  value,
  onChange,
  oneLine = false,
}: {
  chips: [string, number][];
  total: number;
  value: string;
  onChange: (v: string) => void;
  /**
   * 버튼을 한 줄로만 놓고, 넘치면 옆으로 밀어서 본다 (나란한 두 칸용).
   * 2026-12-05: 해외 무역 이슈 버튼이 두 줄로 넘어가면 옆 KOTRA 칸에 같은 높이의 빈 줄이 생겼다.
   * 넘칠 때만 오른쪽 끝을 흐리게 해서 "옆에 더 있다"는 것을 보인다.
   */
  oneLine?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [atStart, setAtStart] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!oneLine || !el) return;
    const check = () => {
      setOverflow(el.scrollWidth > el.clientWidth + 1);
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
      setAtStart(el.scrollLeft <= 4);
    };
    // 마우스 휠(위아래)로도 옆으로 밀리게: 넘칠 때만 가로로 바꾸고, 끝에 닿으면 화면이 원래대로 내려가게 둔다
    const wheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY > 0 && el.scrollLeft >= max - 1) || (e.deltaY < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
      el.removeEventListener("wheel", wheel);
    };
  }, [oneLine, chips.length]);
  // 2026-12-06: 오른쪽 끝이 흐리기만 하면 옆에 버튼이 더 있는 줄 모른다 → 넘칠 때 양 끝에 화살표 버튼을 둔다
  const slide = (dir: 1 | -1) => {
    if (ref.current) ref.current.scrollLeft += dir * 200; // 부드럽게 미는 방식(smooth)은 일부 브라우저에서 움직이지 않았다
  };
  const arrow = "absolute top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-white text-[15px] leading-none text-muted shadow-sm hover:border-brand-navy hover:text-brand-navy";
  return (
    <div className="relative">
    {oneLine && overflow && !atStart && (
      <button type="button" aria-label="앞의 분류 보기" onClick={() => slide(-1)} className={`${arrow} left-0 z-10`}>
        ‹
      </button>
    )}
    {oneLine && overflow && !atEnd && (
      <button type="button" aria-label="뒤의 분류 더 보기" onClick={() => slide(1)} className={`${arrow} right-0 z-10`}>
        ›
      </button>
    )}
    <div
      ref={ref}
      className={
        oneLine
          ? `flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              overflow && !atEnd && !atStart
                ? "[mask-image:linear-gradient(to_right,transparent,black_8%,black_85%,transparent)]"
                : overflow && !atEnd
                  ? "[mask-image:linear-gradient(to_right,black_85%,transparent)]"
                  : overflow && !atStart
                    ? "[mask-image:linear-gradient(to_right,transparent,black_8%)]"
                    : ""
            }`
          : "flex flex-wrap gap-1.5"
      }
    >
      {[[ALL, total] as [string, number], ...chips.filter(([label, n]) => n > 0 || label === value)].map(([label, n]) => {
        const active = value === label;
        return (
          <button
            key={label}
            type="button"
            title={CHIP_SHORT[label] ? label : undefined}
            aria-pressed={active}
            onClick={() => onChange(label)}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[13.5px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
              active
                ? "border-brand-navy bg-brand-navy text-white"
                : n === 0
                  ? "border-line bg-white text-faint"
                  : "border-line bg-white text-muted hover:border-brand-navy hover:text-brand-navy"
            }`}
          >
            {CHIP_SHORT[label] ?? label} <span className={active ? "text-white/70" : "text-faint"}>{n}</span>
          </button>
        );
      })}
    </div>
    </div>
  );
}

/**
 * 기사 숨기기. 마우스를 올리면 보인다(휴대폰에서는 늘 보인다).
 * 누르면 작은 창이 열리고, 이 기사만 숨길지 / 제목의 어떤 말이 들어간 기사를 앞으로 함께 뺄지 고른다.
 *   - 국내(네이버) 기사 → 국내 공통 제외어, 해외 기사 → 해외 공통 제외어에 더한다
 *   - KOTRA 기사는 제외어 없이 이 기사만 숨긴다
 * 숨긴 기사와 더한 제외어는 품목·키워드 화면에서 되돌릴 수 있다.
 */
// ───────── 스크랩 ─────────

/**
 * 기사 줄의 "스크랩" 버튼. 누르면 기사가 스크랩 탭으로 옮겨지고 뉴스 목록에서는 빠진다 (2026-12-04 회사 의견).
 * 스크랩 탭에서 "스크랩 빼기"를 누르면 뉴스 목록으로 돌아온다.
 */
function ScrapButton({ article }: { article: NewsArticle }) {
  const scrapped = useContext(ScrapContext);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!scrapped || article.source === "naver") return null; // 표 준비 전이거나 네이버 기사(약관)
  const on = scrapped.has(article.url);

  function toggle() {
    setError(null);
    startTransition(async () => {
      try {
        const r = on
          ? await unscrapArticleAction(article.url)
          : await scrapArticleAction({
              link: article.url,
              title: article.title,
              titleKo: article.titleKo,
              press: article.press,
              source: article.source,
              topic: article.topic,
              country: article.country,
              product: article.product,
              publishedAt: article.publishedAt,
            });
        if (!r.ok) return setError(r.message);
        router.refresh();
      } catch {
        setError("인터넷 연결이 끊겼거나 서버에 닿지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
      }
    });
  }

  return (
    <>
      {error && <span className="text-[12px] text-[#c62828]">{error}</span>}
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        title={on ? "스크랩에서 빼기" : "스크랩 탭으로 옮기기 (뉴스 목록에서는 빠지고, 모든 직원이 스크랩 탭에서 봄)"}
        className={`shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[12px] font-semibold disabled:opacity-60 ${
          on
            ? "bg-brand-sky-pale text-brand-sky"
            : "text-muted hover:bg-brand-sky-pale hover:text-brand-sky focus-visible:opacity-100 sm:opacity-40 sm:group-hover:opacity-100"
        }`}
      >
        {pending ? "…" : on ? "★ 스크랩됨" : "☆ 스크랩"}
      </button>
    </>
  );
}

const SCRAP_SECTIONS: ScrapSection[] = ["국내", "해외", "중국", "KOTRA"];

/** 스크랩 탭: 모아 둔 기사 (최근 스크랩 순). 기간과 상관없이 직원이 뺄 때까지 남는다. */
function ScrapView({ scraps, text }: { scraps: Scrap[]; text: string }) {
  const [section, setSection] = useState(ALL);
  const searched = scraps.filter(
    (s) => !text || s.title.toLowerCase().includes(text) || (s.titleKo?.toLowerCase().includes(text) ?? false) || (s.product?.includes(text) ?? false),
  );
  const shown = section === ALL ? searched : searched.filter((s) => s.section === section);
  return (
    <div>
      {/* 2026-12-06: 긴 한 줄 설명을 짧게. 스크랩이 없을 때는 "전체 0" 버튼 대신 쓰는 법을 가운데에 보인다 */}
      <p className="mb-2 text-[13.5px] text-muted">
        모든 직원이 함께 보는 보관함입니다. ‘스크랩 빼기’를 누를 때까지 지워지지 않습니다.
      </p>
      {scraps.length > 0 && (
        <ChipRow
          chips={SCRAP_SECTIONS.map((s): [string, number] => [s, searched.filter((x) => x.section === s).length])}
          total={searched.length}
          value={section}
          onChange={setSection}
        />
      )}
      {scraps.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-[15px] font-semibold text-ink">아직 스크랩한 기사가 없습니다</p>
          <p className="mt-1.5 text-[13.5px] text-muted">
            뉴스 목록에서 기사 줄 오른쪽의 <b className="font-semibold text-brand-sky">☆ 스크랩</b>을 누르면 여기로 옮겨집니다.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <ul>
          <EmptyNote message={text ? undefined : "이 분류에 스크랩한 기사가 없습니다."} />
        </ul>
      ) : (
        <ul className="mt-2">
          {shown.map((s) => (
            <ScrapItem key={s.link} scrap={s} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ScrapItem({ scrap: s }: { scrap: Scrap }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const who = s.scrappedBy.split("@")[0];
  const meta = [s.press, s.publishedAt ? `기사 ${shortSeoulDate(s.publishedAt)}` : "", `${who} 스크랩 ${shortSeoulDate(s.scrappedAt)}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="group min-w-0 border-b border-line-soft px-1 py-2.5 hover:bg-canvas">
      <div className="mb-1 flex flex-wrap items-center gap-1">
        <Tag>{s.section}</Tag>
        {s.product && <Tag>{s.product}</Tag>}
        {s.source === "gov" && <GovBadge label="정부 발표" />}
      </div>
      <a
        href={s.link}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-[17px] leading-[1.45] font-semibold text-ink hover:text-brand-sky hover:underline"
      >
        {s.titleKo ?? s.title}
      </a>
      {s.titleKo && (
        <p title={s.title} className="mt-0.5 truncate text-[13px] leading-[1.4] text-faint">
          {s.title}
        </p>
      )}
      <div className="mt-1 flex items-end gap-2 text-[13.5px] text-faint">
        <span className="min-w-0 flex-1 break-words">{meta}</span>
        {error && <span className="text-[12px] text-[#c62828]">{error}</span>}
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("이 기사를 스크랩에서 뺄까요? 모든 직원의 스크랩 탭에서 빠집니다. 수집된 지 90일이 안 된 기사는 뉴스 목록으로 돌아가고, 90일이 지난 기사는 완전히 사라집니다.")) return;
            setError(null);
            startTransition(async () => {
              try {
                const r = await unscrapArticleAction(s.link);
                if (!r.ok) return setError(r.message);
                router.refresh();
              } catch {
                setError("인터넷 연결이 끊겼거나 서버에 닿지 못했습니다.");
              }
            });
          }}
          className="shrink-0 cursor-pointer rounded border border-line bg-white px-1.5 py-0.5 text-[12px] font-semibold text-muted hover:border-[#c62828] hover:text-[#c62828] disabled:opacity-60"
        >
          {pending ? "…" : "스크랩 빼기"}
        </button>
      </div>
    </li>
  );
}

/**
 * 기사 숨기기 버튼과 확인 창.
 * title 은 원문 제목(제외어는 원문 말로 적어야 해서), titleKo 는 목록에 보이던 한국어 번역 제목이다.
 * 2026-12-07 직원 입장 점검: 목록에는 한국어 제목인데 창에는 영어만 보여 같은 기사인지 헷갈렸다 → 한국어 제목을 위에, 원문을 아래에
 */
function HideButton({ href, title, titleKo, source }: { href: string; title: string; titleKo?: string; source: NewsArticle["source"] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const scope = source === "naver" ? "domestic" : source === "newsdata" ? "overseas" : null;

  function submit(withWord: boolean) {
    setError(null);
    const exclude = withWord ? word.trim() : "";
    if (withWord && !exclude) return setError("뺄 말을 적어 주세요.");
    if (exclude && !(source === "newsdata" ? title.toLowerCase().includes(exclude.toLowerCase()) : title.includes(exclude))) {
      return setError("제목에 들어 있는 말만 적을 수 있습니다.");
    }
    startTransition(async () => {
      let r;
      try {
        r = await hideArticleAction(href, title, exclude && scope ? { word: exclude, scope } : undefined);
      } catch {
        // 인터넷이 끊기거나 서버가 응답하지 않으면 창 안에 알린다 (아무 반응 없이 멈춘 것처럼 보이지 않게)
        return setError("인터넷 연결이 끊겼거나 서버에 닿지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
      }
      if (!r.ok) return setError(r.message);
      setOpen(false);
      setWord("");
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="이 기사 숨기기"
        className="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[12px] font-semibold text-muted opacity-100 hover:bg-[#fdecec] hover:text-[#c62828] focus-visible:opacity-100 sm:opacity-40 sm:group-hover:opacity-100"
      >
        숨기기
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="기사 숨기기"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4"
          onClick={(e) => e.target === e.currentTarget && !pending && setOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && !pending && setOpen(false)}
        >
          <div className="w-full max-w-[460px] min-w-0 rounded-xl bg-white px-5 py-4 shadow-xl">
            <p className="text-[16px] font-bold text-ink">이 기사를 숨길까요?</p>
            <div className="mt-1 mb-3 rounded bg-canvas px-2 py-1.5 text-[14px] break-words text-ink">
              {titleKo ?? title}
              {titleKo && <p className="mt-0.5 text-[12.5px] text-muted">원문: {title}</p>}
            </div>

            {scope && (
              <div className="mb-3">
                <label className="text-[13.5px] font-semibold text-muted" htmlFor={`hide-word-${href}`}>
                  앞으로 제목에 이 말이 들어간 {scope === "domestic" ? "국내" : "해외"} 기사도 빼기 (선택)
                </label>
                <input
                  id={`hide-word-${href}`}
                  autoFocus
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                  placeholder={scope === "domestic" ? "예: 화장품" : "예: skincare"}
                  maxLength={40}
                  className="mt-1 w-full rounded border border-line px-2 py-1.5 text-[14px] outline-none focus:border-brand-sky"
                />
                <p className="mt-1 text-[12.5px] text-faint">
                  제목에 있는 말 중 관계없는 기사에만 나오는 말을 적어 주세요. 너무 흔한 말을 적으면 필요한 기사도 빠집니다.
                </p>
              </div>
            )}

            {error && <p className="mb-2 text-[13.5px] text-[#a11d1d]">{error}</p>}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded border border-line px-3 py-1.5 text-[14px] font-semibold text-muted"
              >
                취소
              </button>
              <button
                type="button"
                autoFocus={!scope}
                disabled={pending}
                onClick={() => submit(false)}
                className="cursor-pointer rounded border border-brand-navy px-3 py-1.5 text-[14px] font-bold text-brand-navy disabled:cursor-wait"
              >
                이 기사만 숨기기
              </button>
              {scope && (
                <button
                  type="button"
                  disabled={pending || !word.trim()}
                  onClick={() => submit(true)}
                  className="cursor-pointer rounded bg-[#c62828] px-3 py-1.5 text-[14px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  숨기고 이 말도 빼기
                </button>
              )}
            </div>
            <p className="mt-2 text-right text-[12.5px] text-faint">품목·키워드 화면에서 되돌릴 수 있습니다.</p>
          </div>
        </div>
      )}
    </>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`cursor-pointer rounded-lg border px-3.5 py-1.5 text-[14.5px] font-bold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
        active ? "border-brand-navy bg-brand-navy text-white" : "border-transparent bg-transparent text-muted hover:bg-canvas hover:text-brand-navy"
      }`}
    >
      {children}
    </button>
  );
}

/** 기사 꼬리표(나라·분류·품목). 2026-12-05 디자인 정리: 회색 상자 대신 진한 글자와 가운뎃점으로 언론사·날짜와 이어 쓴다 */
function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[13px] font-semibold text-muted">
      {children}
      <span aria-hidden className="ml-1.5 font-normal text-faint">·</span>
    </span>
  );
}

/** 정부 발표(국내 부처·미국·EU) 표시: 언론 기사보다 눈에 띄게 남색 바탕에 흰 글씨 */
function GovBadge({ label = "정부 발표" }: { label?: string }) {
  return <span className="rounded bg-brand-navy px-1.5 py-px text-[12px] font-bold text-white">{label}</span>;
}


/** 기사가 없을 때 안내. 고장이 아니라 아직 쌓이는 중이라는 것을 알 수 있게 수집 시각을 함께 알린다 */
/**
 * 기사가 없을 때 안내 (2026-12-04: "아직 없습니다"만 보여 왜 없는지 몰랐다).
 *   - 검색어가 있으면: "'요소' 검색 결과가 없습니다. 다른 말로 찾아보세요." (검색어 끝 글자에 따라 조사가 바뀌지 않게)
 *   - 없으면: "선택한 기간에 국내 요소 기사가 없습니다." + 덧붙일 말(hint)
 *   - message 를 주면 그대로 보인다
 */
function EmptyNote({ message, text, what, hint }: { message?: string; text?: string; what?: string; hint?: string }) {
  const body = message
    ? message
    : text
      ? `‘${text}’ 검색 결과가 없습니다. 다른 말로 찾아보세요.`
      : what
        ? `선택한 기간에 ${what} 없습니다.${hint ? ` ${hint}` : " 기간을 넓히면 더 볼 수 있습니다."}`
        : "조건에 맞는 기사가 없습니다. 검색어를 바꾸거나 기간을 넓혀 보세요.";
  return <li className="py-10 text-center text-[14.5px] text-muted col-span-full">{body}</li>;
}

/**
 * 국내 품목 기사가 적을 때 국내 칸 빈 곳 가운데에 두는 안내 (2026-12-06).
 * 확인: 최근 30일 국내 기사 40건 중 제목에 품목 이름이 든 것은 2건(제설제)뿐이다. 수집이 덜 된 것이 아니다.
 * 국내 기사 전체가 적은 것처럼 읽히지 않게 "품목 이름이 든 기사"라고 쓰고, 국내 소식을 더 볼 곳으로 보낸다.
 */
function DomesticFewNote({ count, days, product, onShowIssues }: { count: number; days: number; product: string | null; onShowIssues: () => void }) {
  return (
    <li className="flex min-h-32 flex-1 flex-col items-center justify-center gap-2 px-4 py-4 text-center">
      <p className="text-[13.5px] leading-[1.6] text-muted">
        {product ? `최근 ${days}일 동안 국내 ${product} 기사는 ` : `최근 ${days}일 동안 제목에 품목 이름이 들어간 국내 기사는 `}
        <b className="font-semibold text-ink">{count}건</b>입니다.
        <br />
        수입 규제·관세·공급 차질 같은 국내 소식은 국내 무역 이슈에서 볼 수 있습니다.
      </p>
      <button
        type="button"
        onClick={onShowIssues}
        className="cursor-pointer rounded-full border border-line bg-white px-3.5 py-1.5 text-[13.5px] font-semibold text-brand-navy hover:border-brand-navy hover:bg-brand-sky-pale"
      >
        국내 무역 이슈 보기 →
      </button>
    </li>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <li className="rounded-md border border-[#f0b4b4] bg-[#fdeeee] px-3 py-2 text-[14px] text-[#8a1f1f]">
      불러오지 못했습니다: {message}
    </li>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={spinning ? "animate-spin" : ""}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

"use client";

// 이 파일은 뉴스 화면의 본문(게시판) 역할을 한다.
// 위쪽 탭은 "궁금한 것" 기준이다 (2026-12-10 사용자 결정. 예전엔 국내/해외·KOTRA/중국 원문·품목이 섞여 요소 소식 하나도 네 탭에 흩어졌다).
//   - 관세·규제 / 시장·수급 / 물류: 국내·해외·중국 원문·KOTRA 무역 기사를 주제별로 함께, 최신순. 기사 앞에 지역 꼬리표.
//     어떤 기사가 어느 탭·버튼에 놓이는지는 _lib/board-sections.ts
//   - 나라별 소식(KOTRA): 중국·인도·베트남·미국 해외시장뉴스와 단신속보 (회사 품목·화학 관련 기사를 위로)
//   - 내 스크랩: 로그인한 직원 본인이 "스크랩"을 누른 기사 모음. 직원마다 따로(2026-12-10), 본인이 뺄 때까지 남는다.
//     스크랩한 기사는 내 다른 탭과 주요 소식에서 빠지고 여기서만 보인다 (2026-12-04 회사 의견)
// 탭 위 거르기 줄: 품목(모든 기사 탭, HS 코드 포함)과 지역(국내·해외·중국 원문). 탭 옆 숫자도 거른 건수.
// 버튼과 검색칸은 DB나 외부 API를 다시 부르지 않고, 이미 받은 기사 안에서만 거른다.
// 국내 기사는 제목·언론사·날짜·링크만, 해외·중국 기사는 한국어 번역 제목을 크게 보인다.
// 오른쪽 위 "지금 수집" 버튼은 서버에서 수집을 한 번 돌린 뒤 화면을 새로 그린다.
// 맨 위에는 수집 상태와 주요 소식(news-overview.tsx)을 보여 준다.
// 기사마다 "숨기기" 버튼이 있었으나 2026-12-11 사용자 결정으로 뺐다. 예전에 숨긴 기사는 그대로 빠져 있다(screen-data.ts hiddenLinks).
// 필요 없는 기사는 품목·키워드 화면의 공통 제외어로 뺀다.
// AI 가 "업무 관련 적음"으로 본 기사에는 작은 회색 "관련 적음(AI)" 표시가 붙고 목록 맨 뒤로 간다 (keywords.ts AI_FILTER_MODE = "mark" 동안).

import { pressText } from "../_lib/paywall";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { BRIEF_DAYS, isRelated } from "../_lib/briefing";
import { BreakingBadge, isBreaking } from "./breaking-badge";
import { NewsChat } from "./news-chat";
import { NEWS_CHAT_ENABLED } from "../_lib/chat";
import { collectNewsNow, type CollectNowResult } from "../_lib/actions";
import { scrapArticleAction, unscrapArticleAction } from "../_lib/scrap-actions";
import type { Scrap, ScrapSection } from "../_lib/scrap";
import type { CollectionStatus } from "../_lib/screen-data";
import { Briefing, CollectionStatusBar, CollectionStatusInline } from "./news-overview";
import type { ArticleListResult, DomesticResult, NewsArticle, Outcome, SourceMode } from "../_lib/collect";
import {
  KOTRA_COUNTRIES,
  KOTRA_ENABLED,
  KOTRA_TRADE_INFO_TYPES,
  NAVER_ENABLED,
  OTHER_INDUSTRY_WORDS,
} from "../_lib/keywords";

// 출처·이용 조건은 화면 맨 아래 SourcesFooter 에 모은다.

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
    <footer className="mt-6 border-t border-line-soft pt-3 text-sub leading-[1.7] text-faint">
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
import { hasProductWord, matchesProducts, productsByHs, productsLabel, type ProductFilter } from "../_lib/product-filter";
import { BTN_GOV, BTN_PRODUCT, SECTIONS, placeDomestic, placeKotra, placeOverseas, type Placed, type SectionKey, isAntiDumping } from "../_lib/board-sections";
import { isKotraCompanyRelated } from "../_lib/kotra-related";
import { dedupeSimilar, formatSeoulDate, formatSeoulDateTime, moveAiLowLast, similarGroupIds } from "../_lib/text";
import { formatDate, formatDateTime } from "@/lib/shared/date-format";
import { TAB_LIST, tabClass } from "@/lib/shared/tab-style";
import { HeadMenu, type HeadOption } from "./head-menu";
import { PeriodPicker } from "./period-picker";
import { ProductPicker } from "./product-picker";
import { CollectDialog, CollectToast } from "./collect-dialog";
import { pageItems, PAGER_BOX, PAGER_CURRENT, PAGER_DISABLED, PAGER_IDLE, PAGER_ROW } from "@/lib/shared/pager";

type Props = {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  kotra: Outcome<ArticleListResult>;
  domesticDays: number;
  kotraDays: number;
  status: CollectionStatus[];
  productWords: string[]; // 회사 품목 이름들 (한국어·영어). 브리핑에서 품목 관련 기사인지 볼 때 쓴다
  productFilters: ProductFilter[]; // 무역 이슈 탭 "품목" 거르기: 품목마다 제목에서 찾을 말과 HS 코드
  homeRanking: string[]; // 주요 소식 AI 순위 (기사 주소, 1위부터. 홈 "알아둘 소식"과 같은 순서)
  now: number; // 서버가 화면을 만든 시각. 기간 계산에 쓴다 (서버·브라우저 화면이 같게)
  scraps: Scrap[]; // 스크랩한 기사 (최근 스크랩 순)
  scrapReady: boolean; // 스크랩 표가 준비됐는지 (마이그레이션 반영 전이면 false: 스크랩 버튼을 숨긴다)
  /** 내가 스크랩한 기사만(뉴스 탭에서는 빠진 것). 스크랩 탭에서 원래 탭 이름을 보일 때 쓴다 (2026-12-12) */
  scrapPool?: { domestic: Outcome<DomesticResult>; overseas: Outcome<ArticleListResult>; kotra: Outcome<ArticleListResult> };
};

/** 탭: 궁금한 것 기준 (2026-12-10). 관세·규제 / 시장·수급 / 물류는 국내·해외·중국 기사를 함께, 나라별 소식(KOTRA)·내 스크랩은 따로 */
type Tab = SectionKey | "kotra" | "scrap" | "chat";

const ALL = "전체";
const DAY_MS = 24 * 60 * 60 * 1000;

/** 화면 위쪽 검색칸과 기간 버튼으로 정한 거르기 조건 */
type Filter = {
  text: string; // 제목 검색어 (소문자)
  words?: string[]; // (있으면) 제목에 이 말 중 하나가 있어야 한다. 검색칸에 HS 코드를 넣었을 때 그 품목의 이름들
  products?: string[]; // HS 코드 검색으로 찾은 품목 이름 (저장된 품목 이름이 맞으면 제목에 이름이 없어도 남긴다)
  since: number | null; // 이 시각 이후 기사만 (null 이면 받은 기사 전체)
  until?: number | null; // 이 시각 이전 기사만 (직접 설정한 끝 날짜, 그날 끝까지)
};

/** 기간 버튼 (2026-12-12 뉴스 6: 규제 탭과 같은 붙은 버튼 묶음. [기간 설정]은 period-picker.tsx) */
const PERIODS = [
  { key: "3", label: "최근 3일", days: 3 },
  { key: "7", label: "최근 7일", days: 7 },
  { key: "30", label: "최근 30일", days: 30 },
] as const;

/** 기본으로 보여 주는 기간 (최근 30일) */
const DEFAULT_DAYS = 30;
/** [기간 설정]으로 고를 수 있는 가장 오래된 날: 오늘 기준 30일 전 (2026-12-12 뉴스 6: 90 → 30). 내 스크랩 탭은 기간과 상관없다 */
const MAX_DAYS = 30;

/** 서울 날짜 "2026-12-03" → 그날 0시(서울)의 시각. 끝 날짜면 그날 23:59:59 */
function seoulDayMs(ymd: string, end = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const t = new Date(`${ymd}T${end ? "23:59:59" : "00:00:00"}+09:00`).getTime();
  return Number.isFinite(t) ? t : null;
}
type PresetKey = (typeof PERIODS)[number]["key"];
/** custom: [기간 설정]으로 직접 고른 기간 */
type PeriodKey = PresetKey | "custom";

/** 기사가 검색어(번역 제목 포함, 대소문자 무시)와 기간 조건에 맞는지 */
function matchesSearch(a: NewsArticle, f: Filter): boolean {
  if (f.since !== null || f.until) {
    const t = new Date(a.publishedAt).getTime();
    if (Number.isFinite(t) && f.since !== null && t < f.since) return false;
    if (Number.isFinite(t) && f.until && t > f.until) return false;
  }
  // HS 코드 검색은 위 '품목'에서 고른 것과 같은 기준: 저장된 품목 이름이 맞거나 제목에 품목 이름 (2026-12-11: 둘의 결과가 달랐다)
  if (f.words?.length && !(f.products?.includes(a.product ?? "") || f.products?.includes(a.category ?? "") || hasProductWord(a, f.words))) return false;
  return !f.text || a.title.toLowerCase().includes(f.text) || (a.titleKo?.toLowerCase().includes(f.text) ?? false);
}

/** 검색어나 기간으로 거르고 있는지 (빈 목록 안내 문구를 고를 때 쓴다) */
function isFiltering(f: Filter): boolean {
  return !!f.text || f.since !== null || !!f.until;
}

/** 스크랩한 기사 주소들. 스크랩 표가 준비되지 않았으면 null (스크랩 버튼을 숨긴다) */
const ScrapContext = createContext<Set<string> | null>(null);

/** 서버가 화면을 만든 시각. NewsBoard 가 넣어 준다 (Date.now() 를 그때그때 쓰면 서버·브라우저 화면이 어긋날 수 있다) */
const NowContext = createContext(0);

/** 칸 설명 줄 뒤에 붙는 "새 기사 저장" 시각 (새 기사가 없던 수집은 시각이 바뀌지 않는다) */
function savedNote(result: Outcome<{ savedAt?: string }>): string {
  return result.ok && result.data.savedAt ? ` · 새 기사 저장 ${formatDateTime(result.data.savedAt)}` : "";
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
  kotraDays,
  status,
  productWords,
  productFilters,
  homeRanking,
  now,
  scraps,
  scrapReady,
  scrapPool,
}: Props) {
  const scrapLinks = useMemo(() => (scrapReady ? new Set(scraps.map((s) => s.link)) : null), [scraps, scrapReady]);
  // 데이터가 바뀔 때만 "거의 같은 기사" 묶음을 한 번 계산한다 (아래 목록·숫자 계산이 모두 이것을 쓴다)
  useMemo(() => {
    if (domestic.ok) registerSimilarGroups([...domestic.data.issues, ...domestic.data.products].flatMap((g) => g.articles));
    if (overseas.ok) registerSimilarGroups(overseas.data.articles);
    if (kotra.ok) registerSimilarGroups(kotra.data.articles);
  }, [domestic, overseas, kotra]);
  // 첫 화면은 관세·규제 (2026-12-10: 수입 업무에 가장 먼저 영향을 주는 무역 규칙 소식)
  const [tab, setTab] = useState<Tab>("rules");
  const [search, setSearch] = useState("");
  // 모든 탭에 함께 적용되는 품목 거르기 (2026-12-10: 예전엔 무역 이슈 탭에만 있어 요소 소식을 보려면 네 탭을 돌아야 했다).
  // 탭을 옮겨도 고른 품목이 유지되고, 탭 옆 숫자에도 반영된다
  // 여러 개를 고를 수 있고 하나라도 맞으면 보인다. 빈 목록 = 전체 품목 (2026-12-12 뉴스 10)
  const [products, setProducts] = useState<string[]>([]);
  // "화학 관련만": '회사 품목'이나 '화학 분야' 배지가 붙는 KOTRA 기사만(isKotraCompanyRelated). 품목 고르기 상자 맨 아래 체크칸이고 처음부터 켜져 있다.
  // 풀면 KOTRA 기사를 모두 날짜순으로 보인다. 화학 분류가 KOTRA 기사에만 있어 그 탭에서만 보이고 걸린다. 품목처럼 탭을 옮겨도 유지된다 (2026-12-12 뉴스 9)
  const [chemicalOnly, setChemicalOnly] = useState(true);
  /** KOTRA 표 머리줄 '나라 ▼'. 탭 옆 숫자도 이 나라로 거른 건수라 여기에 둔다 */
  const [kotraCountry, setKotraCountry] = useState<string>(ALL);
  const byProduct = (a: NewsArticle) => matchesProducts(a, products, productFilters);
  /** 안내 글에 쓰는 고른 품목("요소 외 2"). 고르지 않았으면 빈 글자 */
  const productLabel = products.length ? Object.values(productsLabel(products)).filter(Boolean).join(" ") : "";
  // 나라 거르기(2026-12-11 뉴스 3: 검색 줄 단추 → 표 머리줄 '나라 ▼'): 전체 / 한국 / 해외 / 중국 / 미국 / EU … (관세·규제·시장·수급·물류 탭)
  // 표 나라 칸에 보이는 값으로 거른다. 탭을 옮겨도 유지되고 탭 옆 숫자에도 반영된다
  const [country, setCountry] = useState<string>(ALL);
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
        // 2026-12-06: 시작 날짜의 0시부터 센다. (전에는 지금 시각에서 30일 전부터라,
        // 같은 "11.06 ~ 12.06"인데 직접 설정보다 기사 수가 적게 나왔다)
        since: days === null || periodStart === null ? null : seoulDayMs(formatSeoulDate(new Date(periodStart).toISOString())),
      };
  // 검색칸에 HS 코드를 넣으면 그 품목 이름으로 거른다 (2026-12-07 서울케미칼 미팅)
  const hsHits = productsByHs(search.trim(), productFilters);
  if (hsHits.length) {
    q.text = "";
    q.words = hsHits.flatMap((p) => p.words);
    q.products = hsHits.map((p) => p.name);
  }
  const choosePreset = (key: PresetKey) => {
    setPeriod(key);
    setPeriodStart(Date.now() - PERIODS.find((p) => p.key === key)!.days * DAY_MS);
  };

  // 탭 옆 숫자는 지금 검색어·기간·품목·지역으로 거른 건수 (거르면 숫자도 함께 줄어든다)
  const match = (a: NewsArticle) => matchesSearch(a, q);
  // 기사마다 놓일 탭·버튼·지역을 데이터가 바뀔 때 한 번 정한다 (board-sections.ts)
  const placed = useMemo(() => placeAll(domestic, overseas, kotra, productWords), [domestic, overseas, kotra, productWords]);
  // 나라를 거르기 전 목록(표 머리줄 '나라 ▼' 메뉴의 항목·건수를 만들 때 쓴다)과 나라까지 거른 목록
  const beforeCountry = placed.entries.filter(({ a }) => match(a) && byProduct(a));
  const visible = beforeCountry.filter(({ a, p }) => country === ALL || countryOf(a, placed.placeOf.get(a) ?? p) === country);
  const sectionCount = (key: SectionKey) => uniqueByUrl(visible.filter((e) => e.p.section === key).map((e) => e.a)).length;
  // KOTRA 탭 숫자는 그 탭 표에 지금 보이는 건수와 늘 같다(품목·검색·기간·나라·화학 관련만, 2026-12-12 뉴스 9)
  const kotraForProduct: Outcome<ArticleListResult> = kotra.ok ? { ...kotra, data: { ...kotra.data, articles: kotra.data.articles.filter(byProduct) } } : kotra;
  const kotraView = kotraList(kotraForProduct.ok ? kotraForProduct.data.articles.filter(match) : [], { chemicalOnly, country: kotraCountry, productWords });
  const kotraCount = kotraView.shown.length;
  const sampleMode = (domestic.ok && domestic.data.mode === "sample") || (overseas.ok && overseas.data.mode === "sample") ? "sample" : undefined;
  const isSection = tab === "rules" || tab === "market" || tab === "logistics";
  // 스크랩한 기사가 원래 어느 탭 기사였는지 (2026-12-12 담당자 요청: 스크랩 탭 제목 왼쪽에 보이고 '구분 ▼'로 거른다).
  // 뉴스 탭과 같은 자리 정하기(placeAll)를 스크랩한 기사에만 다시 쓴다. KOTRA 기사는 '나라별 소식(KOTRA)'
  // 2026-12-12 담당자 요청: 원래 탭 이름은 '분야' 칸, 그 탭 안의 구분(정부 발표·반덤핑·관세 등)은 '구분' 칸에 (뉴스 탭 목록과 같은 글자)
  const scrapTabOf = useMemo(() => {
    const m = new Map<string, ScrapPlace>();
    if (!scrapPool) return m;
    if (scrapPool.kotra.ok)
      for (const a of scrapPool.kotra.data.articles) m.set(a.url, { tab: KOTRA_TAB_LABEL, kinds: a.industry ? [shortIndustry(a.industry)] : [] });
    const none: Outcome<ArticleListResult> = { ok: true, data: { mode: "db", articles: [] } };
    for (const e of placeAll(scrapPool.domestic, scrapPool.overseas, none, productWords).entries) {
      if (!m.has(e.a.url)) m.set(e.a.url, { tab: SECTIONS[e.p.section].label, kinds: placedKinds(e.a, e.p) });
    }
    return m;
  }, [scrapPool, productWords]);

  return (
    <NowContext value={now}>
    <ScrapContext value={scrapLinks}>
    {/* 화면 제목 줄 오른쪽 끝에 마지막 수집 · 수집 버튼 (2026-12-11 UI 세부 뉴스 2: 입찰 공고 화면처럼). 제목 모양은 공용 PageHead 와 같은 값,
        수집 시각을 읽은 뒤에 그려져서 page.tsx 가 아니라 여기서 그린다(불러오는 동안은 page.tsx 의 PageHead). 결과 안내 줄은 그 아래 전체 폭 */}
    <div className="mb-4 flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
      <h1 className="mr-auto text-title leading-tight font-extrabold tracking-[-0.035em] text-ink">뉴스</h1>
      <CollectionStatusInline status={status} />
      <CollectButton status={status} />
    </div>
    <CollectionStatusBar status={status} now={now} />
    <Briefing domestic={domestic} overseas={overseas} productWords={productWords} ranking={homeRanking} since={now - BRIEF_DAYS * DAY_MS} />
      {/* 한 줄: 왼쪽 탭, 오른쪽 끝에 품목·검색·기간 (2026-12-12 뉴스 6). 화면이 좁아 안 들어가면 검색 묶음이 다음 줄로 내려간다.
          2026-12-12 뉴스 8: 규제 탭처럼 카드 밖(회색 바탕 위)에 둔다. 밑줄 선은 탭 바로 아래에서 줄 전체 너비(100cqw)만큼 이어진다
          (검색 묶음이 다음 줄로 내려가도 선은 탭 아래). z-[9]: 기간 설정 상자가 아래 표 머리줄 위에 보이게, 맨 위 메뉴 줄(z-10)보다는 아래(스크롤 때 겹치지 않게) */}
      <div className="@container relative z-[9] mb-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-[1280px]:max-[1340px]:gap-x-2">
        <div className="relative isolate max-w-full min-w-0 after:absolute after:bottom-0 after:left-0 after:-z-10 after:h-px after:w-[100cqw] after:bg-line">
        <div role="tablist" aria-label="뉴스 종류" className={`min-w-0 ${TAB_LIST} ${TABS_NARROW}`}>
          {(Object.keys(SECTIONS) as SectionKey[]).map((key) => (
            <TabButton key={key} active={tab === key} onClick={() => setTab(key)} count={sectionCount(key)}>
              {SECTIONS[key].label}
            </TabButton>
          ))}
          {/* KOTRA 는 꺼 둘 수 있다 (_lib/keywords.ts 의 KOTRA_ENABLED) */}
          {KOTRA_ENABLED && (
            <TabButton active={tab === "kotra"} onClick={() => setTab("kotra")} count={kotraCount}>
              {KOTRA_TAB_LABEL}
            </TabButton>
          )}
          {scrapReady && (
            <TabButton active={tab === "scrap"} onClick={() => setTab("scrap")} count={scraps.length}>
              내 스크랩
            </TabButton>
          )}
          {/* 뉴스에게 묻기는 꺼 둘 수 있다 (_lib/chat.ts 의 NEWS_CHAT_ENABLED) */}
          {NEWS_CHAT_ENABLED && (
            <TabButton active={tab === "chat"} onClick={() => setTab("chat")}>
              뉴스에게 묻기 <span className="rounded bg-brand-sky px-1 py-px text-tag text-white">AI</span>
            </TabButton>
          )}
        </div>
        </div>
        {/* 검색칸·기간은 기사 목록 탭에서만 쓴다 */}
        {tab !== "chat" && (
          <div className={`ml-auto flex flex-wrap items-center gap-2 ${TOOLS_NARROW}`}>
            {/* 품목은 모든 기사 탭에. 나라 거르기는 표 머리줄 '나라 ▼' (2026-12-11 뉴스 3) */}
            {(isSection || tab === "kotra") && (
              <ProductPicker
                filters={productFilters}
                value={products}
                onChange={setProducts}
                chemical={tab === "kotra" ? { checked: chemicalOnly, onChange: setChemicalOnly } : undefined}
              />
            )}
            <label className="relative w-[150px] max-w-full max-[1440px]:w-[130px]" title="제목에서 찾기 (예: 요소, 관세, HS 2815)">
              <span className="sr-only">기사 검색</span>
              <SearchIcon />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="제목·HS 검색"
                className="h-8 w-full rounded-md border border-line bg-white pr-3 pl-9 text-body outline-none placeholder:text-faint focus:border-brand-sky max-[1440px]:pr-1 max-[1440px]:pl-8"
              />
            </label>
            {/* 스크랩은 기간과 상관없이 모아 두는 곳이라 기간 버튼을 두지 않는다 (제목 검색만) */}
            {tab !== "scrap" && (
              <PeriodPicker
                presets={PERIODS}
                value={period === "custom" ? null : period}
                range={custom ? { from: customFrom, to: customTo } : null}
                min={minYmd}
                max={todayYmd}
                onPreset={choosePreset}
                onRange={(from, to) => {
                  setCustomFrom(from);
                  setCustomTo(to);
                  setPeriod("custom");
                }}
                onReset={() => choosePreset("30")}
              />
            )}
          </div>
        )}
      </div>
      </div>
      {/* HS 코드로 찾을 때 어느 품목으로 거르는지 보인다 (2026-12-07 직원 입장 점검) */}
      {tab !== "chat" && hsHits.length > 0 && (
        <p className="-mt-1.5 mb-3 text-body font-semibold text-brand-sky">
          HS {search.trim()} = {hsHits.map((p) => p.name).join(", ")} 기사
        </p>
      )}

      {/* 품목을 고른 동안만 짧게 알린다 (2026-12-11: 늘 보이던 긴 안내 문구를 뺌) */}
      {(isSection || tab === "kotra") && products.length > 0 && (
        <p className="-mt-1.5 mb-3 flex flex-wrap items-center gap-2 text-body text-muted">
          <span>
            <b className="text-ink" title={products.join(", ")}>
              {productLabel}
            </b> 기사만 보는 중이에요. 탭 옆 숫자로 어느 탭에 몇 건 있는지 보세요.
          </span>
          <button type="button" onClick={() => setProducts([])} className="cursor-pointer font-semibold text-brand-sky hover:underline">
            전체 품목으로
          </button>
        </p>
      )}
    {/* 흰 카드는 표(ArticleTable)가 스스로 그린다 — 카드 안에 표를 또 넣어 상자가 두 겹으로 보이지 않게 (2026-12-12 담당자 요청, 규제·입찰 표처럼) */}
    <section aria-label="기사 목록">
      {isSection && (
        <SectionView
          key={tab}
          section={tab}
          entries={beforeCountry.filter((e) => e.p.section === tab)}
          placeOf={placed.placeOf}
          mode={sampleMode}
          text={q.text}
          product={productLabel}
          country={country}
          onCountry={setCountry}
          productWords={productWords}
        />
      )}
      {KOTRA_ENABLED && tab === "kotra" && (
        <KotraCard
          result={kotraForProduct}
          view={kotraView}
          filtering={isFiltering(q) || products.length > 0}
          days={kotraDays}
          productWords={productWords}
          chemicalOnly={chemicalOnly}
          onCountry={setKotraCountry}
        />
      )}
      {scrapReady && tab === "scrap" && <ScrapView scraps={scraps} text={q.text} tabOf={scrapTabOf} />}
      {/* 대화창은 다른 탭을 보고 와도 대화가 남도록 늘 그려 두고 감추기만 한다 */}
      {NEWS_CHAT_ENABLED && (
        <div hidden={tab !== "chat"} className={`${CARD} p-4`}>
          <NewsChat />
        </div>
      )}
    </section>
    {/* 출처와 이용 조건은 규제 탭처럼 카드 밖 맨 아래에(2026-12-11 UI 세부) */}
    {tab !== "chat" && <SourcesFooter />}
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

/** 수집 버튼이 띄우는 팝업: 6시간 제한이라 먼저 묻기(ask) 또는 결과 안내(notice) */
type CollectPopup = { kind: "ask"; nextAt: number } | { kind: "notice"; result: CollectNowResult };

function CollectButton({ status }: { status: CollectionStatus[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [popup, setPopup] = useState<CollectPopup | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  // 팝업을 닫으면 수집 버튼으로 포커스를 돌려준다. 수집 중에는 버튼이 잠겨 있어, 풀린 뒤에 돌려준다
  // (그 사이 다른 곳을 눌렀으면 옮기지 않는다)
  const returnFocus = useRef(false);
  useEffect(() => {
    if (!returnFocus.current || pending || popup) return;
    returnFocus.current = false;
    if (document.activeElement === document.body) button.current?.focus({ preventScroll: true });
  }, [pending, popup]);

  // 2026-12-12 뉴스 7: 버튼 옆 글씨·결과 띠 대신 팝업. NewsData(국내·해외·중국 기사)를 아직 못 받는 때면 누르기 전에 묻는다.
  // 화면을 오래 열어 둬도 맞게, 화면을 만든 시각이 아니라 누른 시각으로 본다
  function onClick() {
    setToast(null);
    const nextAt = nextNewsDataAt(status, Date.now());
    if (nextAt) setPopup({ kind: "ask", nextAt });
    else collect();
  }

  function collect() {
    returnFocus.current = true;
    setPopup(null);
    startTransition(async () => {
      try {
        const r = await collectNewsNow();
        if (r.kind === "done") setToast(r.message);
        else setPopup({ kind: "notice", result: r });
      } catch {
        // 인터넷이 끊기거나 서버가 다시 시작되면 결과만 못 받고, 수집은 서버에서 끝났을 수 있다.
        // 그래서 "다시 누르라"(10분 안에는 막힘) 대신 새 화면과 수집 상태를 확인하게 안내하고, 화면을 한 번 새로 읽는다.
        setPopup({
          kind: "notice",
          result: {
            ok: false,
            kind: "failed",
            message:
              "수집 결과를 받지 못했습니다(인터넷 연결이 끊겼거나 서버가 응답하지 않음). 수집은 서버에서 끝났을 수 있으니, 1~2분 뒤 화면을 새로고침해 \"수집 상태\"를 확인해 주세요.",
          },
        });
      }
      router.refresh();
    });
  }

  function closePopup() {
    returnFocus.current = true;
    setPopup(null);
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={onClick}
        disabled={pending}
        // 2026-12-11 UI 세부(뉴스 1): 작게(높이 28px) · 글자 "수집", 돌아가는 화살표는 그대로. 뉴스 2: 남색 → 짙은 회색(마우스 올리면 옅은 회색 바탕)
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#4b5263] bg-white px-2.5 text-sub font-semibold text-[#4b5263] hover:bg-[#f1f3f7] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky disabled:cursor-wait disabled:opacity-60 disabled:hover:bg-white"
      >
        <RefreshIcon spinning={pending} />
        {pending ? "수집 중… (1~2분)" : "수집"}
      </button>
      {popup?.kind === "ask" && (
        <CollectDialog
          key="ask"
          title="다시 받기"
          body="사용량 제한으로 NewsData는 불러오지 못합니다. 그래도 다시 받기 하시겠습니까?"
          small={[
            `국내·해외·중국 기사(NewsData)는 ${formatSeoulDateTime(new Date(popup.nextAt).toISOString()).slice(11)} 이후에 받을 수 있습니다.`,
            "정부 보도자료·KOTRA·경제지는 지금 받습니다.",
          ]}
          cancel="아니오"
          confirm="예"
          onConfirm={collect}
          onClose={closePopup}
        />
      )}
      {popup?.kind === "notice" && (
        <CollectDialog
          key="notice"
          title={popup.result.kind === "cooldown" ? "다시 받기" : "수집 결과"}
          body={popup.result.message}
          small={popup.result.kind === "cooldown" ? ["지금 보이는 기사는 마지막으로 수집한 것입니다."] : []}
          confirm="확인"
          onClose={closePopup}
        />
      )}
      {toast && <CollectToast key={toast} message={toast} onClose={() => setToast(null)} />}
    </>
  );
}

// ───────── 관세·규제 / 시장·수급 / 물류 탭 (2026-12-10) ─────────

function isKotraTrade(a: NewsArticle): boolean {
  return !!a.topic && KOTRA_TRADE_INFO_TYPES.includes(a.topic);
}

/** KOTRA 무역 기사 중 관세·규제·물류 탭에도 올릴 무역 조치 말 */
const KOTRA_TRADE_MEASURE_WORDS = ["관세", "반덤핑", "덤핑", "수출통제", "수출 통제", "수입규제", "수입 규제", "통관", "물류비", "운송비", "화물", "세이프가드"];

/**
 * KOTRA 무역 기사를 관세·규제·물류 탭에도 올릴지: 회사 품목·화학 관련이거나, 회사와 먼 산업만 다루지 않는 무역 조치 기사.
 * 회사와 먼 산업은 국내 공통 제외어·거래국 무역과 같은 한 목록 (OTHER_INDUSTRY_WORDS, 2026-12-10).
 * 예: "미 첨단 반도체 수출통제 강화"는 빼고, 회사 품목·화학 관련 말이 있으면 남긴다.
 */
function isKotraTradeRelevant(a: NewsArticle, productWords: string[]): boolean {
  if (isRelated(a, productWords)) return true;
  if (OTHER_INDUSTRY_WORDS.some((w) => a.title.includes(w))) return false;
  return KOTRA_TRADE_MEASURE_WORDS.some((w) => a.title.includes(w));
}

/** 화면 위 "지역" 거르기 */

type PlacedEntry = { a: NewsArticle; p: Placed };

/**
 * 국내·해외·중국·KOTRA 기사를 탭·버튼·지역에 놓는다 (board-sections.ts 규칙). 최신순.
 * placeOf: 기사 → 놓인 자리 (목록에서 지역 꼬리표·버튼 꼬리표를 붙일 때 쓴다)
 */
function placeAll(
  domestic: Outcome<DomesticResult>,
  overseas: Outcome<ArticleListResult>,
  kotra: Outcome<ArticleListResult>,
  productWords: string[],
): { entries: PlacedEntry[]; placeOf: WeakMap<NewsArticle, Placed> } {
  const entries: PlacedEntry[] = [];
  const add = (a: NewsArticle, p: Placed | null) => p && entries.push({ a, p });
  if (domestic.ok) {
    for (const g of domestic.data.issues) for (const a of g.articles) add(a, placeDomestic(a, g.label, false));
    for (const g of domestic.data.products) for (const a of g.articles) add(a, placeDomestic(a, g.label, true));
  }
  if (overseas.ok) for (const a of overseas.data.articles) add(a, placeOverseas(a));
  if (kotra.ok) for (const a of kotra.data.articles) add(a, placeKotra(a, isKotraTrade(a) && isKotraTradeRelevant(a, productWords)));
  entries.sort((x, y) => y.a.publishedAt.localeCompare(x.a.publishedAt));
  const placeOf = new WeakMap<NewsArticle, Placed>();
  for (const e of entries) if (!placeOf.has(e.a)) placeOf.set(e.a, e.p);
  return { entries, placeOf };
}

/**
 * 한 탭(관세·규제 등)의 기사 표. 국내·해외·중국 기사를 함께, 머리줄에서 나라·구분 거르기와 날짜 정렬(2026-12-11 UI 세부 뉴스 3).
 * 분류 단추 줄은 머리줄 '구분 ▼'로 옮겼다. 바꾸면 1쪽부터 다시 보인다(MoreList 를 새로 그림).
 */
function SectionView({
  section,
  entries,
  placeOf,
  mode,
  text,
  product,
  country,
  onCountry,
  productWords,
}: {
  section: SectionKey;
  /** 이 탭의 기사(검색·기간·품목으로 거른 뒤, 나라는 거르기 전) */
  entries: PlacedEntry[];
  placeOf: WeakMap<NewsArticle, Placed>;
  mode?: SourceMode;
  text: string;
  /** 고른 품목("요소 외 2"). 전체면 빈 글자 */
  product: string;
  country: string;
  onCountry: (v: string) => void;
  /** 회사 품목 이름들 (회사 관련 기사 표시에 쓴다) */
  productWords: string[];
}) {
  const [button, setButton] = useState(ALL);
  const [sort, setSort] = useState<DateSort>(SORT_NEW);
  const def = SECTIONS[section];
  const noKind = def.buttons.length === 0;
  const countryOfA = (a: NewsArticle) => countryOf(a, placeOf.get(a));
  const inButton = (e: PlacedEntry, name: string) => e.p.button === name || !!e.p.also?.includes(name);
  const byCountry = country === ALL ? entries : entries.filter((e) => countryOfA(e.a) === country);
  const byButton = button === ALL ? entries : entries.filter((e) => inButton(e, button));
  // 머리줄 메뉴 건수: 구분 메뉴는 고른 나라 안에서, 나라 메뉴는 고른 구분 안에서 센다(같은 기사는 하나로)
  const kindOptions: HeadOption[] = [
    { value: ALL, label: ALL, count: uniqueByUrl(byCountry.map((e) => e.a)).length },
    ...def.buttons
      .map((b) => ({ value: b.name, label: b.name, count: uniqueByUrl(byCountry.filter((e) => inButton(e, b.name)).map((e) => e.a)).length }))
      .filter((o) => o.count > 0 || o.value === button),
  ];
  const countryOptions = countryMenu(uniqueByUrl(byButton.map((e) => e.a)).map(countryOfA), country);
  // 회사 품목 기사는 초록 '회사 품목' 표시로 눈으로 찾는다(2026-12-11: 순서는 날짜가 먼저).
  // 날짜(시각까지)가 같으면 예전 순서: 관세·규제 탭의 반덤핑 판정 → 회사 품목 → 화학 관련 → 나머지
  const related = (a: NewsArticle) => isRelated(a, productWords);
  const isProduct = (a: NewsArticle) => hasProductWord(a, productWords);
  const rank = (a: NewsArticle) => (section === "rules" && isAntiDumping(a) ? 0 : isProduct(a) ? 1 : related(a) ? 2 : 3);
  const mark = (a: NewsArticle): Mark => (isProduct(a) ? "product" : related(a) ? "related" : undefined);
  const shown = uniqueByUrl((button === ALL ? byCountry : byCountry.filter((e) => inButton(e, button))).map((e) => e.a)).sort(
    (x, y) => byDate(sort, x.publishedAt, y.publishedAt) || rank(x) - rank(y),
  );
  const what = [product, country === ALL ? "" : country, button === ALL ? def.label : button].filter(Boolean).join(" ");
  return (
    <NewsCard
      tag=""
      tagClass=""
      title={def.label}
      sub=""
      mode={mode}
      footer={null}
      head={{
        country: <HeadMenu label="나라" value={country} defaultValue={ALL} options={countryOptions} onChange={onCountry} />,
        // 분류가 없는 탭(물류)은 구분 칸을 두지 않는다 (2026-12-12)
        noKind,
        kind: def.buttons.length > 0 ? <HeadMenu label="구분" value={button} defaultValue={ALL} options={kindOptions} onChange={setButton} /> : undefined,
        date: <DateSortMenu value={sort} onChange={setSort} />,
      }}
    >
      {shown.length === 0 ? (
        <EmptyNote
          text={text}
          what={`${what} 기사가`}
          hint={!product && country === ALL ? undefined : "'품목'이나 표 머리줄 '나라'를 '전체'로 바꾸면 다른 소식도 볼 수 있습니다."}
        />
      ) : (
        <MoreList
          key={`${button}|${country}|${sort}`}
          items={shown}
          pageSize={WIDE_PAGE_SIZE}
          render={(a) => <PlacedItem key={a.url} a={a} p={placeOf.get(a)} showButton={button === ALL} mark={mark(a)} noKind={noKind} />}
        />
      )}
    </NewsCard>
  );
}

/** 날짜 정렬(2026-12-11 뉴스 3: 표 머리줄 '날짜 ▼'). 기본은 최신 순 */
type DateSort = "new" | "old";
const SORT_NEW: DateSort = "new";
const DATE_SORT_OPTIONS: HeadOption[] = [
  { value: "new", label: "최신 순" },
  { value: "old", label: "오래된 순" },
];
const timeOf = (iso?: string | null) => (iso ? Date.parse(iso) || 0 : 0);
/** 날짜 비교: 최신 순이면 늦은 날이 앞 */
function byDate(sort: DateSort, x?: string | null, y?: string | null): number {
  return sort === "new" ? timeOf(y) - timeOf(x) : timeOf(x) - timeOf(y);
}
function DateSortMenu({ value, onChange }: { value: DateSort; onChange: (v: DateSort) => void }) {
  return <HeadMenu label="날짜" sort value={value} defaultValue={SORT_NEW} options={DATE_SORT_OPTIONS} onChange={(v) => onChange(v as DateSort)} />;
}

/** 나라 메뉴 항목: 전체 + 목록에 있는 나라(한국 → 해외 → 중국 → 미국 → EU → 나머지 가나다 순)와 건수. 고른 나라는 0건이어도 남긴다 */
const COUNTRY_ORDER = ["한국", "해외", "중국", "미국", "EU"];
function countryMenu(countries: string[], selected: string): HeadOption[] {
  const counts = new Map<string, number>();
  for (const c of countries) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  if (selected !== ALL && !counts.has(selected)) counts.set(selected, 0);
  const order = (c: string) => (COUNTRY_ORDER.includes(c) ? COUNTRY_ORDER.indexOf(c) : COUNTRY_ORDER.length);
  const names = [...counts.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b, "ko"));
  return [{ value: ALL, label: ALL, count: countries.length }, ...names.map((c) => ({ value: c, label: c, count: counts.get(c) }))];
}

/**
 * 화면에 보이는 나라 이름(2026-12-11 UI 세부 뉴스 2: "한국 언론" → "한국"처럼 "언론"을 뺌).
 * 저장·거르기에 쓰는 값(국내·해외·중국 원문)과 _lib/board-sections.ts 의 REGION_LABEL 은 그대로 두고 화면 글자만 여기서 바꾼다.
 */
const COUNTRY_LABEL: Record<string, string> = { 국내: "한국", 해외: "해외", "중국 원문": "중국" };

/** 표 나라 칸 값: 언론은 한국·해외·중국, 정부 발표는 한국·미국·EU, KOTRA 는 그 나라 (나라 거르기도 이 값으로) */
function countryOf(a: NewsArticle, p?: Placed): string {
  if (a.source === "gov") return a.country ?? (p?.region === "국내" ? "한국" : "");
  if (a.source === "kotra") return a.country ?? "";
  return COUNTRY_LABEL[p?.region ?? ""] ?? "";
}

/** 회사 품목 기사 표시 (모든 기사 탭 공통). 2026-12-12: 양옆이 둥근 긴 타원, 바탕은 홈 배차의 '배송실패'와 같은 연한 분홍(#fdebf1), 글씨는 검은색(2026-12-12 담당자 요청) */
function CompanyBadge({ label = "회사 품목" }: { label?: string }) {
  return <span className="shrink-0 rounded-full bg-[#fdebf1] px-2 py-px text-tag font-bold text-ink">{label}</span>;
}

/** 화학·원료 일반 말이 있는 기사 표시 (회사 품목보다 한 단계 약함). 바탕은 환경설정의 연두(톱니 아이콘 칸 #e6f4df, 켜기 단추 #5fb63f 계열), 글씨는 검은색 (2026-12-12 담당자 요청) */
function ChemBadge({ label }: { label: string }) {
  return <span className="shrink-0 rounded-full bg-[#e6f4df] px-2 py-px text-tag font-bold text-ink">{label}</span>;
}

/**
 * 탭 목록의 기사 한 건. 앞에 지역 꼬리표(국내·해외·중국 원문·KOTRA)를 붙인다.
 * 국내 기사는 제목·언론사·날짜만(예전 국내 칸과 같게), 해외·중국 기사는 한국어 번역 제목을 크게, 원문은 아래(중국) 또는 마우스를 올리면(영어).
 */
type Mark = "product" | "related" | undefined;

/** 구분 칸 분류 이름들(정부 발표 빼고). 뉴스 탭 목록과 스크랩 탭이 같이 쓴다 */
function placedCats(a: NewsArticle, p?: Placed): string[] {
  const domestic = p?.region === "국내";
  const productTag = p?.button === BTN_PRODUCT ? (domestic ? a.category : a.product) : undefined;
  // 구분 칸: 분류 이름 하나(2026-12-11 뉴스 3: 정부 발표는 정부 발표에만). 품목 소식은 품목 이름을 옆에
  return [...new Set([p?.button, ...(p?.also ?? []), productTag].filter((x): x is string => !!x && x !== BTN_GOV))];
}

/** 구분 칸에 보이는 이름들(정부 발표 포함, 보이는 순서) */
function placedKinds(a: NewsArticle, p?: Placed): string[] {
  return [...(a.source === "gov" ? [BTN_GOV] : []), ...placedCats(a, p)];
}

function PlacedItem({ a, p, mark, noKind }: { a: NewsArticle; p?: Placed; showButton: boolean; mark?: Mark; noKind?: boolean }) {
  const domestic = p?.region === "국내";
  const gov = a.source === "gov";
  const country = countryOf(a, p);
  const cats = placedCats(a, p);
  return (
    <ArticleItem
      // 네이버 기사는 약관상 스크랩하지 않는다
      article={domestic && a.source === "naver" ? undefined : a}
      href={a.url}
      // 국내 기사는 제목 그대로, 해외·중국 기사는 한국어 번역 제목(원문은 마우스를 올리면)
      title={domestic ? a.title : (a.titleKo ?? a.title)}
      original={!domestic && a.titleKo ? a.title : undefined}
      country={country}
      kind={<KindText gov={gov} cats={cats} />}
      kindText={[gov ? BTN_GOV : "", ...cats].filter(Boolean).join(" · ")}
      noKind={noKind}
      // 목록 앞쪽에 모인 회사 관련 기사는 초록 '회사 품목' 표시로 구분한다 (2026-12-11: 날짜순이 아닌 이유가 화면에서 보이게)
      badges={mark === "product" ? <CompanyBadge label="회사 품목" /> : undefined}
      press={pressText(a)}
      // 날짜만(2026-12-11 뉴스 3: 시각은 뺌)
      when={formatDate(a.publishedAt)}
    />
  );
}

/** 구분 칸 글자: 모두 같은 보통 굵기 검은 글씨(2026-12-12 담당자 요청: "정부 발표" 굵게 뺌). 넘치면 …(전체는 칸에 마우스를 올리면) */
function KindText({ gov, cats }: { gov: boolean; cats: string[] }) {
  return <span className="min-w-0 truncate text-body text-ink">{[...(gov ? [BTN_GOV] : []), ...cats].join(" · ")}</span>;
}

/** KOTRA 소식의 4개 나라 밖 기사 묶음 이름 */
const OTHER_COUNTRIES = "그 밖의 나라";

/** KOTRA 탭 표에 보일 기사(날짜 정렬 전)와 나라 메뉴. 탭 옆 숫자와 표가 같은 목록을 쓴다 */
type KotraView = { country: string; countries: [string, number][]; total: number; shown: NewsArticle[]; /** "화학 관련만"을 풀면 더 보이는 건수 */ hidden: number };

function kotraList(articles: NewsArticle[], o: { chemicalOnly: boolean; country: string; productWords: string[] }): KotraView {
  const pool = o.chemicalOnly ? articles.filter((a) => isKotraCompanyRelated(a, o.productWords)) : articles;
  // 나라 버튼은 늘 중국 → 인도 → 베트남 → 미국 순서로 보인다.
  // 품목 이름 검색으로 들어온 다른 나라 기사(예: 알제리 요소비료)는 "그 밖의 나라"로 묶는다.
  const isOther = (a: NewsArticle) => !KOTRA_COUNTRIES.includes(a.country ?? "");
  const others = uniqueByUrl(pool.filter(isOther)).length;
  // "그 밖의 나라"를 고른 뒤 그 기사가 없어지면 메뉴에서도 사라지므로 전체로 돌린다
  const country = o.country === OTHER_COUNTRIES && others === 0 ? ALL : o.country;
  const pick = (list: NewsArticle[]) =>
    uniqueByUrl(country === ALL ? list : list.filter((a) => (country === OTHER_COUNTRIES ? isOther(a) : a.country === country)));
  const shown = pick(pool);
  return {
    country,
    countries: [
      ...KOTRA_COUNTRIES.map((c): [string, number] => [c, uniqueByUrl(pool.filter((a) => a.country === c)).length]),
      ...(others > 0 ? [[OTHER_COUNTRIES, others] as [string, number]] : []),
    ],
    total: uniqueByUrl(pool).length,
    shown,
    hidden: o.chemicalOnly ? pick(articles).length - shown.length : 0,
  };
}

function KotraCard({
  result,
  view,
  filtering,
  days,
  productWords,
  chemicalOnly,
  onCountry,
}: {
  result: Outcome<ArticleListResult>;
  view: KotraView;
  /** 품목·검색·기간으로 거르는 중인지 (빈 목록 안내 문구를 고를 때 쓴다) */
  filtering: boolean;
  days: number;
  productWords: string[];
  /** 품목 고르기의 "화학 관련만" */
  chemicalOnly: boolean;
  onCountry: (country: string) => void;
}) {
  const [sort, setSort] = useState<DateSort>(SORT_NEW);
  const related = (a: NewsArticle) => isKotraCompanyRelated(a, productWords);
  // 날짜 순. 같은 시각이면 회사 품목 → 화학 분야 → 나머지 (2026-12-11 뉴스 3)
  const rank = (a: NewsArticle) => (isRelated(a, productWords) ? 0 : related(a) ? 1 : 2);
  const shown = [...view.shown].sort((a, b) => byDate(sort, a.publishedAt, b.publishedAt) || rank(a) - rank(b));

  return (
    <NewsCard
      tag="KOTRA"
      tagClass="bg-[#eaf5ee] text-[#1f7a43]"
      title="KOTRA 소식"
      sub={`최근 ${days}일 · ${KOTRA_COUNTRIES.join("·")} (다른 나라는 회사 품목 기사만) · 해외시장뉴스와 단신속보 · 위에는 '회사 품목'(제목에 회사 품목)과 '화학 분야'(KOTRA가 화학으로 분류) 기사${savedNote(result)}`}
      mode={result.ok ? result.data.mode : undefined}
      // 나라 단추 줄은 2026-12-11 뉴스 3 에서 표 머리줄 '나라 ▼'로, '화학 관련만'은 2026-12-12 뉴스 9 에서 품목 고르기 상자 안으로 옮김
      head={{
        country: (
          <HeadMenu
            label="나라"
            value={view.country}
            defaultValue={ALL}
            options={[{ value: ALL, label: ALL, count: view.total }, ...view.countries.map(([c, n]) => ({ value: c, label: c, count: n }))]}
            onChange={onCountry}
          />
        ),
        date: <DateSortMenu value={sort} onChange={setSort} />,
      }}
      footer="출처: KOTRA 해외시장뉴스 · KOTRA 단신속보뉴스"
    >
      {!result.ok ? (
        <ErrorNote message={result.error} />
      ) : shown.length === 0 ? (
        <EmptyNote
          message={
            view.hidden > 0
              ? `회사 품목·화학 분야 기사가 없습니다. 위 품목 고르기에서 "화학 관련만"을 풀면 ${view.hidden}건이 보입니다.`
              : filtering
                ? undefined
                : `최근 ${days}일 동안 수집된 ${KOTRA_COUNTRIES.join("·")} 소식이 없습니다.`
          }
        />
      ) : (
        <MoreList key={`${view.country}|${sort}|${chemicalOnly}`} items={shown} pageSize={WIDE_PAGE_SIZE} render={(a) => (
          <ArticleItem
            key={a.url}
            article={a}
            href={a.url}
            title={a.title}
            breaking={isBreaking(a)}
            // 나라 칸: KOTRA 기사의 나라, 구분 칸: KOTRA 산업 분류(짧게, 전체는 마우스를 올리면)
            country={a.country ?? ""}
            kind={<KindText gov={false} cats={a.industry ? [shortIndustry(a.industry)] : []} />}
            kindText={(a.industry ?? "").split(",").map((x) => x.trim()).filter(Boolean).join(" · ")}
            badges={
              <>
                {isBreaking(a) && <BreakingBadge small />}
                {/* 초록 "회사 품목"은 제목에 회사 품목·관련 말이 있을 때만, KOTRA 가 화학으로 분류한 기사는 노랑 "화학 분야" (2026-12-04, 2026-12-11) */}
                {isRelated(a, productWords) ? (
                  <CompanyBadge label="회사 품목" />
                ) : related(a) ? (
                  <ChemBadge label="화학 분야" />
                ) : null}
              </>
            }
            press={pressText(a)}
            when={formatDate(a.publishedAt)}
          />
        )}
        />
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
const WIDE_PAGE_SIZE = 10; // 2026-12-11: 6건이면 시장·수급이 17쪽이라 15건으로 → 같은 날 표 모양(한 줄·1열)으로 바꾸며 10건

/**
 * 기사 목록을 4건씩 쪽으로 나눠 보여 준다 (아래에 "« ‹ 1 2 3 › »" 쪽 번호, 모양은 공용 lib/shared/pager: UI 통일 7단계).
 * 2026-12-04 팀 의견(김민정): "더 보기"로 계속 늘리는 것보다 쪽 넘기기가 보기 편하다.
 * 목록이 바뀌면(품목·검색어·기간을 바꾸면) 1쪽부터 다시 보여 준다.
 */
function MoreList({
  items: given,
  render,
  pageSize = PAGE_SIZE,
}: {
  items: NewsArticle[];
  render: (a: NewsArticle) => React.ReactNode;
  pageSize?: number;
}) {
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
  // 화살표: 누를 수 없으면 자리는 두고 옅게(aria-disabled), 마우스를 올리면 안내
  const arrow = (to: number, label: string, text: string, disabled: boolean) => (
    <button type="button" aria-label={label} title={label} aria-disabled={disabled || undefined} disabled={disabled} onClick={() => go(to)} className={disabled ? PAGER_DISABLED : PAGER_IDLE}>
      {text}
    </button>
  );
  return (
    <>
      {/* 기사들은 칸 위쪽에, 쪽 번호는 칸 아래 테두리 바로 위에 붙인다 (2026-12-04: 나란한 두 칸의 쪽 번호 높이를 맞추기) */}
      <li className="min-w-0">
        <ul>
          {items.slice(current * pageSize, (current + 1) * pageSize).map(render)}
        </ul>
      </li>
      {pages === 1 && <TotalLine count={items.length} />}
      {pages > 1 && (
        <li className="mt-auto py-3">
          <nav aria-label="쪽 넘기기" className={`flex-wrap justify-center ${PAGER_ROW}`}>
            {arrow(0, "첫 쪽", "«", current === 0)}
            {arrow(current - 1, "이전 쪽", "‹", current === 0)}
            {pageItems(current + 1, pages).map((n, k) =>
              n === null ? (
                <span key={`gap-${k}`} className={`${PAGER_BOX} text-ink`} aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  key={n}
                  type="button"
                  aria-current={n - 1 === current ? "page" : undefined}
                  aria-label={`${n}쪽`}
                  onClick={() => go(n - 1)}
                  className={n - 1 === current ? PAGER_CURRENT : PAGER_IDLE}
                >
                  {n}
                </button>
              ),
            )}
            {arrow(current + 1, "다음 쪽", "›", current === pages - 1)}
            {arrow(pages - 1, "끝 쪽", "»", current === pages - 1)}
            <span className="ml-2 text-sub text-muted">총 {items.length}건</span>
          </nav>
        </li>
      )}
    </>
  );
}

/** 1쪽뿐이라 쪽 넘김이 없을 때 표 아래에 보이는 "총 N건" (쪽 넘김 옆과 같은 글자. 2026-12-12 뉴스 6: 건수는 여기 한 곳만) */
function TotalLine({ count }: { count: number }) {
  return <li className="py-3 text-center text-sub text-muted">총 {count}건</li>;
}

/** 기사 칸 하나: 머리(제목. 건수는 2026-12-12 뉴스 6 부터 표 아래 "총 N건" 한 곳만) · 버튼 줄 · 기사 목록(넓은 화면에서는 칸 안에서 스크롤) · 출처 문구 */
function NewsCard(props: {
  tag: string;
  tagClass: string;
  title: string;
  sub: string;
  mode?: SourceMode;
  footer: React.ReactNode;
  /** 칸 맨 아래에 붙는 안내 (기사 목록 밖) */
  bottomNote?: React.ReactNode;
  /** 표 머리줄의 나라·구분·날짜 메뉴(없으면 글자만) */
  head?: TableHead;
  children: React.ReactNode;
}) {
  // 2026-12-03 팀 의견: 칸 머리의 출처 꼬리표·설명 줄·칸 아래 출처 글씨는 보이지 않는다.
  // 출처와 이용 조건은 화면 맨 아래 "출처와 이용 조건"에 모았다. (tag·sub·footer 값은 받기만 한다)
  // 2026-12-11 UI 세부(뉴스 1): 카드 안 카드(둥근 테두리 상자)를 없애고, 바깥 카드 안에 바로 표(머리줄 + 한 줄짜리 기사)를 둔다. 오른쪽 상세 칸은 없다.
  return (
    <div className="flex min-w-0 flex-col">
      {/* 칸 이름은 바로 위 탭과 같은 말이라 화면에서는 뺐다(2026-12-12 뉴스 8: 카드가 표 머리줄부터 시작). 화면 읽기 프로그램에는 남긴다 */}
      <h2 className="sr-only">{props.title}</h2>
      {props.mode === "sample" && (
        <div className="pb-2">
          <span className="rounded-md border border-[#e0a100] bg-[#fff7e0] px-1.5 py-0.5 text-body font-semibold text-[#7a5200]">
            샘플 데이터 (저장된 기사 없음)
          </span>
        </div>
      )}
      <ArticleTable head={props.head}>
        <ul className="flex flex-col">{props.children}</ul>
      </ArticleTable>
      {props.bottomNote && <div>{props.bottomNote}</div>}
    </div>
  );
}

/**
 * 기사 표의 칸: 제목(언론사) | 나라 | 구분 | 날짜 | 스크랩 (2026-12-11 UI 세부, 규제·입찰 표처럼; 뉴스 2 칸 순서, 뉴스 3 언론사를 제목 옆으로·날짜만).
 * 머리줄과 기사 줄이 같이 쓴다. 제목 칸이 남는 폭을 모두 쓴다.
 */
const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_48px_104px_84px_88px] items-center gap-x-12 px-4 max-[1280px]:gap-x-6"; // 2026-12-12: 칸 너비를 글자에 맞추고(나라 48·구분 104·날짜 84) 칸 사이 48px로, 나라·구분·날짜 사이 빈 칸이 비슷하게(약 70px)
/** 구분이 없는 탭(물류)의 칸: 구분 칸을 빼고 나라를 날짜 바로 왼쪽으로. 날짜·스크랩 위치는 다른 탭과 같다 (2026-12-12 담당자 요청) */
const ROW_GRID_NO_KIND = "grid grid-cols-[minmax(0,1fr)_48px_84px_88px] items-center gap-x-12 px-4 max-[1280px]:gap-x-6";

/**
 * 900px 미만(태블릿·휴대폰): 한 줄 = 두 단(2026-12-12 뉴스 11). 첫 단 제목(최대 2줄), 둘째 단 "언론사 · 나라 · 구분 · 날짜"(ItemMeta)와 스크랩.
 * 머리줄과 나라·구분·날짜 칸은 숨긴다(CELL). 900px 이상은 위 칸 그대로
 */
const ROW_STACK = "max-[900px]:flex max-[900px]:flex-wrap max-[900px]:gap-x-2 max-[900px]:gap-y-0.5 max-[900px]:py-2.5";
const CELL = "max-[900px]:hidden";
const TITLE_STACK = "max-[900px]:line-clamp-2 max-[900px]:whitespace-normal";

/** 900px 미만 둘째 단의 작은 회색 글씨. 빈 값은 건너뛰고, 길면 앞쪽(언론사·나라·구분)만 줄고 날짜는 늘 보인다 */
function ItemMeta({ parts, when }: { parts: string[]; when: string }) {
  const text = parts.filter(Boolean).join(" · ");
  return (
    <span className="flex min-w-0 flex-1 text-sub text-muted min-[900px]:hidden">
      {text && <span className="min-w-0 truncate">{text}</span>}
      {when && <span className="flex-none whitespace-pre tabular-nums">{text ? ` · ${when}` : when}</span>}
    </span>
  );
}

/** 구분 칸: 글자가 잘렸거나 줄여 적었을 때만("외 2") 마우스를 올리면 전체 구분이 보인다 (2026-12-12 뉴스 11) */
function KindCell({ full, children }: { full: string; children: React.ReactNode }) {
  return (
    <span
      onMouseEnter={(e) => {
        const cell = e.currentTarget;
        const text = cell.firstElementChild;
        const cut = text != null && (text.scrollWidth > text.clientWidth || text.textContent !== full);
        cell.title = cut ? full : "";
      }}
      className="flex min-w-0 items-center overflow-hidden whitespace-nowrap max-[900px]:hidden"
    >
      {children}
    </span>
  );
}

/**
 * 탭 줄을 한 줄에 넣기(2026-12-12 뉴스 11): 1280~1439px 에서만 탭·기간 버튼의 좌우 여백을 줄인다. 글자 크기·1440px 이상 모양은 그대로.
 * 공용 탭 모양(lib/shared/tab-style)은 고치지 않고 여기서만 덮는다
 */
const TABS_NARROW = "min-[1280px]:max-[1440px]:[&>button]:px-2 min-[1280px]:max-[1340px]:gap-0 min-[1280px]:max-[1340px]:[&>button]:gap-1 min-[1280px]:max-[1340px]:[&>button]:px-1.5";
const TOOLS_NARROW = "min-[1280px]:max-[1340px]:gap-1.5 min-[1280px]:max-[1340px]:[&_[role=group]_button]:px-1.5";

/** 표 머리줄 칸에 둘 메뉴 (없으면 칸 이름 글자만) */
type TableHead = {
  country?: React.ReactNode;
  kind?: React.ReactNode;
  date?: React.ReactNode;
  /** 기사 칸 앞에 붙는 작은 칸의 머리줄 글자(스크랩 탭의 "분야"). 있으면 "기사"가 그 칸 오른쪽, 기사 제목 위에 온다 */
  lead?: React.ReactNode;
  /** 구분 칸을 두지 않는다(분류가 없는 물류 탭) */
  noKind?: boolean;
};

/** 스크랩 탭 기사 칸 앞의 분야(원래 탭 이름) 칸 폭. 머리줄 "분야"와 줄의 탭 이름이 같이 쓴다 */
const LEAD_COL = "mr-2 w-[104px] shrink-0";

/**
 * 기사 표: 머리줄 + 목록. 표 자체가 흰 카드라 머리줄이 카드 테두리에 바로 붙는다(2026-12-12). 좁은 화면(900px 미만)에서는 머리줄을 숨기고 줄마다 두 단으로 보인다(ROW_STACK).
 * 머리줄 메뉴 상자가 잘리지 않게 옆으로 밀기(overflow)를 두지 않는다.
 */
/** 흰 카드 모양 (공용 rounded-card·shadow-card) */
const CARD = "rounded-card shadow-card border border-line bg-white";

function ArticleTable({ head = {}, children }: { head?: TableHead; children: React.ReactNode }) {
  return (
    <div className={CARD}>
      <div>
        {/* 언론사(제목 옆)·스크랩 칸은 머리줄 글자를 비운다(2026-12-11 뉴스 2·3) */}
        <div className={`${head.noKind ? ROW_GRID_NO_KIND : ROW_GRID} ${CELL} h-10 rounded-t-card border-b border-line bg-[#f3f5f9] text-sub font-semibold text-muted`}>
          {/* 2026-12-12 담당자 요청: "제목" → "기사". 스크랩 탭은 앞에 "분야" 칸을 두고 "기사"를 제목 위에 맞춘다 */}
          {head.lead ? (
            <span className="flex min-w-0">
              <span className={LEAD_COL}>{head.lead}</span>
              <span>기사</span>
            </span>
          ) : (
            <span>기사</span>
          )}
          <span className="min-w-0">{head.country ?? "나라"}</span>
          {!head.noKind && <span className="min-w-0">{head.kind ?? "구분"}</span>}
          <span className="min-w-0">{head.date ?? "날짜"}</span>
          <span />
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * 기사 한 건 = 표 한 줄(2026-12-11 UI 세부): 제목(굵게 한 줄, 넘치면 …) 언론사 | 나라 | 구분 | 날짜 | 스크랩.
 * 언론사는 제목 바로 뒤에 작게, 제목이 길면 제목만 줄고 언론사는 늘 보인다(뉴스 3). 회사 품목 등 표시는 제목과 언론사 사이(2026-12-12).
 * 제목을 누르면 원문이 새 창으로 열린다. 전체 제목과 영어·중국어 원문은 제목에 마우스를 올리면 보인다.
 */
function ArticleItem({
  href,
  title,
  original,
  country,
  kind,
  kindText,
  badges,
  press,
  when,
  breaking = false,
  noKind = false,
  article,
}: {
  /** 스크랩할 때 저장할 기사 (없으면 스크랩 버튼을 두지 않는다) */
  article?: NewsArticle;
  href: string;
  title: string;
  original?: string;
  /** 나라 칸: 한국·해외·중국·미국·EU 등(없으면 빈칸) */
  country: string;
  /** 구분 칸: 분류(정부 발표 · 반덤핑·관세 등) */
  kind: React.ReactNode;
  /** 구분 칸 전체 글자(칸에 다 안 들어갈 때 마우스를 올리면 보임) */
  kindText: string;
  /** 구분 칸을 두지 않는다(물류 탭, 머리줄과 같게) */
  noKind?: boolean;
  /** 제목 뒤 · 언론사 앞 작은 표시(회사 품목 · 화학 분야 · 속보 등) */
  badges?: React.ReactNode;
  press: string;
  when: string;
  breaking?: boolean; // KOTRA 단신속보: 빨간 왼쪽 띠와 옅은 빨간 바탕으로 눈에 띄게
}) {
  const full = original ? `${title}\n원문: ${original}` : title;
  // AI 가 "관련 적음"으로 본 기사는 제목을 옅게 (훑어볼 때 눈이 덜 가게, 2026-12-05)
  // 2026-12-11 뉴스 2: 제목 굵게(13px)
  const titleClass = `min-w-0 truncate ${TITLE_STACK} text-body font-bold ${article?.aiNote ? "text-muted" : "text-ink"}`;
  return (
    <li
      className={`group ${noKind ? ROW_GRID_NO_KIND : ROW_GRID} ${ROW_STACK} min-h-11 border-b border-line-soft ${
        breaking ? "border-l-4 border-l-red-700 bg-red-50 hover:bg-red-100" : "hover:bg-canvas"
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5 max-[900px]:basis-full">
        {/* AI 가 "업무 관련 적음"으로 본 기사 (AI_FILTER_MODE = "mark" 인 동안만 보인다). 이유는 마우스를 올리면 보인다 */}
        {article?.aiNote && (
          <span title={`AI 판단: ${article.aiNote}`} className="shrink-0 cursor-help text-tag text-faint">
            관련 적음(AI)
          </span>
        )}
        <span className="flex min-w-0 items-baseline">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={full}
            className={`${titleClass} hover:text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky`}
          >
            {title}
          </a>
        ) : (
          <span title={full} className={titleClass}>
            {title}
          </span>
        )}
        {/* 회사 품목 등 작은 표시는 제목 바로 뒤, 언론사 앞에(2026-12-12 담당자 요청: 제목 → 회사 품목 → 언론사) */}
        {badges && <span className="ml-2 flex shrink-0 items-center gap-1 self-center">{badges}</span>}
        <span className="ml-2 flex-none text-sub font-normal whitespace-nowrap text-muted max-[900px]:hidden">{press}</span>
        </span>
      </span>
      <ItemMeta parts={[press, country, noKind ? "" : kindText]} when={when} />
      <span className={`${CELL} truncate text-body text-ink`}>{country}</span>
      {!noKind && (
        <KindCell full={kindText}>{kind}</KindCell>
      )}
      <span className={`${CELL} text-body whitespace-nowrap text-ink tabular-nums`}>{when}</span>
      {/* 스크랩 (2026-12-11 사용자 결정으로 "숨기기"는 뺐다) */}
      <span className="flex min-w-0 justify-end">{href && article && <ScrapButton article={article} />}</span>
    </li>
  );
}

/** KOTRA 산업 분류를 짧게: "농림수산식품,생활소비재,기계류,기타" → "농림수산식품 · 생활소비재 외 2" */
function shortIndustry(industry: string): string {
  const parts = industry.split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length <= 2 ? parts.join(" · ") : `${parts.slice(0, 2).join(" · ")} 외 ${parts.length - 2}`;
}

// ───────── 스크랩 ─────────

/**
 * 기사 줄의 "스크랩" 버튼. 누르면 기사가 스크랩 탭으로 옮겨지고 뉴스 목록에서는 빠진다 (2026-12-04 회사 의견).
 * 스크랩 탭에서 "스크랩 제외"를 누르면 뉴스 목록으로 돌아온다. 스크랩된 기사는 검은 글씨 "★ 스크랩"(2026-12-12 담당자 요청).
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
      {error && <span className="text-body text-red-700">{error}</span>}
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        // 마우스를 올려도 설명 풍선은 띄우지 않는다(2026-12-12 담당자 요청). 화면 읽기 프로그램용 이름만 둔다
        aria-label={on ? "스크랩 제외" : "스크랩하기"}
        className={`shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-body font-semibold disabled:opacity-60 ${
          on
            ? "text-ink hover:bg-canvas"
            : "text-muted hover:bg-brand-sky-pale hover:text-brand-sky focus-visible:opacity-100 sm:opacity-40 sm:group-hover:opacity-100"
        }`}
      >
        {/* 2026-12-12 담당자 요청: ☆만 보이던 것을 원래대로 "☆ 스크랩" 글자까지 늘 보이게 */}
        {pending ? "…" : on ? "★ 스크랩" : "☆ 스크랩"}
      </button>
    </>
  );
}

const SCRAP_SECTIONS: ScrapSection[] = ["국내", "해외", "중국", "KOTRA"];
/** 스크랩 표 나라 칸 글자(스크랩에는 기사 나라가 없어 묶음으로). KOTRA 는 빈칸 */
const SCRAP_COUNTRY: Record<string, string> = { 국내: "한국", 해외: "해외", 중국: "중국", KOTRA: "" };
/** 나라별 소식 탭 이름 (탭 단추와 스크랩 탭의 원래 탭 이름이 같이 쓴다) */
const KOTRA_TAB_LABEL = "나라별 소식(KOTRA)";
/** 스크랩 탭 '분야 ▼'의 원래 탭 이름(탭 순서대로) */
const SCRAP_TABS = [SECTIONS.rules.label, SECTIONS.market.label, SECTIONS.logistics.label, KOTRA_TAB_LABEL];

/** 스크랩 탭: 내가 모아 둔 기사 (최근 스크랩 순). 기간과 상관없이 내가 뺄 때까지 남는다. 직원마다 따로 (2026-12-10) */
/** 스크랩한 기사의 원래 자리: 탭 이름(분야)과 그 탭 안의 구분 이름들 */
type ScrapPlace = { tab: string; kinds: string[] };

/** 지금 읽는 기간 밖이라 원래 자리를 모르는 스크랩의 구분: 정부 발표 · KOTRA 산업 대신 품목 */
function scrapFallbackKinds(s: Scrap): string[] {
  return [...(s.source === "gov" ? [BTN_GOV] : []), ...(s.product ? [s.product] : [])];
}

function ScrapView({ scraps, text, tabOf }: { scraps: Scrap[]; text: string; tabOf: Map<string, ScrapPlace> }) {
  const [section, setSection] = useState(ALL);
  // 원래 탭(관세·규제 / 시장·수급 / 물류 / 나라별 소식(KOTRA))은 '분야 ▼'로 거르기 (2026-12-12). 지금 읽는 기간 밖의 스크랩은
  // 원래 탭을 알 수 없어 KOTRA 묶음이면 나라별 소식(KOTRA), 아니면 빈칸('전체'에서만 보임)
  const [field, setField] = useState(ALL);
  // 그 탭 안의 구분(정부 발표·반덤핑·관세·수출 통제 등)은 '구분 ▼'로 거르기 (2026-12-12 담당자 요청)
  const [kind, setKind] = useState(ALL);
  const [sort, setSort] = useState<DateSort>(SORT_NEW);
  const tabName = (s: Scrap) => tabOf.get(s.link)?.tab ?? (s.section === "KOTRA" ? KOTRA_TAB_LABEL : "");
  const kindsOf = (s: Scrap) => tabOf.get(s.link)?.kinds ?? scrapFallbackKinds(s);
  const searched = scraps.filter(
    (s) => !text || s.title.toLowerCase().includes(text) || (s.titleKo?.toLowerCase().includes(text) ?? false) || (s.product?.includes(text) ?? false),
  );
  // 2026-12-11 뉴스 3: 표 머리줄 '날짜 ▼'로 기사 날짜 순(기사 날짜가 없으면 스크랩한 날)
  const inSection = (s: Scrap) => section === ALL || s.section === section;
  const inField = (s: Scrap) => field === ALL || tabName(s) === field;
  const inKind = (s: Scrap) => kind === ALL || kindsOf(s).includes(kind);
  // 구분 메뉴 항목: 각 탭의 구분 단추 전부(관세·규제 → 시장·수급 순, 2026-12-12 담당자 요청). 스크랩이 없는 구분도 0건으로 보인다.
  // 분야를 고르면 그 탭의 구분만. 물류는 구분이 없다
  const kindNames = (Object.keys(SECTIONS) as SectionKey[])
    .filter((k) => field === ALL || SECTIONS[k].label === field)
    .flatMap((k) => SECTIONS[k].buttons.map((btn) => btn.name));
  const shown = searched.filter((s) => inSection(s) && inField(s) && inKind(s)).sort((x, y) =>
    byDate(sort, x.publishedAt ?? x.scrappedAt, y.publishedAt ?? y.scrappedAt),
  );
  return (
    <div>
      {/* 2026-12-06: 긴 한 줄 설명을 짧게. 스크랩이 없을 때는 "전체 0" 버튼 대신 쓰는 법을 가운데에 보인다 */}
      {/* 보관함 안내 문구("나만 보는 보관함입니다…")는 2026-12-12 담당자 요청으로 뺐다 */}
      {/* 묶음(국내·해외·중국·KOTRA) 단추 줄은 2026-12-11 뉴스 3 에서 표 머리줄 '나라 ▼'로 옮겼다 */}
      {scraps.length === 0 ? (
        <div className={`${CARD} py-12 text-center`}>
          <p className="text-body font-semibold text-ink">아직 스크랩한 기사가 없습니다</p>
          <p className="mt-1.5 text-body text-muted">
            뉴스 목록에서 기사 줄 오른쪽의 <b className="font-semibold text-brand-sky">☆ 스크랩</b>을 누르면 여기로 옮겨집니다.
          </p>
        </div>
      ) : (
        // 거른 결과가 0건이어도 머리줄(거르기 메뉴)은 남긴다(2026-12-12: 전에는 표가 통째로 사라져 '전체'로 되돌릴 수 없었다)
        <div>
          <ArticleTable
            head={{
              lead: (
                <HeadMenu
                  label="분야"
                  value={field}
                  defaultValue={ALL}
                  options={[
                    { value: ALL, label: ALL, count: searched.filter((s) => inSection(s) && inKind(s)).length },
                    ...SCRAP_TABS.map((t) => ({ value: t, label: t, count: searched.filter((s) => inSection(s) && inKind(s) && tabName(s) === t).length })),
                  ]}
                  // 분야를 바꾸면 구분은 전체로(다른 탭의 구분이 남아 0건이 되지 않게)
                  onChange={(v) => {
                    setField(v);
                    setKind(ALL);
                  }}
                />
              ),
              country: (
                <HeadMenu
                  label="나라"
                  value={section}
                  defaultValue={ALL}
                  options={[
                    { value: ALL, label: ALL, count: searched.filter((s) => inField(s) && inKind(s)).length },
                    ...SCRAP_SECTIONS.map((x) => ({ value: x, label: SCRAP_COUNTRY[x] || x, count: searched.filter((s) => inField(s) && inKind(s) && s.section === x).length })),
                  ]}
                  onChange={setSection}
                />
              ),
              kind: (
                <HeadMenu
                  label="구분"
                  value={kind}
                  defaultValue={ALL}
                  options={[
                    { value: ALL, label: ALL, count: searched.filter((s) => inSection(s) && inField(s)).length },
                    ...kindNames.map((k) => ({ value: k, label: k, count: searched.filter((s) => inSection(s) && inField(s) && kindsOf(s).includes(k)).length })),
                  ]}
                  onChange={setKind}
                />
              ),
              date: <DateSortMenu value={sort} onChange={setSort} />,
            }}
          >
            <ul>
              {shown.length === 0 ? (
                <EmptyNote message={text ? undefined : "이 분류에 스크랩한 기사가 없습니다."} />
              ) : (
                <>
                  {shown.map((s) => (
                    <ScrapItem key={s.link} scrap={s} tab={tabName(s)} kinds={kindsOf(s)} />
                  ))}
                  <TotalLine count={shown.length} />
                </>
              )}
            </ul>
          </ArticleTable>
        </div>
      )}
    </div>
  );
}

function ScrapItem({ scrap: s, tab, kinds }: { scrap: Scrap; tab: string; kinds: string[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // 내 스크랩만 보이므로 스크랩한 사람 이름은 보이지 않는다 (2026-12-10)
  // 2026-12-11 표 모양: 날짜 칸은 기사 날짜, 스크랩한 날은 날짜에 마우스를 올리면
  const title = s.titleKo ?? s.title;
  const full = s.titleKo ? `${s.titleKo}\n원문: ${s.title}` : s.title;
  // 나라 칸: 스크랩에는 기사 나라가 없어 묶음(국내·해외·중국)으로, KOTRA 는 빈칸.
  // 구분 칸: 원래 탭 안의 구분(뉴스 탭 목록과 같은 글자, 2026-12-12 담당자 요청). 원래 자리를 모르면 정부 발표 · 품목
  const country = SCRAP_COUNTRY[s.section] ?? "";
  return (
    <li className={`group ${ROW_GRID} ${ROW_STACK} min-h-11 border-b border-line-soft hover:bg-canvas`}>
      <span className="flex min-w-0 items-baseline max-[900px]:basis-full">
        {/* 원래 탭 이름(관세·규제 등)을 제목 왼쪽에 작게, 폭을 맞춰 제목 시작 위치가 같게 (2026-12-12) */}
        <span title={tab || undefined} className={`${LEAD_COL} ${CELL} truncate text-tag font-semibold text-muted`}>
          {tab}
        </span>
        <a
          href={s.link}
          target="_blank"
          rel="noopener noreferrer"
          title={full}
          className={`min-w-0 truncate ${TITLE_STACK} text-body font-bold text-ink hover:text-brand-sky hover:underline`}
        >
          {title}
        </a>
        <span className="ml-2 flex-none text-sub font-normal whitespace-nowrap text-muted max-[900px]:hidden">{s.press}</span>
        {error && (
          <span title={error} className="min-w-0 shrink truncate text-sub text-red-700">
            {error}
          </span>
        )}
      </span>
      <ItemMeta parts={[s.press, country, kinds.join(" · ")]} when={s.publishedAt ? formatDate(s.publishedAt) : ""} />
      <span className={`${CELL} truncate text-body text-ink`}>{country}</span>
      <KindCell full={kinds.join(" · ")}>
        <KindText gov={false} cats={kinds} />
      </KindCell>
      <span title={`스크랩 ${formatDate(s.scrappedAt)}`} className={`${CELL} text-body whitespace-nowrap text-ink tabular-nums`}>
        {s.publishedAt ? formatDate(s.publishedAt) : "-"}
      </span>
      <span className="flex justify-end">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("이 기사를 내 스크랩에서 제외할까요? 다른 직원의 스크랩에는 영향이 없습니다. 수집된 지 90일이 안 된 기사는 내 뉴스 목록으로 돌아가고, 90일이 지난 기사는 내 스크랩에서 완전히 사라집니다.")) return;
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
          className="shrink-0 cursor-pointer rounded border border-line bg-white px-1.5 py-0.5 text-sub font-semibold whitespace-nowrap text-muted hover:border-red-700 hover:text-red-700 disabled:opacity-60"
        >
          {pending ? "…" : "스크랩 제외"}
        </button>
      </span>
    </li>
  );
}

// 탭 모양은 공용(lib/shared/tab-style, UI 통일 5단계). 건수는 탭 글자와 같은 색, 꺼진 탭에서는 조금 옅게
function TabButton({ active, onClick, count, children }: { active: boolean; onClick: () => void; count?: number; children: React.ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={tabClass(active)}>
      {children}
      {count !== undefined && <span className={`tabular-nums ${active ? "" : "opacity-80"}`}>{count}</span>}
    </button>
  );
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
  return <li className="py-10 text-center text-body text-muted col-span-full">{body}</li>;
}

function ErrorNote({ message }: { message: string }) {
  return (
    <li className="m-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-body text-red-700">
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

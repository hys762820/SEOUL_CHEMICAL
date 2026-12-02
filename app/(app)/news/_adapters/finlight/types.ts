// 이 파일은 finlight(경제 뉴스 API) 연결의 "약속(인터페이스)" 역할을 한다.
// 샘플 구현과 실제 구현이 똑같은 모양의 결과를 돌려주도록 모양을 정해 둔다.
// finlight 약관(2026-02-10 시행): 개인·내부·상업적 목적 사용 가능. 제목·요약을 보여 줄 때는 언론사 이름과 원문 링크를 꼭 표시한다.
// 기사 본문은 받지도, 보여 주지도 않는다. finlight 가 "이 기사는 더 쓰지 말라"고 알리면 지워야 한다.

/** 기사 한 건 (다듬은 뒤) */
export type FinlightArticle = {
  title: string;
  link: string;
  domain: string; // 언론사 주소 (예: "www.hankyung.com")
  publishedAt: string; // ISO 문자열. 읽을 수 없으면 ""
  summary: string; // 고르는 데에만 쓰고 저장·표시하지 않는다
};

export type FinlightSearch = {
  query?: string; // 검색어 (없으면 조건에 맞는 최신 기사 전체)
  languages: string[]; // 예: ["ko"]. 비우면 finlight 는 영어만 준다
  from?: string; // 이 시각 이후 기사만 (ISO)
  limit?: number; // 한 번에 받을 기사 수 (1~100)
  cursor?: string; // 다음 쪽 표시 (앞 쪽 결과의 nextCursor 를 그대로)
};

export type FinlightPage = { items: FinlightArticle[]; nextCursor?: string };

/** finlight 연결이 해야 하는 일 */
export interface FinlightAdapter {
  readonly mode: "sample" | "real";
  /** 기사 한 쪽을 받는다. 한 번 부를 때마다 finlight 사용량 1회 */
  search(params: FinlightSearch): Promise<FinlightPage>;
}

/** 언론사 주소 → 화면에 보일 이름. 모르는 곳은 주소를 그대로 보인다 */
const PRESS_NAMES: Record<string, string> = {
  "hankyung.com": "한국경제",
  "mk.co.kr": "매일경제",
  "sedaily.com": "서울경제",
  "biz.chosun.com": "조선비즈",
  "newspim.com": "뉴스핌",
  "yna.co.kr": "연합뉴스",
};

export function finlightPressName(domain: string): string {
  const d = domain.replace(/^www\./, "");
  return PRESS_NAMES[d] ?? d;
}

type RawArticle = {
  title?: string;
  link?: string;
  source?: { domain?: string } | string;
  publishedAt?: string | null;
  publishDate?: string | null; // 예전(v2) 이름
  summary?: string | null;
};

export type FinlightRawResponse = {
  articles?: RawArticle[];
  pagination?: { hasMore?: boolean; nextCursor?: string | null };
};

/** finlight 원래 응답을 FinlightPage 로 바꾼다. 제목·주소가 없거나 날짜가 1970년(예전 기사 표시)인 것은 뺀다. */
export function parseFinlightResponse(raw: FinlightRawResponse): FinlightPage {
  const items = (raw.articles ?? [])
    .map((a) => {
      const date = a.publishedAt ?? a.publishDate ?? "";
      const t = date ? new Date(date) : null;
      return {
        title: (a.title ?? "").replace(/\s+/g, " ").trim(),
        link: a.link ?? "",
        domain: typeof a.source === "string" ? a.source : (a.source?.domain ?? ""),
        publishedAt: t && !Number.isNaN(t.getTime()) && t.getFullYear() > 1971 ? t.toISOString() : "",
        summary: a.summary ?? "",
      };
    })
    .filter((a) => a.title && /^https?:\/\//.test(a.link));
  const next = raw.pagination?.hasMore === false ? undefined : (raw.pagination?.nextCursor ?? undefined);
  return { items, nextCursor: next || undefined };
}

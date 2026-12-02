// 이 파일은 해외 정부 발표(미국 관보·미국 무역대표부·EU 집행위원회) 연결의 "약속(인터페이스)" 역할을 한다.
// 샘플 구현과 실제 구현이 똑같은 모양의 결과를 돌려주도록 모양을 정하고, 미국 관보(Federal Register) JSON 을 읽는 함수를 둔다.
// RSS(USTR·EU)는 정부 보도자료 연결(gov-press)의 parseGovRss 로 읽는다.
// 이용 조건: 미국 연방정부 저작물은 저작권이 없다(미국 저작권법 17 U.S.C. 105). EU 집행위원회 자료는 CC BY 4.0(출처 표시).

export type ForeignGovFeed = {
  publisher: string; // 화면에 보일 기관 이름 (예: "미국 관보(상무부)")
  country: string; // "미국" 또는 "EU"
  url: string;
  format: "rss" | "federal-register";
  /** 무역 관련 글만 남기는 제목 규칙 (대소문자 무시) */
  keep: RegExp;
  /** 주소에 이 말이 있어야 남긴다 (USTR RSS 는 나라 소개 페이지도 섞여 와서 보도자료만 고른다) */
  linkMustInclude?: string;
};

export type ForeignGovItem = {
  title: string; // 영어 원문 제목
  link: string;
  publisher: string;
  country: string;
  publishedAt: string; // ISO. 모르면 ""
};

export interface ForeignGovAdapter {
  readonly mode: "sample" | "real";
  readonly feeds: ForeignGovFeed[];
  /** 기관 하나의 최근 글을 받는다 (거르기 전). 키·사용량 제한 없음 */
  listLatest(feed: ForeignGovFeed): Promise<ForeignGovItem[]>;
}

type FederalRegisterResponse = { results?: { title?: string; html_url?: string; publication_date?: string }[] };

/** 미국 관보 API 응답을 글 목록으로 바꾼다. 날짜는 공고일(미국 동부 기준 날짜) 정오로 둔다. */
export function parseFederalRegister(raw: FederalRegisterResponse, feed: Pick<ForeignGovFeed, "publisher" | "country">): ForeignGovItem[] {
  return (raw.results ?? [])
    .map((r) => {
      const d = r.publication_date ? new Date(`${r.publication_date}T12:00:00-05:00`) : null;
      return {
        title: (r.title ?? "").replace(/\s+/g, " ").trim(),
        link: r.html_url ?? "",
        publisher: feed.publisher,
        country: feed.country,
        publishedAt: d && !Number.isNaN(d.getTime()) ? d.toISOString() : "",
      };
    })
    .filter((it) => it.title && /^https?:\/\//.test(it.link));
}

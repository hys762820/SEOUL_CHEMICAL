// 국가법령정보 OPEN API(법제처) 어댑터의 인터페이스.

export type LawKind = "law" | "admrul"; // 법령 / 행정규칙

/** 법령·행정규칙의 한 판. */
export type LawVersion = {
  kind: LawKind;
  lawKey: string; // 법령ID / 행정규칙ID
  name: string; // 법령명한글 / 행정규칙명
  lawType: string; // 법령구분명(법률, 대통령령 …) / 행정규칙종류(고시 …)
  versionKey: string; // 법령일련번호 / 행정규칙일련번호
  promulgatedOn: string | null; // 공포일자 / 발령일자 (YYYY-MM-DD)
  promulgationNo: string; // 공포번호 / 발령번호
  revisionType: string; // 제개정구분명
  effectiveOn: string | null; // 시행일자 (YYYY-MM-DD). 시행일이 여러 개인 판은 법 전체 시행일(원문 기본정보 시행일자, law-check.ts)
  /** 같은 판(일련번호)의 시행일 전부(오름차순, 2026-12-03). 법 전체 + 일부 조항. 모으지 못했으면 undefined */
  effectiveDates?: string[];
  /** 시행일이 여러 개인데 원문 기본정보를 못 받음(이때 effective_on 은 표의 지금 값 그대로 둔다) */
  baseMissing?: boolean;
  ministry: string; // 소관부처명
  status: string; // 현행연혁코드 / 현행연혁구분 (현행, 연혁, 시행예정)
};

export interface LawAdapter {
  readonly source: "sample" | "real";
  /**
   * 지금 판 후보를 query로 찾는다: 법령은 현행법령(시행일) 목록 nw=2,3(시행예정 + 현행), 행정규칙은 현행 목록(시행 전인 판도 옴).
   * 한 판이 시행일만 다른 여러 줄로 올 수 있다. 이름이 같은 것 고르기, 한 판으로 묶기, 가장 최근 공포 판 고르기는 부르는 쪽에서 한다.
   */
  searchCurrent(kind: LawKind, query: string): Promise<LawVersion[]>;
  /**
   * 지난 판까지(법령: 현행법령(시행일) 목록 nw=1,2,3 / 행정규칙: 연혁 nw=2 + 현행). 공포일자 내림차순.
   * range를 주면 공포(발령)일자로 거른다(법령 ancYd, 행정규칙 prmlYd). 여러 페이지면 끝까지 받는다(최대 maxPages).
   */
  searchHistory(kind: LawKind, query: string, range?: HistoryRange): Promise<LawVersion[]>;
  /**
   * 그 판의 제개정 이유(원문 줄 그대로). 법령은 현행법령 본문 조회 lawService.do?target=law&MST=<법령일련번호>
   * (시행 예정 판도 열림), 행정규칙은 lawService.do?target=admrul&ID=<행정규칙일련번호>의 "제개정이유내용". 없으면 빈 목록.
   */
  getRevisionReason(kind: LawKind, versionKey: string): Promise<string[]>;
  /**
   * 법령 본문 조회 lawService.do?target=law&MST=<법령일련번호> 의 기본정보 시행일자(법 전체 시행일, YYYY-MM-DD). 없으면 null.
   * 한 판에 시행일이 여러 개(조항별 시행)일 때만 부른다(2026-12-03).
   */
  getBaseEffective(versionKey: string): Promise<string | null>;
  /**
   * 본문 글자(2026-12-04, 28단계 덤핑방지관세). 법령 lawService.do?target=law&MST=<법령일련번호> 의 조문·부칙·별표 글자,
   * 행정규칙 target=admrul&ID=<행정규칙일련번호> 의 조문내용·부칙내용(별표 글자는 없음). 줄 그대로 이어 붙인다(요약하지 않음).
   */
  getBodyText(kind: LawKind, versionKey: string): Promise<BodyText>;
  /** 행정규칙 본문 조회: 그 판의 별표·첨부파일 링크. */
  getAdmrulDetail(serialNo: string): Promise<AdmrulDetail>;
  /** 본문 조회가 준 파일 링크만 받는다(www.law.go.kr 의 flDownload.do). */
  downloadFile(url: string): Promise<DownloadedFile>;
}

/** 행정규칙 본문 조회(lawService.do?target=admrul&ID=일련번호)에서 쓰는 것만. 링크는 OC 없는 공개 주소. */
export type AdmrulDetail = {
  serialNo: string; // 행정규칙일련번호
  name: string;
  promulgatedOn: string | null; // 발령일자 YYYY-MM-DD
  promulgationNo: string; // 발령번호
  byl: { no: string; branch: string; kind: string; title: string; fileUrl: string; pdfUrl: string }[]; // 별표 (번호, 가지번호, 별표·별지)
  attachments: { name: string; url: string }[]; // 첨부파일
};

export type DownloadedFile = { bytes: Uint8Array; fileName: string; contentType: string };

/** 본문 글자: 조문(articles), 부칙(addenda), 별표(tables, 법령만). 없으면 빈 글자. */
export type BodyText = { articles: string; addenda: string; tables: string };

export type HistoryRange = {
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  promulgationNo?: string; // 공포번호(법령만, 53단계). 있으면 query 를 빈 글자로 둬도 된다
  maxPages?: number; // 기본 10 (페이지당 100줄)
};

// 이 파일은 제목 번역 연결의 "약속(인터페이스)" 역할을 한다.
// 영어 기사 제목 여러 개를 받아 같은 순서의 한국어 제목을 돌려준다.
// 해외(NewsData.io) 기사 제목에만 쓴다. 네이버 기사는 약관상 번역·요약 등 AI 처리를 하면 안 되므로 절대 넣지 않는다.

export interface TitleTranslator {
  /** "sample"이면 키 없이 도는 샘플, "real"이면 실제 Claude API */
  readonly mode: "sample" | "real";
  /** 영어 제목들을 한국어로 바꾼다. 받은 순서 그대로, 번역하지 못한 자리는 null. */
  translate(titles: string[]): Promise<(string | null)[]>;
}

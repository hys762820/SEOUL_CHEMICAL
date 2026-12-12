// 해외 문서 제목 한국어 번역 어댑터의 인터페이스(Claude API).
// 제목 여러 개를 한 번에 보내고, 같은 순서·같은 개수의 번역을 받는다. 순서나 개수가 안 맞으면 그 묶음은 실패로 본다(저장하지 않음).

/** 실패 종류: 키 오류, 한도 초과, 연결 오류, 그 밖의 API 오류, 응답 형식 오류(개수·순서·JSON), 키 없음, 번역 품질(원문을 되풀이하거나 한글이 없음 — 그 항목만) */
export type TranslateErrorKind = "auth" | "rate_limit" | "network" | "api" | "format" | "no_key" | "quality";

export class TranslateError extends Error {
  readonly kind: TranslateErrorKind;
  constructor(kind: TranslateErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

export interface TitleTranslator {
  /** real = Claude API 로 번역, none = 키가 없어 번역하지 않음(원문만 보여 줌, 지어낸 번역을 저장하지 않는다) */
  readonly mode: "real" | "none";
  /** 번역에 쓰는 모델 이름(표의 title_ko_model 에 저장) */
  readonly model: string;
  /**
   * 제목들을 같은 순서로 번역한다. 묶음 전체가 실패하면 TranslateError 를 던진다.
   * 항목 하나의 번역이 쓸 수 없으면(원문 제목을 통째로 되풀이하거나 한글이 없음) 그 자리는 null(저장하지 않고 다음에 다시).
   */
  translateBatch(titles: string[], retryQuality?: boolean): Promise<(string | null)[]>;
}

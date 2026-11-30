// 견적서의 인사말과 안내 문구를 쓰는 외부 서비스의 모양. 금액은 맡기지 않는다.

export type QuoteWriterInput = {
  /** 거래처 이름과 연락처, 내부 메모는 보내지 않는다. */
  items: { product: string; spec: string; qty: number }[];
  unloadMethod: string;
  floor: string;
  hasDeliveryFee: boolean;
  hasTruckFee: boolean;
};

export type QuoteText = { intro: string; remarks: string };

export type QuoteWriter = {
  /** 샘플 구현이면 true. 화면에 'AI 미연결'로 표시한다. */
  isSample: boolean;
  write(input: QuoteWriterInput): Promise<QuoteText>;
};

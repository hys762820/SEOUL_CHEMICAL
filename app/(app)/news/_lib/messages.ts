// 이 파일은 오류 문구를 알기 쉬운 말로 바꾸는 역할을 한다.
// "지금 수집" 결과 안내와 화면 위 수집 상태 표시에서 함께 쓴다. (자세한 원문은 collection_runs 표에 남아 있다)

export function friendlyError(message: string): string {
  if (/credit balance is too low/i.test(message)) {
    return "Claude API 충전 금액이 부족해 해외 기사 제목을 번역하지 못했습니다. Anthropic 콘솔(Plans & Billing)에서 충전하면 다음 수집 때 번역됩니다";
  }
  // 하루 사용량(200회)을 다 쓴 경우와, 짧은 시간에 너무 많이 불러 막힌 경우(15분에 30회 제한)를 나눠 알린다 (2026-12-10).
  // 예전에는 응답 429 를 모두 "하루 200회를 다 썼다"로 보여 줘서, 실제로는 15분 제한인데도 하루 사용량 문제로 오해했다.
  if (/exceeded your assigned API credits|ApiLimitExceeded|daily limit/i.test(message)) {
    return "오늘 NewsData 무료 사용량(하루 200회)을 다 써서, 남은 품목은 다음 수집 때 다시 받습니다 (NewsData 의 하루는 오전 9시에 새로 시작)";
  }
  if (/응답 429|rate ?limit|RateLimitExceeded|too many requests/i.test(message)) {
    return "NewsData 에 짧은 시간에 요청이 많아(15분에 30회 제한) 일부 기사를 이번에 받지 못했습니다. 다음 수집 때 다시 받습니다";
  }
  if (/응답 401|응답 403|인증키|Unauthorized|invalid api key/i.test(message)) {
    return "API 키가 맞지 않거나 만료되었습니다. 병합 담당자에게 키 확인을 요청하세요";
  }
  // 공공데이터포털(KOTRA)이 가끔 내는 일시 오류 (2026-12-04 확인: 같은 요청을 두 번 보내면 한 번은 되고 한 번은 "HTTP 에러").
  // "KOTRA 해외시장뉴스 중국 받지 못함: KOTRA 해외시장뉴스 (중국 1쪽) 실패: HTTP 에러" 같은 긴 문구를 짧게 바꾼다.
  // 2026-12-08: 같은 일시 오류가 "어플리케이션 에러"로도 와서 긴 원문이 그대로 보였다 (몇 분 뒤 같은 요청은 정상).
  if (/HTTP 에러|HTTP_ERROR|어플리케이션 에러|APPLICATION[ _]ERROR/i.test(message)) {
    const names = [...new Set([...message.matchAll(/KOTRA (해외시장뉴스|단신속보)(?: 품목 검색)? ?(\S*) 받지 못함/g)].map((m) => m[2].replace(/"/g, "")).filter(Boolean))];
    const what = names.length > 0 ? `${names.join("·")} 기사` : "일부 기사";
    return `KOTRA 서버(공공데이터포털)가 잠시 응답하지 않아 ${what}를 이번에 받지 못했습니다. 다음 수집 때 다시 받습니다`;
  }
  if (/timeout|aborted|fetch failed/i.test(message)) {
    return "외부 서비스가 제때 답하지 않았습니다. 다음 수집 때 다시 시도합니다";
  }
  return message;
}

// 이 파일은 오류 문구를 알기 쉬운 말로 바꾸는 역할을 한다.
// "지금 수집" 결과 안내와 화면 위 수집 상태 표시에서 함께 쓴다. (자세한 원문은 collection_runs 표에 남아 있다)

export function friendlyError(message: string): string {
  if (/credit balance is too low/i.test(message)) {
    return "Claude API 충전 금액이 부족해 해외 기사 제목을 번역하지 못했습니다. Anthropic 콘솔(Plans & Billing)에서 충전하면 다음 수집 때 번역됩니다";
  }
  if (/exceeded your assigned API credits|응답 429/.test(message)) {
    return "오늘 NewsData 무료 사용량(하루 200회)을 다 써서, 남은 품목은 다음 날 다시 수집됩니다";
  }
  if (/응답 401|응답 403|인증키|Unauthorized|invalid api key/i.test(message)) {
    return "API 키가 맞지 않거나 만료되었습니다. 병합 담당자에게 키 확인을 요청하세요";
  }
  if (/timeout|aborted|fetch failed/i.test(message)) {
    return "외부 서비스가 제때 답하지 않았습니다. 다음 수집 때 다시 시도합니다";
  }
  return message;
}

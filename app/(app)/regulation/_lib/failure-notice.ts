// 수집 실패 알림 스위치(2026-12-13 담당자 결정). 기업 이관 전까지 꺼 둔다. 다시 켜려면 true 로 바꾸고 배포한다(환경 변수 아님).
// 끄는 것: 홈 규제 카드의 실패 줄(public.ts checkFailing·failingSources), 규제 화면 오른쪽 아래 알림 창(page.tsx), 알림 메일의 실패 부분(run-check.ts).
// 그대로 두는 것: 실패 기록(collection_runs), 연속 실패 날 수 계산(failure-streak.ts), 메일 반복 막기(failure-mail.ts), 카드의 "–"(건수를 모름).

export const FAILURE_NOTICE_ON: boolean = false;

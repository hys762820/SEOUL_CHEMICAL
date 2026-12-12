import { relaySms } from "./relay";
import type { SmsProvider } from "./types";

// 기상 알림 문자 (2026-12-11): 시연 동안은 거래처가 아니라 테스트 번호 한 곳(WEATHER_SMS_TEST_TO)으로만 보낸다.
// 다음이 모두 있어야 실제 문자가 나간다. 하나라도 없으면 null → 지금처럼 모의 발송(또는 '연동 안 됨' 실패).
//   - REAL_SEND_ENABLED=true (AGENTS.md: 실제 발송 스위치. 부르는 쪽 getSender 가 확인)
//   - SMS_RELAY_URL · SMS_RELAY_SECRET (배차와 같은 중계 · ngrok 고정 주소)
//   - WEATHER_SMS_TEST_TO (받을 테스트 휴대폰 번호, 숫자만 또는 010-0000-0000)
// 거래처 번호로 실제로 보내려면 이 파일과 jobs.ts 의 테스트 번호 경로를 바꿔야 한다 (담당자 결정 필요).

export type WeatherSms = { provider: SmsProvider; testTo: string };

/** 테스트 번호로 보낼 준비가 다 되었으면 중계와 번호, 아니면 null */
export function getWeatherSms(): WeatherSms | null {
  const url = process.env.SMS_RELAY_URL?.trim();
  const secret = process.env.SMS_RELAY_SECRET?.trim();
  const testTo = process.env.WEATHER_SMS_TEST_TO?.replace(/\D/g, "") ?? "";
  if (!url || !secret || !/^01\d{8,9}$/.test(testTo)) return null;
  return { provider: relaySms(url, secret), testTo };
}

/** 화면·기록용 테스트 번호 (끝 4자리만) */
export const maskNo = (n: string) => `***-${n.slice(-4)}`;

export type { SmsProvider, SmsResult } from "./types";

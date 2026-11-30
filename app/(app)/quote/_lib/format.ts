// 접수 입력에서 쓰는 값 변환. 화면과 서버가 함께 쓴다.

/** 전화번호에서 숫자만 남긴다. "02-123-4567" → "021234567" */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * 전화번호에 하이픈을 넣는다. 입력하는 중인 번호도 받는다.
 * 02-123-4567, 031-123-4567, 032-1234-5678, 010-1234-5678, 0504-1234-5678, 1588-1234
 * 번호보다 긴 숫자는 잘라 내지 않고 숫자만 돌려준다.
 */
export function formatPhone(value: string): string {
  const digits = phoneDigits(value);
  // 대표번호(1588 등)
  if (/^1[568]/.test(digits)) {
    if (digits.length > 8) return digits;
    return digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
  }
  // 지역번호 없이 적은 번호
  if (digits && !digits.startsWith("0")) {
    if (digits.length > 8) return digits;
    const cut = digits.length === 8 ? 4 : 3;
    return digits.length > cut ? `${digits.slice(0, cut)}-${digits.slice(cut)}` : digits;
  }

  const head = digits.startsWith("02") ? 2 : /^050/.test(digits) ? 4 : 3;
  const area = digits.slice(0, head);
  const rest = digits.slice(head);
  if (rest.length > 8) return digits;
  if (!rest) return area;
  // 010 은 가운데가 항상 4자리다. 나머지는 8자리가 다 찼을 때만 4자리다.
  const middle = area === "010" || rest.length === 8 ? 4 : 3;
  if (rest.length <= middle) return `${area}-${rest}`;
  return `${area}-${rest.slice(0, middle)}-${rest.slice(middle)}`;
}

/** 끝까지 입력한 전화번호인지. 숫자만 받는다. */
export function isFullPhone(digits: string): boolean {
  if (/^1[568]\d{6}$/.test(digits)) return true;
  if (/^02\d{7,8}$/.test(digits)) return true;
  if (/^(010|050)/.test(digits)) return /^(010\d{8}|050\d{8,9})$/.test(digits);
  return /^0[3-9]\d{8,9}$/.test(digits);
}

/**
 * 직접 입력한 날짜를 "YYYY-MM-DD"로 바꾼다. 날짜가 아니면 null.
 * 받는 형식: 2026-11-26, 2026.11.26, 2026/11/26, 20261126, 26-11-26, 26.11.26, 261126
 */
export function parseDateInput(value: string): string | null {
  const text = value.trim();
  const match =
    text.match(/^(\d{4}|\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\.?$/) ??
    text.match(/^(\d{4}|\d{2})(\d{2})(\d{2})$/);
  if (!match) return null;

  const year = match[1].length === 2 ? 2000 + Number(match[1]) : Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  // 2월 30일처럼 없는 날짜는 다음 달로 넘어가므로 다시 비교한다.
  if (year < 2000 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;

  return date.toISOString().slice(0, 10);
}

/** 천 단위 콤마를 붙인다. 숫자가 아닌 글자는 버린다. */
export function withCommas(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("ko-KR") : "";
}

/** "1,000" → 1000. 빈 값은 null, 0 이상의 정수가 아니면 NaN. */
export function parseCount(value: string): number | null {
  const text = value.replace(/,/g, "").trim();
  if (!text) return null;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

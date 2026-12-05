import { seoulDay, shortDateTime } from "./view";

// 요약 카드 바로 위 한 줄(2026-12-03 팀원 피드백): "최근 7일 기준 · 국내 12/01 10:49 확인 · 해외 12/03 15:07 확인".
// 시각은 collection_runs 의 마지막 성공 실행(screen-data.ts loadLastSuccessAt). 오늘이 아니면 뒤에 "(2일 전)"을 주의 색(하늘색, 빨간색 아님)으로.
// "최근 7일" 기준은 이 줄에만 한 번 쓴다(카드마다 반복하지 않음).
// 입법·행정예고(2026-12-04): 매일 확인의 예고 단계가 마지막에 성공했으면 "입법·행정예고 12/04 07:31 확인", 아니면(신청한 곳이 아닌 서버라 못 받음,
// 기록 없음) "입법·행정예고: 준비 중". 이 단계 실패는 3일 연속 실패 팝업·메일에 넣지 않는다(이유가 정해진 실패).

function daysAgo(iso: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seoulDay(iso)}T00:00:00Z`)) / 86_400_000);
}

function Part({ label, at, today }: { label: string; at: string | null; today: string }) {
  if (!at) return <span>{label} 확인 기록 없음</span>;
  const ago = daysAgo(at, today);
  return (
    <span>
      {label} {shortDateTime(at)} 확인
      {ago > 0 && <span className="ml-1 rounded bg-brand-sky-pale px-1 font-semibold text-brand-sky">({ago}일 전)</span>}
    </span>
  );
}

export function CheckLine({
  domestic,
  overseas,
  notices,
  today,
}: {
  domestic: string | null;
  overseas: string | null;
  notices: string | null; // 입법·행정예고 마지막 성공 확인 시각. null 이면 "준비 중"
  today: string;
}) {
  return (
    <p className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] font-medium text-ink tabular-nums">
      <span>최근 7일 기준</span>
      <span aria-hidden="true">·</span>
      <Part label="국내" at={domestic} today={today} />
      <span aria-hidden="true">·</span>
      <Part label="해외" at={overseas} today={today} />
      <span aria-hidden="true">·</span>
      {notices ? <Part label="입법·행정예고" at={notices} today={today} /> : <span>입법·행정예고: 준비 중</span>}
    </p>
  );
}

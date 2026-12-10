-- 시·군·구별 개별 발송 (2026-12-08): 승인 창 3단계에서 '개별 발송'(시·군·구 하나씩)과 '일괄 발송'(남은 곳 전부)을 고른다.
-- 같은 묶음·같은 채널이라도 시·군·구가 다르면 따로 승인할 수 있게 중복 방지 기준에 sigungu 를 더한다.
-- 이미 보낸 시·군·구와 겹치는 승인은 서버(lib/weather/server/jobs.ts approveJob)가 먼저 막는다.
drop index if exists public.weather_send_jobs_once_idx;
create unique index if not exists weather_send_jobs_once_idx
  on public.weather_send_jobs (kind, region_key, stage, issued_at, is_sample, channels, sigungu)
  where status <> 'canceled' and retry_of is null;

-- 채널별 승인 (2026-12-07): 승인 창에서 팩스 → 문자 → … 채널 하나씩 승인·발송한다.
-- 중복 승인 방지를 '같은 유형 + 시·도 + 단계 + 발표 시각 + 채널'로 바꾼다 (같은 채널을 두 번 승인하는 것만 막음).
drop index if exists public.weather_send_jobs_once_idx;
create unique index if not exists weather_send_jobs_once_idx
  on public.weather_send_jobs (kind, region_key, stage, issued_at, is_sample, channels)
  where status <> 'canceled' and retry_of is null;

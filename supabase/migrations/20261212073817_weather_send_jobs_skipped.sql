-- 채널 '안 보냄' (2026-12-12): 승인 창에서 '이 채널은 안 보냄'을 누르면 그 채널은 보내지 않은 것으로 끝낸다.
-- 새 표 없이 발송 건 상태에 'skipped'를 더한다. 같은 채널·시·군·구 중복 방지(weather_send_jobs_once_idx)는 그대로 적용된다
-- (canceled 가 아니므로 '안 보냄' 뒤에 같은 채널을 보내는 것도 막힘). 발송 이력에서 취소하면 canceled 로 바뀐다.
alter table public.weather_send_jobs drop constraint if exists weather_send_jobs_status_check;
alter table public.weather_send_jobs add constraint weather_send_jobs_status_check
  check (status in ('scheduled', 'sent', 'canceled', 'failed', 'skipped'));

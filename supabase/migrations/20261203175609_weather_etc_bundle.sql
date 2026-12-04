-- 기타 수신처를 아파트 묶음에서 떼어 '기타 · 시·도' 묶음으로 따로 승인·발송한다.
-- 발송 건(weather_send_jobs)과 시·군·구 선택(weather_target_filters)의 kind 에 'etc' 를 허용한다.
-- (수신처 표 weather_recipients 는 이미 'etc' 를 허용함: 20261130165522_weather_recipients_import.sql)

alter table public.weather_send_jobs drop constraint if exists weather_send_jobs_kind_check;
alter table public.weather_send_jobs add constraint weather_send_jobs_kind_check check (kind in ('apt', 'gov', 'etc'));

alter table public.weather_target_filters drop constraint if exists weather_target_filters_kind_check;
alter table public.weather_target_filters add constraint weather_target_filters_kind_check check (kind in ('apt', 'gov', 'etc'));

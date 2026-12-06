-- 수신처 삭제 (2026-12-06): 행을 지우지 않고 '삭제됨' 표시만 한다 (지난 발송 이력이 깨지지 않게, 되돌릴 수 있게).
-- deleted_at 이 있으면 화면·발송 대상에서 뺀다. 엑셀을 다시 가져와도 이 칸은 건드리지 않아 삭제가 유지된다.
alter table public.weather_recipients add column if not exists deleted_at timestamptz;
alter table public.weather_recipients add column if not exists deleted_by text;
create index if not exists weather_recipients_live_idx on public.weather_recipients (is_sample, region_key) where deleted_at is null;

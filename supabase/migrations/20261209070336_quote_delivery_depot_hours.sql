-- 배차: 창고마다 상차 시간 (창고 관리). 비어 있으면 '시간 제한 없음'.
-- open_min · close_min: 상차 가능 시각 (자정부터 분), lunch_from · lunch_to: 상차 안 되는 점심, load_min: 상차 걸리는 시간(분, 비면 운행 사이 상차 시간)
alter table public.quote_delivery_depots
  add column if not exists open_min integer check (open_min between 0 and 1440),
  add column if not exists close_min integer check (close_min between 0 and 1440),
  add column if not exists lunch_from integer check (lunch_from between 0 and 1440),
  add column if not exists lunch_to integer check (lunch_to between 0 and 1440),
  add column if not exists load_min integer check (load_min between 0 and 240);

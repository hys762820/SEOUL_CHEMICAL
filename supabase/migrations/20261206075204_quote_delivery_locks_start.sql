-- 배차: 확정한 회전의 출발 시각을 같이 저장한다 (확정할 때 계산한 값으로 고정).
-- 뒤에서 무엇을 고쳐도 기사님이 받은 출발 시각이 바뀌지 않게. 비어 있으면(예전 확정) 화면이 계산한다.
-- 값: 그날 0시부터 분 (예: 12:40 → 760)
alter table public.quote_delivery_locks
  add column if not exists start_min integer check (start_min is null or (start_min >= 0 and start_min < 1440));
comment on column public.quote_delivery_locks.start_min is '확정할 때 고정한 출발 시각 (그날 0시부터 분). 비면 화면이 계산.';

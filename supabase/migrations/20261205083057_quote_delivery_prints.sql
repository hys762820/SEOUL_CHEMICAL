-- 배차(quote/delivery): 출고지시서 출력 기록. 확정 목록에서 '✓ 출력함 15:20', 뽑은 뒤 노선이 바뀌면 '다시 출력'을 보이려고 쓴다.
-- 기사·노선 번호마다 한 줄: 마지막으로 뽑은 노선의 배송지 키(견적 번호들)와 시각. 키가 지금 노선과 다르면 '바뀜'.
-- 배송일이 7일 지나면 확정 목록을 열 때 지운다. 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select delivery_date, truck_id, trip_no, printed_at, printed_by from public.quote_delivery_prints order by delivery_date desc;

create table if not exists public.quote_delivery_prints (
  delivery_date date        not null,
  truck_id      text        not null,     -- 기사 (quote_delivery_drivers.id)
  trip_no       integer     not null,     -- 1노선, 2노선 …
  stop_key      text        not null,     -- 뽑을 때 노선 배송지 키
  printed_at    timestamptz not null default now(),
  printed_by    text,
  primary key (delivery_date, truck_id, trip_no)
);
comment on table public.quote_delivery_prints is '배차: 출고지시서 출력 기록 (기사·노선마다 마지막 출력). 배송일 7일 지나면 지운다.';

alter table public.quote_delivery_prints enable row level security;
revoke all on table public.quote_delivery_prints from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_prints to service_role;

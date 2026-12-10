-- 배차(quote/delivery) 운반비: 그날 기사님(차)에게 준 운반비 총액을 날짜·차로 저장한다.
-- 운행이 몇 번이든 하루 한 금액. 아파트별 몫은 저장하지 않고, 확정 운행의 실은 무게 비율로 화면에서 나눈다.
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select * from public.quote_delivery_freight order by delivery_date desc limit 20;

create table if not exists public.quote_delivery_freight (
  delivery_date date        not null,                          -- 납품일
  truck_id      text        not null check (btrim(truck_id) <> ''), -- 차(기사님) id
  amount        integer     not null check (amount >= 0 and amount <= 100000000), -- 운반비 총액(원)
  updated_at    timestamptz not null default now(),
  updated_by    text,                                          -- 바꾼 담당자 이메일
  primary key (delivery_date, truck_id)
);
comment on table public.quote_delivery_freight is '배차: 날짜·기사님(차)별 하루 운반비 총액.';

alter table public.quote_delivery_freight enable row level security;
revoke all on table public.quote_delivery_freight from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_freight to service_role;

-- 배차(quote/delivery): 기사 하루 링크. 기사 한 명이 그날 노선이 여러 개여도 카톡은 링크 하나만 보낸다.
-- 링크를 열면 그 기사의 그날 노선 링크(quote_delivery_driver_links) 중 아직 안 끝난 첫 노선을 보여 주고, 끝나면 다음 노선으로 넘어간다.
-- 노선이 바뀌어 노선 링크가 새로 만들어져도 하루 링크는 그대로라 다시 보낼 필요가 없다.
-- 배송일이 2일 지나면 노선 링크와 함께 지운다. 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select delivery_date, truck_id, driver_name, created_at from public.quote_delivery_day_links order by delivery_date desc;

create table if not exists public.quote_delivery_day_links (
  token         text        primary key check (token ~ '^[0-9a-f]{32}$'),
  delivery_date date        not null,
  truck_id      text        not null,     -- 기사 (quote_delivery_drivers.id)
  driver_name   text        not null,
  created_at    timestamptz not null default now(),
  created_by    text,
  unique (delivery_date, truck_id)
);
comment on table public.quote_delivery_day_links is '배차: 기사 하루 링크 (그날 노선을 차례로 보여 줌). 배송일 2일 지나면 지운다.';

alter table public.quote_delivery_day_links enable row level security;
revoke all on table public.quote_delivery_day_links from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_day_links to service_role;

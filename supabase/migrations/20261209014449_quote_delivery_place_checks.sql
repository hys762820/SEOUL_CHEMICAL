-- 배차(quote/delivery) 도착 위치 확인: 기사님이 [도착]을 누른 곳이 목적지 주소와 기준 거리보다 멀면 한 줄 남긴다.
-- 관리자 모드 화면 가운데 빨간 알림으로 보이고, 사무실이 [확인]을 누르면 사라진다 (acked_at).
-- 좌표는 저장하지 않는다. 떨어진 거리(m, 직선)만 남긴다.
-- 켜기/끄기 · 기준 거리는 quote_delivery_settings (arrive_check_on, arrive_check_km).
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select * from public.quote_delivery_place_checks order by id desc limit 20;

create table if not exists public.quote_delivery_place_checks (
  id          bigint      generated always as identity primary key,
  at          timestamptz not null default now(),
  token       text        not null references public.quote_delivery_driver_links (token) on delete cascade,
  seq         integer     not null,                            -- 배송지 순서
  driver_name text        not null,
  apt         text        not null,
  dist_m      integer     not null check (dist_m >= 0),        -- 목적지 주소와 떨어진 직선거리(m)
  limit_m     integer     not null check (limit_m > 0),        -- 그때 기준 거리(m)
  acked_at    timestamptz,                                     -- 사무실이 [확인]한 때 (null 이면 빨간 알림)
  acked_by    text
);
comment on table public.quote_delivery_place_checks is '배차: [도착]을 누른 곳이 주소와 기준보다 먼 경우 (거리만, 좌표 없음).';
create index if not exists quote_delivery_place_checks_token_idx on public.quote_delivery_place_checks (token, id desc);

alter table public.quote_delivery_place_checks enable row level security;
revoke all on table public.quote_delivery_place_checks from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_place_checks to service_role;

-- 배차(quote/delivery) 고객 안내 문자 수신거부.
-- 아파트 안내 문자 끝에 '담당자가 아니거나 그만 받으려면 [링크]'를 붙인다. 링크마다 code 하나 (번호를 주소에 드러내지 않음).
-- 받은 사람이 링크에서 [그만 받기]를 누르면 out_at 이 찍히고, 그 번호로는 더 보내지 않는다. 사무실에 알림.
-- 번호는 숫자만(010...). 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select apt, right(phone, 4) as last4, out_at, created_at from public.quote_delivery_optouts order by created_at desc limit 20;

create table if not exists public.quote_delivery_optouts (
  phone      text        primary key check (phone ~ '^010[0-9]{8}$'), -- 받는 번호 (숫자만)
  code       text        not null unique check (code ~ '^[A-Za-z0-9_-]{16,40}$'), -- 수신거부 링크 코드
  apt        text,                                -- 마지막으로 보낸 배송지 이름 (알림용)
  token      text,                                -- 마지막으로 보낸 기사 링크 (알림을 붙일 곳)
  out_at     timestamptz,                         -- 수신거부한 때 (null 이면 받는 중)
  created_at timestamptz not null default now()
);
comment on table public.quote_delivery_optouts is '배차: 고객 안내 문자 수신거부 (번호별 링크 코드 · 거부 시각).';

alter table public.quote_delivery_optouts enable row level security;
revoke all on table public.quote_delivery_optouts from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_optouts to service_role;

-- 배차(quote/delivery): 담당자가 올린 접수내역 엑셀(읽어 낸 내용)을 계정별로 1개 기억한다.
-- 새로고침하거나 다른 컴퓨터에서 같은 계정으로 들어와도 다시 올리지 않게. 다른 계정에는 안 보인다.
-- [엑셀 지우기]를 누르면 지운다. 30일 동안 안 쓰면 배차 화면을 열 때 지운다.
-- 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select user_email, file_name, view, saved_at, used_at, jsonb_array_length(sheet->'rows') from public.quote_delivery_excel;

create table if not exists public.quote_delivery_excel (
  user_email text        primary key,                                 -- 올린 사람 (로그인 이메일)
  file_name  text        not null,
  sheet      jsonb       not null,                                    -- 읽어 낸 내용 (ParsedSheet)
  view       text        not null default 'excel' check (view in ('excel', 'merged')),  -- 마지막에 보던 보기
  saved_at   timestamptz not null default now(),                      -- 올린 시각
  used_at    timestamptz not null default now()                       -- 마지막으로 쓴 시각 (30일 지나면 지움)
);
comment on table public.quote_delivery_excel is '배차: 계정별로 마지막에 올린 접수내역 엑셀. [엑셀 지우기] 또는 30일 안 쓰면 지운다.';

alter table public.quote_delivery_excel enable row level security;
revoke all on table public.quote_delivery_excel from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_excel to service_role;

-- 배차(quote/delivery): 다시 보내서 바뀐 기사 링크.
-- 노선을 고쳐 다시 보내면 예전 링크는 지우고 여기에 예전 토큰만 남긴다.
-- 기사님이 예전 문자를 열면 "노선이 바뀌었습니다. 새로 받은 문자를 열어 주세요"를 보여 주고,
-- 새 링크 문자에는 무엇이 바뀌었는지(changes) 적는다. 배송일 2일 뒤 지운다.
-- 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select token, new_token, delivery_date, changes, replaced_at from public.quote_delivery_replaced_links order by replaced_at desc limit 20;

create table if not exists public.quote_delivery_replaced_links (
  token         text        primary key check (token ~ '^[0-9a-f]{32}$'),     -- 예전 링크
  new_token     text        not null check (new_token ~ '^[0-9a-f]{32}$'),  -- 새 링크
  delivery_date date        not null,
  changes       text        not null default '',                            -- 예: "A-1 빠짐 · A-2 추가 · 순서 바뀜"
  replaced_at   timestamptz not null default now()
);
comment on table public.quote_delivery_replaced_links is '배차: 다시 보내서 바뀐 기사 링크 (예전 토큰 → 새 토큰, 바뀐 내용). 배송일 2일 뒤 지운다.';
create index if not exists quote_delivery_replaced_links_new_idx on public.quote_delivery_replaced_links (new_token);
create index if not exists quote_delivery_replaced_links_date_idx on public.quote_delivery_replaced_links (delivery_date);

alter table public.quote_delivery_replaced_links enable row level security;
revoke all on table public.quote_delivery_replaced_links from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_replaced_links to service_role;

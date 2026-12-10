-- 접수및견적: 기업 공시 정보(DART)
-- 금융감독원 전자공시(DART) 고유번호 목록 · 기업개황에서 받은 회사명 · 본사 주소 · 대표 전화 · 팩스.
-- 손님 번호(전화 · 팩스)로 어느 회사인지 바로 찾으려고 미리 받아 둔다(DART 는 번호로 찾을 수 없다).
-- 공개된 공시 자료다. 회사 자료가 아니다. 앱이 '기업 자료 받기'로 채우므로 이 파일과 시드에는 자료를 넣지 않는다.
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.

create table if not exists public.quote_companies (
  corp_code       text primary key,                 -- DART 고유번호 (8자리)
  name            text not null,                    -- 회사명
  stock_code      text,                             -- 종목코드. 상장사만 있다(상장사부터 받는다)
  address         text,                             -- 본사 주소 (기업개황)
  tel             text,                             -- 대표 전화 (받은 그대로, +82 만 0 으로)
  fax             text,                             -- 팩스 (받은 그대로, +82 만 0 으로)
  tel_digits      text generated always as (nullif(regexp_replace(coalesce(tel, ''), '[^0-9]', '', 'g'), '')) stored,
  fax_digits      text generated always as (nullif(regexp_replace(coalesce(fax, ''), '[^0-9]', '', 'g'), '')) stored,
  listed_at       timestamptz not null default now(),  -- 고유번호 목록에서 마지막으로 본 때
  info_fetched_at timestamptz                          -- 기업개황을 마지막으로 받은 때. 비어 있으면 아직 안 받음
);

comment on table public.quote_companies is '기업 공시 정보(DART). 번호로 회사를 찾는 데 쓴다.';

create index if not exists quote_companies_tel_idx on public.quote_companies (tel_digits);
create index if not exists quote_companies_fax_idx on public.quote_companies (fax_digits);
-- 기업개황을 아직 안 받았거나 오래된 회사부터, 상장사 먼저 이어 받는다
create index if not exists quote_companies_info_idx on public.quote_companies (info_fetched_at nulls first);
create index if not exists quote_companies_stock_idx on public.quote_companies (info_fetched_at nulls first) where stock_code is not null;

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.quote_companies enable row level security;
revoke all on table public.quote_companies from anon, authenticated;
grant select, insert, update, delete on table public.quote_companies to service_role;

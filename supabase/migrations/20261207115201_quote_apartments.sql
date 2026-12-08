-- 접수및견적: 공동주택(아파트) 공공자료
-- 국토교통부 공동주택 단지 목록 · 기본 정보(K-apt, 공공데이터포털)에서 받은 단지명 · 주소 · 관리사무소 전화 · 팩스.
-- 손님 번호(전화 · 팩스)로 어느 단지인지 바로 찾으려고 미리 받아 둔다(공공 API 는 번호로 찾을 수 없다).
-- 공개된 공공자료다. 회사 자료가 아니다. 앱이 '아파트 자료 받기'로 채우므로 이 파일과 시드에는 자료를 넣지 않는다.
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.

create table if not exists public.quote_apartments (
  kapt_code       text primary key,                 -- K-apt 단지코드 (예: A10027875)
  name            text not null,                    -- 단지명
  sido            text,                             -- 목록의 시도 (예: 서울특별시)
  sigungu         text,                             -- 목록의 시군구
  dong            text,                             -- 목록의 읍면동
  bjd_code        text,                             -- 법정동코드
  road_address    text,                             -- 도로명주소 (기본 정보)
  jibun_address   text,                             -- 법정동주소 (기본 정보)
  tel             text,                             -- 관리사무소 연락처 (받은 그대로)
  fax             text,                             -- 관리사무소 팩스 (받은 그대로)
  tel_digits      text generated always as (nullif(regexp_replace(coalesce(tel, ''), '[^0-9]', '', 'g'), '')) stored,
  fax_digits      text generated always as (nullif(regexp_replace(coalesce(fax, ''), '[^0-9]', '', 'g'), '')) stored,
  listed_at       timestamptz not null default now(),  -- 단지 목록에서 마지막으로 본 때
  info_fetched_at timestamptz                          -- 기본 정보를 마지막으로 받은 때. 비어 있으면 아직 안 받음
);

comment on table public.quote_apartments is '공동주택 공공자료(K-apt). 번호로 단지를 찾는 데 쓴다.';

create index if not exists quote_apartments_tel_idx on public.quote_apartments (tel_digits);
create index if not exists quote_apartments_fax_idx on public.quote_apartments (fax_digits);
-- 기본 정보를 아직 안 받았거나 오래된 단지부터 이어 받는다
create index if not exists quote_apartments_info_idx on public.quote_apartments (info_fetched_at nulls first);

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.quote_apartments enable row level security;
revoke all on table public.quote_apartments from anon, authenticated;
grant select, insert, update, delete on table public.quote_apartments to service_role;

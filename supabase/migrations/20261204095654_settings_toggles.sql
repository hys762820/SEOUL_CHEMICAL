-- 환경설정(톱니바퀴 팝업): 입찰·뉴스·규제의 품목과 키워드를 켜고 끈 값 (2026-12-04, 팀 합의로 접수및견적 담당이 만든다)
-- 지금은 이 표에만 저장한다. 입찰(bid_items)·뉴스(news_product_overrides)·규제(regulation_item_settings) 표는 건드리지 않으므로
-- 각 탭의 수집·화면에는 아직 영향이 없다. PM 승인 뒤 각 탭이 이 표를 읽도록 연동한다.
-- 한 줄 = 한 품목(keyword_kind·keyword 가 빈 글자) 또는 그 품목의 키워드 하나. 줄이 없으면 그 탭의 지금 값을 따른다.

create table if not exists public.settings_toggles (
  topic        text        not null check (topic in ('bid', 'news', 'regulation')), -- 입찰·뉴스·규제
  item_key     text        not null check (length(btrim(item_key)) between 1 and 100), -- 입찰: 품목명, 뉴스: 품목 이름(ko), 규제: 품목 번호
  keyword_kind text        not null default '' check (keyword_kind in ('', 'ko_query', 'en_term', 'hs_code')), -- 빈 글자 = 품목 자체
  keyword      text        not null default '' check (length(keyword) <= 200),
  enabled      boolean     not null,
  updated_at   timestamptz not null default now(),
  updated_by   text        not null default '',  -- 바꾼 사람 메일
  primary key (topic, item_key, keyword_kind, keyword),
  check ((keyword_kind = '') = (keyword = ''))
);

alter table public.settings_toggles enable row level security;
revoke all on public.settings_toggles from anon, authenticated;
grant select, insert, update, delete on public.settings_toggles to service_role;

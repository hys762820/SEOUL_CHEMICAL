-- 환경설정(톱니바퀴 팝업)에서 품목·키워드를 더할 수 있게 한다 (2026-12-05, 접수및견적 담당).
-- - added: 각 탭에 없는 것을 환경설정에서 더한 줄. 지우면 줄째 없앤다. (false = 각 탭에 있는 것을 켜고 끈 줄)
-- - sub: 더한 입찰 품목의 세부품명번호(숫자 10자리). 나머지는 빈 글자.
-- - keyword_kind 에 ko_exclude(뉴스 국내 제외어)를 더한다.
-- 지금도 이 표에만 저장한다. 각 탭(bid_items, news_product_overrides 등)은 건드리지 않는다.

alter table public.settings_toggles add column if not exists added boolean not null default false;
alter table public.settings_toggles add column if not exists sub text not null default '' check (length(sub) <= 100);

alter table public.settings_toggles drop constraint if exists settings_toggles_keyword_kind_check;
alter table public.settings_toggles
  add constraint settings_toggles_keyword_kind_check check (keyword_kind in ('', 'ko_query', 'en_term', 'ko_exclude', 'hs_code'));

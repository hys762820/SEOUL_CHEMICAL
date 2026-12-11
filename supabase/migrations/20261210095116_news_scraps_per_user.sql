-- 이 파일은 뉴스 스크랩을 직원마다 따로 관리하게 바꾸는 역할을 한다. (2026-12-10)
-- 예전에는 기사 주소(link) 하나에 스크랩 하나라 모든 직원이 같은 스크랩을 함께 봤다.
-- 이제 (스크랩한 사람, 기사 주소)마다 하나라, 여러 직원이 같은 기사를 각자 스크랩할 수 있다.
-- 이미 있는 스크랩은 지우지 않는다. 처음 스크랩한 사람(scrapped_by)의 스크랩으로 남는다.
-- 앱 코드는 이 마이그레이션 전에도 동작한다(새 키로 저장이 안 되면 예전 키로 다시 저장).

alter table public.news_scraps drop constraint if exists news_scraps_pkey;
alter table public.news_scraps add constraint news_scraps_pkey primary key (scrapped_by, link);

-- 직원별 스크랩 목록을 최근 순으로 읽는다
create index if not exists news_scraps_by_user_idx on public.news_scraps (scrapped_by, scrapped_at desc);

comment on table public.news_scraps is '뉴스 화면에서 직원이 스크랩한 기사. 직원마다 따로 보고, 본인이 뺄 때까지 남는다. 제목·링크만 저장한다.';

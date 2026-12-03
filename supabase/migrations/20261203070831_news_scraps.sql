-- 이 파일은 뉴스 "스크랩" 표를 만드는 역할을 한다.
-- 직원이 뉴스 화면에서 "스크랩"을 누른 기사를 모아 둔다. 모든 직원이 함께 본다.
-- 기사 표(news_articles)는 90일이 지나면 지워지지만, 스크랩한 기사는 직원이 뺄 때까지 남는다
-- (시장 동향 보고서를 쓸 때 지난 기사를 다시 찾기 위해서). 그래서 제목·언론사·날짜를 여기에 따로 적어 둔다.
-- 본문은 저장하지 않는다 (제목·링크만).
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.

create table if not exists public.news_scraps (
  link         text        primary key,               -- 기사 주소
  title        text        not null check (btrim(title) <> ''), -- 원래 제목 (영어·중국어 기사는 원문)
  title_ko     text,                                  -- 한국어 번역 제목 (영어·중국어 기사만)
  press        text,                                  -- 언론사·기관 이름
  source       text        not null,                  -- 출처 (newsdata, finlight, gov, kotra 등)
  section      text        not null check (section in ('국내', '해외', '중국', 'KOTRA')),
  product      text,                                  -- 품목 기사면 품목 이름 (예: '요소')
  published_at timestamptz,                           -- 기사가 나온 날
  scrapped_at  timestamptz not null default now(),
  scrapped_by  text        not null                   -- 스크랩한 사람 이메일
);
comment on table public.news_scraps is '뉴스 화면에서 직원이 스크랩한 기사. 직원이 뺄 때까지 남는다. 제목·링크만 저장한다.';

create index if not exists news_scraps_scrapped_at_idx on public.news_scraps (scrapped_at desc);

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.news_scraps enable row level security;
revoke all on table public.news_scraps from anon, authenticated;
grant select, insert, update, delete on table public.news_scraps to service_role;

-- 이 파일은 뉴스 기사 저장 표(news_articles)를 만드는 역할을 한다.
-- 매일 아침 예약 실행이 네이버 · NewsData.io · KOTRA 에서 모은 기사를 한 줄씩 저장한다.
-- 같은 기사 주소(link)는 한 번만 저장한다.
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 지켜야 할 약관
--   - 네이버 기사(source = 'naver')는 저장 후 21일이 지나면 지운다. (예약 실행이 매번 지운다)
--   - 네이버 기사는 번역·요약 등 AI 처리를 하지 않는다. translated_title 을 채우지 않는다.
--
-- 최근 기사 보기 (Supabase 대시보드 > SQL Editor):
--   select section, category, title, published_at from public.news_articles order by fetched_at desc, id limit 50;

create table if not exists public.news_articles (
  id               bigint generated always as identity primary key,
  section          text        not null check (section in ('국내', '해외', 'KOTRA')),  -- 화면의 칸
  source           text        not null check (source in ('naver', 'newsdata', 'kotra')), -- 출처
  category         text,                                   -- 품목명(해외) 또는 무역 이슈 분류(국내)
  title            text        not null,                   -- 기사 제목 (원문 그대로)
  link             text        not null unique,            -- 원문 주소. 같은 주소는 한 번만 저장
  publisher        text,                                   -- 언론사
  country          text,                                   -- 나라 (KOTRA)
  published_at     timestamptz,                            -- 기사 시각
  importance       text        not null default '일반' check (importance in ('긴급', '주의', '일반')),
  translated_title text,                                   -- 번역 제목 (아직 쓰지 않음. 네이버 기사는 항상 비움)
  fetched_at       timestamptz not null default now()      -- 저장 시각. 한 번의 실행에서 저장한 기사는 같은 값
);

comment on table public.news_articles is '뉴스 기사. 네이버 기사는 저장 후 21일이 지나면 지운다.';

-- 네이버 기사는 번역 제목을 가질 수 없다.
alter table public.news_articles
  add constraint news_articles_naver_no_translation
  check (source <> 'naver' or translated_title is null);

-- 화면에서 출처별 최근 기사를 읽을 때, 그리고 21일 지난 네이버 기사를 지울 때 쓴다.
create index if not exists news_articles_source_fetched_idx
  on public.news_articles (source, fetched_at desc, id);

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.news_articles enable row level security;
revoke all on table public.news_articles from anon, authenticated;
grant select, insert, update, delete on table public.news_articles to service_role;

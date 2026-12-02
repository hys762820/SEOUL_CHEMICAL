-- 이 파일은 뉴스 설정 표 3개를 만드는 역할을 한다.
-- 직원이 "품목·키워드" 화면에서 코드를 고치지 않고 수집 규칙을 바꿀 수 있게 한다.
-- 기본 품목·검색어는 코드(app/(app)/news/_lib/keywords.ts)에 있고, 이 표에는 화면에서 바꾼 것만 저장한다.
-- 앱은 서버에서 secret 키로만 이 표들을 읽고 쓴다.

-- 1) 품목별로 바꾼 것: 사용 여부, 더한 검색어·제외어
create table if not exists public.news_product_overrides (
  product          text        primary key,                 -- 품목 이름 (keywords.ts 의 ko, 예: '요소')
  enabled          boolean,                                 -- null 이면 코드 기본값을 따른다
  extra_en_terms   text[]      not null default '{}',       -- 더한 해외 검색어 (영어)
  extra_ko_queries text[]      not null default '{}',       -- 더한 국내 검색어 (네이버)
  extra_ko_exclude text[]      not null default '{}',       -- 더한 국내 제외어
  updated_at       timestamptz not null default now(),
  updated_by       text                                     -- 바꾼 사람 이메일
);
comment on table public.news_product_overrides is '뉴스 품목 설정 중 화면에서 바꾼 것. 기본값은 코드에 있다.';

-- 2) 모든 기사에 공통으로 더한 제외어
create table if not exists public.news_exclude_words (
  id         bigint generated always as identity primary key,
  scope      text        not null check (scope in ('domestic', 'overseas')), -- 국내(네이버) 또는 해외(영어)
  word       text        not null check (btrim(word) <> ''),
  created_at timestamptz not null default now(),
  created_by text,
  unique (scope, word)
);
comment on table public.news_exclude_words is '화면에서 더한 공통 제외어. 제목(또는 요약)에 이 말이 있는 기사는 수집하지 않는다.';

-- 3) 직원이 숨긴 기사
create table if not exists public.news_hidden_articles (
  link      text        primary key,   -- 기사 주소
  title     text        not null,      -- 숨길 때의 제목 (숨긴 목록에 보여 주기용)
  hidden_at timestamptz not null default now(),
  hidden_by text
);
comment on table public.news_hidden_articles is '화면에서 숨긴 기사. 뉴스 화면에 보이지 않는다. 지우면 다시 보인다.';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.news_product_overrides enable row level security;
alter table public.news_exclude_words enable row level security;
alter table public.news_hidden_articles enable row level security;
revoke all on table public.news_product_overrides, public.news_exclude_words, public.news_hidden_articles from anon, authenticated;
grant select, insert, update, delete on table public.news_product_overrides, public.news_exclude_words, public.news_hidden_articles to service_role;

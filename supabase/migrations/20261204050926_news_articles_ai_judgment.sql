-- 이 파일은 뉴스 기사 표(news_articles)에 "AI 판단" 칸을 더하는 역할을 한다.
-- 수집할 때 Claude 가 기사 제목을 보고 두 가지를 판단해 적는다.
--   1) 회사 업무와 관련 있는 기사인지 (ai_relevant, 이유는 ai_reason)
--   2) 이미 저장된 기사와 같은 사건을 다룬 기사인지 (ai_same_as: 먼저 저장된 같은 기사의 주소)
-- 네이버 기사는 약관상 AI 처리를 하면 안 되므로 이 칸들을 항상 비워 둔다(아래 check 로 막는다).
-- 표 권한은 그대로다 (RLS 켜짐, 정책 없음, service_role 만 읽고 씀).

alter table public.news_articles
  add column if not exists ai_relevant    boolean,                       -- null: 아직 판단 안 함, true: 업무 관련, false: 관련 적음
  add column if not exists ai_reason      text,                          -- 판단 이유 한 문장 (관련 적다고 본 이유를 화면에 보인다)
  add column if not exists ai_same_as     text,                          -- 같은 사건을 먼저 다룬 기사의 주소 (없으면 null)
  add column if not exists ai_dup_checked boolean not null default false; -- 같은 기사 찾기를 마쳤는지

comment on column public.news_articles.ai_relevant is 'Claude 가 본 업무 관련 여부. null 이면 아직 판단 안 함. 네이버 기사는 항상 null';
comment on column public.news_articles.ai_reason is 'Claude 판단 이유 한 문장';
comment on column public.news_articles.ai_same_as is '같은 사건을 먼저 다룬 기사의 주소. 화면에서 그 기사가 있으면 이 기사는 빠진다';
comment on column public.news_articles.ai_dup_checked is '같은 기사 찾기를 마쳤는지';

-- 네이버 기사는 AI 판단 칸을 채울 수 없다
alter table public.news_articles drop constraint if exists news_articles_naver_no_ai;
alter table public.news_articles
  add constraint news_articles_naver_no_ai
  check (source <> 'naver' or (ai_relevant is null and ai_reason is null and ai_same_as is null));

-- 아직 판단하지 않은 기사를 빨리 찾기 위한 색인
create index if not exists news_articles_ai_unjudged_idx on public.news_articles (source, fetched_at desc) where ai_relevant is null;

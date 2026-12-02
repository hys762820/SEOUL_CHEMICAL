-- 이 파일은 뉴스 기사 표(news_articles)에 "주제(topic)" 칸을 더하는 역할을 한다.
-- 해외 무역 이슈를 모으려고 쓴다.
--   - KOTRA 해외시장뉴스: KOTRA가 붙인 정보 분류 (예: '통상·규제', '경제·무역', '트렌드')
--   - 해외 뉴스(NewsData) 주제 검색: 우리가 정한 주제 (예: '수출 통제', '반덤핑·관세', '해상 물류')
--   - 그 밖의 기사: '' (비어 있음)

alter table public.news_articles add column if not exists topic text not null default '';

comment on column public.news_articles.topic is '무역 이슈 주제. KOTRA 정보 분류 또는 해외 뉴스 주제 검색 이름. 없으면 빈칸';

-- 해외 무역 이슈 화면이 주제별로 읽을 때 쓴다.
create index if not exists news_articles_source_topic_idx
  on public.news_articles (source, topic)
  where topic <> '';

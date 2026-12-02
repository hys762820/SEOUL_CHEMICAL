-- 이 파일은 뉴스 기사 표(news_articles)에 정부 보도자료를 저장할 수 있게 하는 역할을 한다.
-- 출처(source)에 'gov'(정부 보도자료: 산업통상부·재정경제부·관세청 RSS)를 더한다.
-- 정부 보도자료는 공공누리 제1유형(출처 표시하면 상업적 이용 가능)이고, 화면의 "국내 무역 이슈"에 보인다.
-- 다른 출처(naver, newsdata, kotra)의 규칙은 그대로다. 다시 실행해도 된다.

alter table public.news_articles drop constraint if exists news_articles_source_check;
alter table public.news_articles
  add constraint news_articles_source_check
  check (source in ('naver', 'newsdata', 'kotra', 'gov'));

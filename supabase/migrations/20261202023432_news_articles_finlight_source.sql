-- 이 파일은 뉴스 기사 표(news_articles)에 finlight(한국어 경제 뉴스) 기사를 저장할 수 있게 하는 역할을 한다.
-- 출처(source)에 'finlight'를 더한다. finlight 기사는 연합뉴스·경제지 기사의 제목·언론사·날짜·링크만 저장하고,
-- 화면의 "국내" 칸(품목 뉴스 국내, 국내 무역 이슈)에 보인다. 본문은 저장하지 않는다. 다시 실행해도 된다.

alter table public.news_articles drop constraint if exists news_articles_source_check;
alter table public.news_articles
  add constraint news_articles_source_check
  check (source in ('naver', 'newsdata', 'kotra', 'gov', 'finlight'));

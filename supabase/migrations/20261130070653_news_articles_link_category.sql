-- 이 파일은 뉴스 기사 표(news_articles)의 "같은 기사" 기준을 바꾸는 역할을 한다.
-- 전에는 주소(link)가 같으면 한 번만 저장했다. 이제는 주소와 분류(category)가 둘 다 같을 때만 같은 기사로 본다.
-- 그래서 한 기사가 "품목 뉴스(예: 요소)"와 "무역 이슈(예: 공급 차질)"에 함께 걸리면 두 곳에 모두 저장된다.
-- 분류가 없는 기사(category 가 비어 있음)는 전처럼 주소가 같으면 한 번만 저장된다.

-- 분류가 비어 있으면 '' 로 채워 같은 기사 판단이 빈칸 때문에 어긋나지 않게 한다.
update public.news_articles set category = '' where category is null;
alter table public.news_articles alter column category set default '';
alter table public.news_articles alter column category set not null;

alter table public.news_articles drop constraint if exists news_articles_link_key;
alter table public.news_articles
  add constraint news_articles_link_category_key unique (link, category);

-- 이 파일은 홈 "알아둘 소식" 순위 표(news_home_picks)를 만드는 역할을 한다. (2026-12-07)
-- 뉴스 수집이 끝날 때마다 Claude 가 홈 후보 기사(최대 15건)를 "화학 원료 수입 회사에 영향이 큰 순서"로 매기고, 그 결과를 여기에 적는다.
-- 홈과 뉴스 화면 "주요 소식"은 이 순서대로 보여 준다. 표가 비어 있거나 읽지 못하면 규칙 순서(위험 신호 먼저) 그대로 보인다.
-- 수집할 때마다 표 전체를 새 순위로 바꾼다. 네이버 기사는 넣지 않는다(약관상 AI 처리 금지).
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.

create table if not exists public.news_home_picks (
  link      text        primary key,                 -- 기사 주소 (news_articles.link)
  rank      integer     not null check (rank >= 1),  -- 1 이 가장 중요
  reason    text,                                    -- Claude 가 이 순위로 둔 이유 한 문장
  picked_at timestamptz not null default now()       -- 순위를 매긴 시각
);
comment on table public.news_home_picks is '홈 알아둘 소식 AI 순위. 수집할 때마다 통째로 바뀐다. 비어 있으면 규칙 순서로 보인다.';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.news_home_picks enable row level security;
revoke all on table public.news_home_picks from anon, authenticated;
grant select, insert, update, delete on table public.news_home_picks to service_role;

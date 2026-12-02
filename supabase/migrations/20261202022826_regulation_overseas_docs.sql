-- 규제: 해외 9곳 공식 사이트에서 찾은, 우리 품목과 관련된 규제·법령 문서 (원문 제목 그대로 + 원문 링크)
-- 매일(따로 예약) app/(app)/regulation/_lib/run-overseas-check.mjs 가 사이트마다 찾아 이 표와 비교한다.
-- 같은 source + doc_key 가 처음이면 새 문서, 이미 있으면 last_seen_at 만 고친다. 요약·번역하지 않는다.
-- regulation_changes 에는 넣지 않는다(해외는 화면 "해외 규제" 탭에서 따로 본다).
-- 앱은 서버에서 secret 키(service_role)로만 읽고 쓴다.

create table if not exists public.regulation_overseas_docs (
  id             bigint generated always as identity primary key,
  source         text        not null check (source in (
                   'cn-gov',      -- 중국 국무원 최신 정책
                   'cn-mem',      -- 중국 응급관리부 통지·공고
                   'vn-vanban',   -- 베트남 정부 법령문서
                   'jp-egov',     -- 일본 e-Gov 법령검색
                   'au-frl',      -- 호주 연방법령등록부
                   'us-fr',       -- 미국 연방관보
                   'uk-leg',      -- 영국 legislation.gov.uk
                   'at-ris',      -- 오스트리아 연방법령정보시스템(연방관보)
                   'se-riksdag'   -- 스웨덴 의회 공개데이터(법령집)
                 )),
  country        text        not null,               -- 나라 코드: CN, VN, JP, AU, US, GB, AT, SE
  doc_key        text        not null,               -- 사이트 안 문서 번호(없으면 원문 주소)
  title          text        not null,               -- 원문 제목 그대로
  doc_type       text        not null default '',    -- 사이트가 준 종류(Rule, Verordnung, 문서 번호 등)
  issuer         text        not null default '',    -- 사이트가 준 발행 기관(없으면 빈 글자)
  published_on   date,                               -- 사이트가 준 발행(공포·개정)일
  url            text        not null,               -- 원문 링크
  item_nos       int[]       not null default '{}',  -- 걸린 품목 번호
  matched_terms  text[]      not null default '{}',  -- 걸린 말(품목 외국어 이름, CAS, HS)
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  is_active      boolean     not null default true,
  constraint regulation_overseas_docs_key unique (source, doc_key)
);

create index if not exists regulation_overseas_docs_first_seen
  on public.regulation_overseas_docs (first_seen_at desc);

comment on table public.regulation_overseas_docs is
  '해외 9곳에서 찾은 품목 관련 규제·법령 문서(원문 제목·링크). 같은 줄 기준: source + doc_key';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_overseas_docs enable row level security;
revoke all on table public.regulation_overseas_docs from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_overseas_docs to service_role;

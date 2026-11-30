-- 규제(regulation) 기능 표
-- 관리 품목의 수입요건(세관장확인)과 화학물질 규제 정보(A·B·C)의 "현재 상태"를 두고,
-- 매번 새로 조회한 결과와 비교해 바뀐 내역을 regulation_changes에 남긴다.
-- 앱과 실행 파일은 서버에서 secret 키(service_role)로만 읽고 쓴다.
--
-- 바뀐 내역 보기 (Supabase 대시보드 > SQL Editor):
--   select * from public.regulation_changes order by detected_at desc limit 50;

-- 1. 세관장확인 현재 상태 (HSK 10자리별 수입요건)
create table if not exists public.regulation_customs_requirements (
  id             bigint generated always as identity primary key,
  hs_code        text        not null,               -- HSK 10자리
  law_code       text        not null,               -- 세관장확인 법령 코드
  law_name       text        not null,               -- 법령 이름
  agency_code    text        not null,               -- 요건승인기관 코드
  agency_name    text        not null,               -- 요건승인기관 이름
  document_name  text        not null,               -- 요건확인 서류 이름
  start_date     text        not null default '',    -- 적용 시작일 (API가 준 그대로, 예: 20200406)
  first_seen_at  timestamptz not null default now(), -- 처음 본 때
  last_seen_at   timestamptz not null default now(), -- 마지막으로 본 때
  is_active      boolean     not null default true,  -- 지금도 있는지 (없어지면 false)
  constraint regulation_customs_requirements_key
    unique (hs_code, law_code, agency_code, document_name)
);

comment on table public.regulation_customs_requirements is
  '세관장확인 수입요건 현재 상태. 같은 줄 기준: hs_code + law_code + agency_code + document_name';

-- 2. 화학물질 규제 정보 현재 상태 (A 한국환경공단, B 안전보건공단 MSDS, C 소방청)
create table if not exists public.regulation_chem_facts (
  id             bigint generated always as identity primary key,
  cas            text        not null,               -- CAS 번호
  source         text        not null check (source in ('A', 'B', 'C')),
  category       text        not null,               -- 분류 이름 (검색 결과가 없으면 빈 글자)
  value          text        not null,               -- 값 ('해당 없음', '검색 결과 없음' 포함)
  notice_info    text        not null default '',    -- 고시 번호·날짜 (있으면)
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  is_active      boolean     not null default true,
  constraint regulation_chem_facts_key unique (cas, source, category)
);

comment on table public.regulation_chem_facts is
  '화학물질 규제 정보(A·B·C) 현재 상태. 같은 줄 기준: cas + source + category';

-- 3. 바뀐 내역
create table if not exists public.regulation_changes (
  id            bigint generated always as identity primary key,
  detected_at   timestamptz not null default now(),  -- 찾아낸 때
  source        text        not null
    check (source in ('customs', 'A', 'B', 'C', 'law')), -- customs = 세관장확인, law = 국가법령정보
  change_type   text        not null check (change_type in ('추가', '삭제', '값 변경')),
  item_no       integer,                             -- 관리 품목 번호 (items.ts)
  name_ko       text,                                -- 품명
  key           text        not null,                -- hs_code 또는 cas
  field         text        not null,                -- 바뀐 칸 (추가·삭제는 줄 이름)
  before_value  text,                                -- 바뀌기 전 (추가면 비어 있음)
  after_value   text,                                -- 바뀐 뒤 (삭제면 비어 있음)
  applies       text        not null
    check (applies in ('항상', '용도에 따라', '해당 없음(다른 물질)', '확인 필요')),
  reviewed      boolean     not null default false   -- 담당자가 확인했는지
);

comment on table public.regulation_changes is '규제 변경 내역. 담당자가 확인하면 reviewed = true';

create index if not exists regulation_changes_detected_idx
  on public.regulation_changes (detected_at desc);
create index if not exists regulation_changes_unreviewed_idx
  on public.regulation_changes (reviewed) where reviewed = false;

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_customs_requirements enable row level security;
alter table public.regulation_chem_facts enable row level security;
alter table public.regulation_changes enable row level security;
revoke all on table public.regulation_customs_requirements from anon, authenticated;
revoke all on table public.regulation_chem_facts from anon, authenticated;
revoke all on table public.regulation_changes from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_customs_requirements to service_role;
grant select, insert, update, delete on table public.regulation_chem_facts to service_role;
grant select, insert, update, delete on table public.regulation_changes to service_role;

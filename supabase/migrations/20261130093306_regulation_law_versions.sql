-- 규제: 감시하는 법령·행정규칙의 지금 판 (국가법령정보 OPEN API)
-- 매일 실행 때 현행 판을 조회해 이 표와 비교하고, 판이 바뀌면 regulation_changes 에 source = 'law' 로 남긴다.
-- 감시 목록은 app/(app)/regulation/_lib/law-watch.ts 에 있다. 앱은 서버에서 secret 키(service_role)로만 읽고 쓴다.
-- 칸은 OPEN API 응답 항목에 맞췄다:
--   법령(target=law):       법령ID, 법령명한글, 법령구분명, 법령일련번호, 공포일자, 공포번호, 제개정구분명, 시행일자, 소관부처명
--   행정규칙(target=admrul): 행정규칙ID, 행정규칙명, 행정규칙종류, 행정규칙일련번호, 발령일자, 발령번호, 제개정구분명, 시행일자, 소관부처명

create table if not exists public.regulation_law_versions (
  id               bigint generated always as identity primary key,
  kind             text        not null check (kind in ('law', 'admrul')), -- law 법령, admrul 행정규칙
  law_key          text        not null,               -- 법령ID / 행정규칙ID
  name             text        not null,               -- 법령명한글 / 행정규칙명
  law_type         text        not null default '',    -- 법령구분명(법률·대통령령…) / 행정규칙종류(고시…)
  version_key      text        not null,               -- 법령일련번호 / 행정규칙일련번호 (판이 바뀌면 바뀐다)
  promulgated_on   date,                               -- 공포일자 / 발령일자
  promulgation_no  text        not null default '',    -- 공포번호 / 발령번호
  revision_type    text        not null default '',    -- 제개정구분명 (일부개정, 타법개정 …)
  effective_on     date,                               -- 시행일자
  ministry         text        not null default '',    -- 소관부처명
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  is_active        boolean     not null default true,  -- 감시 목록에서 빠지면 false
  constraint regulation_law_versions_key unique (kind, law_key)
);

comment on table public.regulation_law_versions is
  '감시 법령·행정규칙의 지금 판(국가법령정보). 같은 줄 기준: kind + law_key';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_law_versions enable row level security;
revoke all on table public.regulation_law_versions from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_law_versions to service_role;

-- 76단계(2026-12-09): 규제 HS부호·표준품명 목록을 저장소 JSON 대신 DB 로(공공데이터포털 15049722·15049721 파일).
-- 판(version)을 통째로 넣고, 다 들어가면 "지금 판"(is_current) 표시만 옮긴다(regulation_hs_set_current).
-- 저장 중 실패하면 새 판은 status 'loading'/'failed' 로 남고 지금 판은 그대로라, 화면·매일 확인은 지난 목록을 계속 쓴다.
-- 읽을 때 적용종료일·만료일로 거르지 않는다(새 파일이 늦게 나와도 지난 판을 그대로 씀). 다시 실행해도 결과가 같다.
-- 처음 넣기: app/(app)/regulation/_lib/seed-hs-list.mjs(기본 dry-run, --write 로 넣음).

-- 1) 판 목록
create table if not exists public.regulation_hs_list_versions (
  id              bigint generated always as identity primary key,
  kind            text        not null check (kind in ('hs_codes', 'std_names')), -- HS부호 / 표준품명
  source_file     text        not null,                                -- 올린 파일 이름
  source_modified date        null,                                    -- 원본 파일 수정일(포털 수정일)
  storage_path    text        null,                                    -- 보관함 regulation-hs-files 안 원본 경로(처음 넣기는 null)
  row_count       integer     not null default 0,                      -- 넣은 줄 수
  status          text        not null default 'loading' check (status in ('loading', 'ready', 'failed')),
  is_current      boolean     not null default false,                  -- 지금 쓰는 판(종류마다 하나)
  uploaded_by     text        not null default '',                     -- 올린 사람 이메일(처음 넣기는 'seed')
  uploaded_at     timestamptz not null default now(),
  note            text        null                                     -- 확인 결과 요약
);
create unique index if not exists regulation_hs_list_versions_current
  on public.regulation_hs_list_versions (kind) where is_current;
comment on table public.regulation_hs_list_versions is
  '규제: HS부호·표준품명 목록 판(공공데이터포털 15049722·15049721 파일). 지금 판(is_current)이 쓸 목록';

-- 2) HS부호 10자리(판마다)
create table if not exists public.regulation_hs_codes (
  version_id   bigint not null references public.regulation_hs_list_versions (id) on delete cascade,
  hs10         text   not null check (hs10 ~ '^\d{10}$'),
  name_ko      text   not null default '',   -- 한글품목명
  parent_name  text   not null default '',   -- 8자리 상위 이름
  name_en      text   not null default '',   -- 영문품목명
  starts_on    date   null,                  -- 적용시작일자(원본 그대로, 거르는 데 쓰지 않음)
  ends_on      date   null,                  -- 적용종료일자(원본 그대로, 거르는 데 쓰지 않음)
  primary key (version_id, hs10)
);
comment on table public.regulation_hs_codes is '규제: HS부호 10자리 목록(판마다). 공공데이터포털 관세청_HS부호';

-- 3) 표준품명(판마다, 같은 HS·같은 이름은 한 줄)
create table if not exists public.regulation_hs_std_names (
  id          bigint generated always as identity primary key,
  version_id  bigint not null references public.regulation_hs_list_versions (id) on delete cascade,
  hs10        text   not null check (hs10 ~ '^\d{10}$'),
  name_ko     text   not null default '',
  name_en     text   not null default '',
  starts_on   date   null,                   -- 시작일자(원본 그대로, 거르는 데 쓰지 않음)
  ends_on     date   null,                   -- 만료일자(원본 그대로, 거르는 데 쓰지 않음)
  unique (version_id, hs10, name_ko, name_en)
);
create index if not exists regulation_hs_std_names_hs10 on public.regulation_hs_std_names (version_id, hs10);
comment on table public.regulation_hs_std_names is '규제: HS 표준품명 목록(판마다). 공공데이터포털 관세청_표준품명';

-- 4) 지금 판 옮기기(한 번에): 다 넣은(ready) 판만, 같은 종류의 지난 판 표시를 끄고 새 판을 켠다
create or replace function public.regulation_hs_set_current(p_version_id bigint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_kind text;
begin
  select kind into v_kind from public.regulation_hs_list_versions where id = p_version_id and status = 'ready';
  if v_kind is null then
    raise exception '판 %이(가) 없거나 아직 다 넣지 않았습니다', p_version_id;
  end if;
  update public.regulation_hs_list_versions set is_current = false where kind = v_kind and is_current and id <> p_version_id;
  update public.regulation_hs_list_versions set is_current = true where id = p_version_id;
end;
$$;
revoke all on function public.regulation_hs_set_current(bigint) from public, anon, authenticated;
grant execute on function public.regulation_hs_set_current(bigint) to service_role;

-- 4-1) 이름으로 HS 후보 찾기(품목 추가 "이름으로 찾기"): 지금 판의 표준품명(한글·영문)과 HS부호 한글품목명·8자리 상위 이름에서.
--      띄어쓰기·대소문자 무시. rank 0 = 이름이 같음, 1 = 앞이 같음, 2 = 들어 있음. 같은 HS 는 부르는 쪽(hs-files.ts)이 한 번만 쓴다
create or replace function public.regulation_hs_find_by_name(p_q text, p_limit integer default 150)
returns table (hs10 text, matched text, src text, rank integer)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (select lower(regexp_replace(coalesce(p_q, ''), '\s+', '', 'g')) as q),
  v as (select id, kind from public.regulation_hs_list_versions where is_current),
  cand as (
    select s.hs10, x.name as matched, '표준품명'::text as src
    from public.regulation_hs_std_names s
    join v on v.kind = 'std_names' and s.version_id = v.id
    cross join lateral (values (s.name_ko), (s.name_en)) as x(name)
    union all
    select c.hs10, x.name, 'HS부호'::text
    from public.regulation_hs_codes c
    join v on v.kind = 'hs_codes' and c.version_id = v.id
    cross join lateral (values (c.name_ko), (c.parent_name)) as x(name)
  ),
  normed as (select cand.*, lower(regexp_replace(cand.matched, '\s+', '', 'g')) as n from cand)
  select normed.hs10, normed.matched, normed.src,
         case when normed.n = q.q then 0 when left(normed.n, length(q.q)) = q.q then 1 else 2 end as rank
  from normed, q
  where q.q <> '' and normed.n <> '' and strpos(normed.n, q.q) > 0
  order by rank, length(normed.matched), normed.hs10
  limit greatest(1, least(p_limit, 1000));
$$;
revoke all on function public.regulation_hs_find_by_name(text, integer) from public, anon, authenticated;
grant execute on function public.regulation_hs_find_by_name(text, integer) to service_role;

-- 5) RLS: 다른 regulation_ 표와 같게(켜고, 정책 없이 service_role 만)
alter table public.regulation_hs_list_versions enable row level security;
alter table public.regulation_hs_codes enable row level security;
alter table public.regulation_hs_std_names enable row level security;
revoke all on table public.regulation_hs_list_versions from anon, authenticated;
revoke all on table public.regulation_hs_codes from anon, authenticated;
revoke all on table public.regulation_hs_std_names from anon, authenticated;
grant select, insert, update, delete on table public.regulation_hs_list_versions to service_role;
grant select, insert, update, delete on table public.regulation_hs_codes to service_role;
grant select, insert, update, delete on table public.regulation_hs_std_names to service_role;

-- 6) 원본 파일 보관함(비공개, 20MB). 견적 quote-order-files 와 같은 방식(서버가 올릴 자리를 만들고 브라우저가 올림, 76-2b)
--    application/vnd.ms-excel: 윈도에서 CSV 를 고르면 이 종류로 올라가는 일이 많다
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('regulation-hs-files', 'regulation-hs-files', false, 20971520,
        array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv',
              'application/vnd.ms-excel', 'application/octet-stream'])
on conflict (id) do nothing;

notify pgrst, 'reload schema';

-- 규제: 해외 규제에 EU(출판국 CELLAR SPARQL, source 'eu-cellar', country 'EU')와 캐나다 법령 묶음(Justice Laws, source 'ca-justice', country 'CA')을 더한다(2026-12-04, 29단계).
-- 1) regulation_overseas_docs.source 허용 값 제한(check)을 지우고 두 값을 더해 다시 만든다(25단계 인도와 같은 방법). 표의 줄은 바꾸지 않는다.
-- 2) regulation_overseas_docs.date_basis: 공포일 칸이 무엇인지(EU: '관보 게재일' 또는 '문서일'). 다른 사이트는 null.
-- 3) 새 표 regulation_overseas_laws: 해외 법령 묶음 감시(캐나다)의 법령마다 마지막 개정일과 걸린 품목·원문 조각.
--    개정일이 바뀌면 overseas-check.ts 가 regulation_overseas_docs 에 "법령 개정" 한 줄을 넣는다(새 해외 문서 카드). 처음 저장은 기준만.

do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'regulation_overseas_docs'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%(source = ANY%' -- source 허용 값 목록만
  loop
    execute format('alter table public.regulation_overseas_docs drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.regulation_overseas_docs
  add constraint regulation_overseas_docs_source_check check (source in (
    'cn-gov',      -- 중국 국무원 최신 정책
    'cn-mem',      -- 중국 응급관리부 통지·공고
    'vn-vanban',   -- 베트남 정부 법령문서
    'jp-egov',     -- 일본 e-Gov 법령검색
    'au-frl',      -- 호주 연방법령등록부
    'us-fr',       -- 미국 연방관보
    'uk-leg',      -- 영국 legislation.gov.uk
    'at-ris',      -- 오스트리아 연방법령정보시스템(연방관보)
    'se-riksdag',  -- 스웨덴 의회 공개데이터(법령집)
    'in-dcpc',     -- 인도 화학석유화학부 QCO(품질관리명령) 공고 목록
    'eu-cellar',   -- EU 출판국 CELLAR(EU 관보 법령)
    'ca-justice'   -- 캐나다 법무부 법령(법령 묶음 개정 감시)
  ));

alter table public.regulation_overseas_docs
  add column if not exists date_basis text null; -- 공포일 칸이 무엇인지(EU '관보 게재일' / '문서일'). 다른 사이트는 null

create table if not exists public.regulation_overseas_laws (
  id              bigint      generated always as identity primary key,
  source          text        not null check (source in ('ca-justice')), -- 출처(지금은 캐나다 법령만)
  law_id          text        not null,                                   -- 법령 ID(예: SOR-2002-359, C-38.8)
  title           text        not null,                                   -- 법령 원문 제목
  url             text        not null,                                   -- 원문(사람이 보는 화면 주소)
  last_amended_on date        null,                                       -- 마지막 개정일(XML lims:lastAmendedDate)
  item_hits       jsonb       not null default '[]'::jsonb,               -- 걸린 품목 [{no, term, snippet}] (snippet = 원문 조각 그대로)
  first_seen_at   timestamptz not null,
  last_seen_at    timestamptz not null,
  constraint regulation_overseas_laws_key unique (source, law_id)
);

comment on table public.regulation_overseas_laws is
  '해외 법령 묶음 감시(캐나다 Justice Laws): 법령마다 마지막 개정일과 걸린 품목·원문 조각. 같은 줄 기준: source + law_id';

alter table public.regulation_overseas_laws enable row level security;
revoke all on table public.regulation_overseas_laws from anon, authenticated;
grant select, insert, update, delete on table public.regulation_overseas_laws to service_role;

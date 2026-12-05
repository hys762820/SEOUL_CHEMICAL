-- 규제(42단계, 2026-12-05): 화학물질 출처 두 곳을 더한다. 새 표 없이 출처 칸에 D·E 만 더한다.
--   D = 유독물 GHS(한국환경공단, 공공데이터포털 15149423): 신호어·그림문자·M계수·GHS 분류(항목별 등급·유해위험코드)
--   E = 해상 위험물 IMDG(해양수산부, 공공데이터포털 15029605): 소방청 UN 번호로 찾은 등급·부위험성·포장등급·EmS·적재방법·특별규정
-- regulation_chem_facts: 같은 줄 = cas + source + category (지금 규칙 그대로). regulation_changes: 값이 바뀐 기록.

do $$
declare
  c record;
begin
  -- 두 표에서 source 칸만 보는 check 제약을 찾아 지운다(이름을 짐작하지 않는다).
  for c in
    select rel.relname, con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname in ('regulation_chem_facts', 'regulation_changes')
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%source%'
  loop
    execute format('alter table public.%I drop constraint %I', c.relname, c.conname);
  end loop;
end
$$;

alter table public.regulation_chem_facts
  add constraint regulation_chem_facts_source_check
  check (source in ('A', 'B', 'C', 'D', 'E'));

alter table public.regulation_changes
  add constraint regulation_changes_source_check
  check (source in ('customs', 'A', 'B', 'C', 'D', 'E', 'law'));

comment on column public.regulation_chem_facts.source is
  'A 화학물질 정보(환경공단) · B MSDS(안전보건공단) · C 위험물(소방청) · D 유독물 GHS(환경공단) · E 해상 위험물 IMDG(해양수산부)';
-- 이미 있는 표라 RLS·권한은 바꾸지 않는다.

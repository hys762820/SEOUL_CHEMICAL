-- 60단계(2026-12-08): 식품첨가물공전(F) 출처를 화학물질 표·변경 내역 source 제약에 더한다. 새 표·칸 없음(42단계 D·E 와 같은 방식).
-- 새 표 없이 regulation_chem_facts 와 regulation_changes 의 source 칸에 F(식품첨가물공전, 식약처 식품안전나라 I0950)만 더한다(42단계 D·E 와 같은 방식).
--   F = 식품첨가물공전   cas = 품목 CAS, category 예: '식품첨가물 기준 > 납'(value '2.0 ppm 이하'), notice_info = 공전 이름(예 '글리세린')
-- 줄 수 예상: 18종 165줄(2026-12-08 공전 6,895줄 중 우리 품목).

do $$
declare
  c record;
begin
  -- source 칸만 보는 check 제약을 찾아 지운다(이름을 짐작하지 않는다)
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
  check (source in ('A', 'B', 'C', 'D', 'E', 'F'));

alter table public.regulation_changes
  add constraint regulation_changes_source_check
  check (source in ('customs', 'A', 'B', 'C', 'D', 'E', 'F', 'law'));

comment on column public.regulation_chem_facts.source is
  'A 화학물질 정보(환경공단) · B MSDS(안전보건공단) · C 위험물(소방청) · D 유독물 GHS(환경공단) · E 해상 위험물 IMDG(해수부) · F 식품첨가물공전(식약처 식품안전나라)';
-- 권한·RLS 는 이미 있는 표라 바꾸지 않는다.

-- 규제: regulation_changes.applies 에 '공통 적용' 추가.
-- 감시 법령 중 품목과 상관없이 수입·화학물질 전반에 적용되는 법(관세법, 세관장확인 고시, 위험물안전관리법,
-- 산업안전보건법, 화학물질의 등록 및 평가 등에 관한 법률)의 개정에 쓴다(law-watch.ts).
-- 이미 있는 줄의 applies 는 바꾸지 않는다. 표 권한·RLS는 그대로다.

-- 처음 표를 만들 때 열 안에 이름 없이 쓴 check 제약이라 이름을 추측하지 않고,
-- regulation_changes 의 check 제약 중 applies 칸만 보는 것을 찾아 지운다.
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
      and rel.relname = 'regulation_changes'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%applies%'
  loop
    execute format('alter table public.regulation_changes drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.regulation_changes
  add constraint regulation_changes_applies_check
  check (applies in ('항상', '용도에 따라', '해당 없음(다른 물질)', '확인 필요', '공통 적용'));

-- 규제(2026-12-04, 31단계):
-- 1) regulation_law_notices 에 기관 누리집 행정예고(식약처·농진청·관세청)를 넣을 수 있게 kind '기관'과 agency(출처 기관) 칸을 더한다.
--    국민참여입법센터에 행정예고를 올리지 않는 기관이라(27단계 확인) 각 기관 누리집 게시판에서 받는다. 담당자 이름은 저장하지 않는다(담당 부서만).
-- 2) regulation_antidumping_rules 에 rate_rows(공급국·공급자·관세율, 고시 첨부 HWPX 표의 원문 값 그대로)를 더한다.

do $$
declare
  c record;
begin
  -- kind 칸의 허용 값 제한(이름은 자동으로 붙었으므로 정의로 찾는다)
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'regulation_law_notices'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%kind%'
  loop
    execute format('alter table public.regulation_law_notices drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.regulation_law_notices
  add constraint regulation_law_notices_kind_check check (kind in ('입법', '행정', '기관'));

alter table public.regulation_law_notices
  add column if not exists agency text null; -- kind '기관'일 때 출처 기관(식약처·농진청·관세청)

alter table public.regulation_antidumping_rules
  add column if not exists rate_rows jsonb not null default '[]'::jsonb; -- [{country, supplier, rate}] 원문 값 그대로. 비면 "원문 확인"

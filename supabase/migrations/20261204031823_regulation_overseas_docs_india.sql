-- 규제: 해외 규제 10번째 출처로 인도(화학석유화학부 QCO 공고 목록, source 'in-dcpc', country 'IN')를 넣을 수 있게 한다(2026-12-04, 25단계).
-- regulation_overseas_docs.source 의 허용 값 제한(check)을 지우고 'in-dcpc' 를 더해 다시 만든다. 표의 줄은 바꾸지 않는다.
-- country 칸은 제한이 없다. 표 권한(RLS 켜짐, 정책 없음, service_role 만)은 그대로다.

do $$
declare
  c record;
begin
  -- source 칸의 허용 값 제한(이름은 자동으로 붙었으므로 정의로 찾는다)
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'regulation_overseas_docs'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%(source = ANY%' -- source 허용 값 목록만(effective_source 길이 제한은 건드리지 않음)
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
    'in-dcpc'      -- 인도 화학석유화학부 QCO(품질관리명령) 공고 목록
  ));

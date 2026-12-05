-- 규제(2026-12-04, 33단계): 해외 규제에 KOTRA 일본 글로벌 이슈 모니터링(공공데이터포털 15178608)을 "참고 동향"으로 더한다(32단계 중국과 같은 방식).
-- regulation_overseas_docs.source 허용 값 제한(check)을 지우고 'kr-kotra-jp' 를 더해 다시 만든다(32단계 120548 과 같은 방법). 표의 줄은 바꾸지 않는다.
-- 요약 칸(summary)은 32단계에서 이미 만들었다.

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
    'ca-justice',  -- 캐나다 법무부 법령(법령 묶음 개정 감시)
    'kr-kotra-cn', -- KOTRA 중국 글로벌 이슈 모니터링(참고 동향, 법령 원문 아님)
    'kr-kotra-jp'  -- KOTRA 일본 글로벌 이슈 모니터링(참고 동향, 법령 원문 아님)
  ));

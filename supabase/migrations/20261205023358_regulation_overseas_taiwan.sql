-- 규제(2026-12-05, 36단계): 해외 규제에 대만 法務部 全國法規資料庫 법령 묶음 감시(source 'tw-moj', 발행국 TW)를 더한다(29단계 캐나다와 같은 방식).
-- 1) regulation_overseas_laws.source 허용 값 제한(check)을 지우고 ('ca-justice', 'tw-moj') 로 다시 만든다. 표의 줄은 바꾸지 않는다.
-- 2) regulation_overseas_docs.source 허용 값 제한을 지우고 'tw-moj' 를 더해 다시 만든다(32·33단계와 같은 방법). 修正日期가 바뀌면 "법령 개정" 줄이 이 표에 들어간다.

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
      and rel.relname = 'regulation_overseas_laws'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%source%' -- source 허용 값 목록만
  loop
    execute format('alter table public.regulation_overseas_laws drop constraint %I', c.conname);
  end loop;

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

alter table public.regulation_overseas_laws
  add constraint regulation_overseas_laws_source_check check (source in (
    'ca-justice',  -- 캐나다 법무부 법령
    'tw-moj'       -- 대만 法務部 全國法規資料庫
  ));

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
    'kr-kotra-jp', -- KOTRA 일본 글로벌 이슈 모니터링(참고 동향, 법령 원문 아님)
    'tw-moj'       -- 대만 法務部 全國法規資料庫(법령 묶음 개정 감시)
  ));

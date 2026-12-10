-- 86단계(2026-12-09): 인도 표준국(bis.gov.in) 출처 'in-bis' 를 regulation_overseas_docs.source 허용 값에 더한다.
-- 지금 값(20곳)은 20261208060515_regulation_overseas_vn_congbao.sql 그대로, 'in-bis' 하나만 더한다. 새 표·칸 없음.
-- 다시 실행해도 결과가 같다(제약을 지우고 다시 만든다).

alter table public.regulation_overseas_docs drop constraint if exists regulation_overseas_docs_source_check;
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
    'tw-moj',      -- 대만 法務部 全國法規資料庫(법령 묶음 개정 감시)
    'eu-a2m',      -- EU 수입 조치(Access2Markets, 44단계)
    'us-itc',      -- 미국 무역위원회 조사 현황(46단계)
    'uk-govuk',    -- 영국 GOV.UK 기관 안내·규정(46단계)
    'in-egazette', -- 인도 관보(The Gazette of India) 특별호 중 4개 부처의 품목·규제 고시(제목·관보 번호만, 48단계)
    'vn-congbao',  -- 베트남 전자관보(Công báo) 게재 문서(제목·번호·날짜·링크만, 63단계)
    'in-bis'       -- 인도 표준국 의무 인증 제품 표·시행 예정 QCO 표(제목·번호·날짜·링크만, 86단계)
  ));

notify pgrst, 'reload schema';

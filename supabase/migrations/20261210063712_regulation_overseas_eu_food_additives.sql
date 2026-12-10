-- 98단계(2026-12-10): EU 식품·사료 포털 식품첨가물 DB 출처 'eu-food-additives'.
-- 1) regulation_overseas_docs.source: 지금 값(31곳)은 20261210061706_regulation_overseas_jp_caa.sql 그대로, 'eu-food-additives' 하나만 더한다.
-- 2) regulation_overseas_measures.source: 지금 값('eu-a2m','jp-customs','tw-customs','tw-cha')은 20261210055411_regulation_overseas_tw_cha.sql 그대로,
--    'eu-food-additives'를 더한다(우리 E번호·그 그룹 사용 조건 → 품목 상세 '현재 적용 규제'). 읽는 곳은 모두 출처로 거른다.
-- 새 표·칸 없음(지문·예전 조건 줄은 실행 기록 note). 다시 실행해도 결과가 같다(제약을 지우고 다시 만든다).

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
    'in-bis',      -- 인도 표준국 의무 인증 제품 표·시행 예정 QCO 표(제목·번호·날짜·링크만, 86단계)
    'vn-chinhphu-draft', -- 베트남 정부 포털 법령 초안 의견수렴(제목·날짜·부처·첨부 이름과 링크만, 11단계)
    'vn-vbpl',     -- 베트남 국가 법률 DB: 저장한 베트남 문서의 효력 상태 바뀜·통합본 생김(효력 상태·날짜·링크만, 12단계)
    'jp-customs',  -- 일본 세관 새 소식·특수관세 변경·사전교시 회답(제목·번호·날짜·세율·링크만, 88단계)
    'jp-maff',     -- 일본 농림수산성 비료 고시·통지 바뀜(제목·번호·날짜·링크만, 90단계)
    'jp-mhlw',     -- 일본 후생노동성 직장 화학물질 대책 新着(라벨·SDS 대상물질·대체화학명·규칙 개정, 제목·날짜·링크만, 91단계)
    'jp-nite',     -- 일본 NITE-CHRIP 업데이트 이력: 우리 품목이 법·규제 목록에 추가·삭제·수정(정보원 이름·회차 날짜·링크만, CAS 없음, 92단계)
    'tw-trade',    -- 대만 국제무역서 공고: 우리 품목 HS·번체 이름이 걸린 수출입 규정 변경·수출 통제·반덤핑(제목·날짜·CCC·규정 코드·링크만, 公示送達 제외, 93단계)
    'tw-customs',  -- 대만 關務署: 우리 품목 반덤핑·상계관세 사건 변경, 업무 공고, 규칙 개정 회신(제목·날짜·공고 번호·링크만, 개인·회사 처분 제외, 94단계)
    'tw-cha',      -- 대만 環境部化學物質管理署: 독성·관심화학물질 지정 공고, 화학물질 규칙 초안, 57종 식품안전 우려 물질 목록 변경(제목·날짜·링크·목록 내용만, 96단계)
    'jp-caa',      -- 일본 消費者庁 식품첨가물: 「第2 添加物」 개정 고시(각조 제목에 우리 품목)·기존첨가물 명부·통지(제목·번호·날짜·링크만, 97단계)
    'eu-food-additives' -- EU 식품·사료 포털 식품첨가물 DB: 우리 E번호·그 그룹 사용 조건 변경(E번호·조건·근거 규정·링크만, 98단계)
  ));

alter table public.regulation_overseas_measures drop constraint if exists regulation_overseas_measures_source_check;
alter table public.regulation_overseas_measures
  add constraint regulation_overseas_measures_source_check check (source in (
    'eu-a2m',      -- EU 수입 조치(44단계)
    'jp-customs',  -- 일본 세관 특수관세 부과 중·조사 중(우리 품목 줄만, 88단계)
    'tw-customs',  -- 대만 關務署 반덤핑·상계관세 조사 중·부과 중(우리 품목 사건만, 번체 물품 이름으로 맞춤, 94단계)
    'tw-cha',      -- 대만 57종 식품안전 우려 화학물질 목록의 우리 품목 줄(CAS 우선, 품목 상세 '현재 적용 규제', 96단계)
    'eu-food-additives' -- EU 식품첨가물 DB 우리 E번호·그 그룹의 지금 사용 조건(품목 상세 '현재 적용 규제', 98단계)
  ));

notify pgrst, 'reload schema';

-- 규제(44단계, 2026-12-05): EU 수입 조치(참고). European Commission Access2Markets 관세 조치 중 일반 관세가 아닌 것(반덤핑·상계·세이프가드 등).
-- 품목 HS6 × 원산지(CN·IN·VN)마다 지금 걸려 있는 조치 한 줄. 회사별 세율은 한 줄에 범위로 묶는다.
-- 같은 줄 = source + hs6 + origin + measure_type + regulation_id + goods_desc. 매일 비교 값 = rate·company_rates·start_on·end_on.
-- 조치가 생기거나·끝나거나·바뀌면 regulation_overseas_docs 에 한 줄(source 'eu-a2m', "새 해외 문서" 카드). 처음은 기준 저장만.

create table if not exists public.regulation_overseas_measures (
  id              bigint      generated always as identity primary key,
  source          text        not null check (source in ('eu-a2m')),     -- 출처(지금은 EU Access2Markets 만)
  hs6             text        not null,                                   -- 우리 품목 HS6 (부른 주소)
  origin          text        not null,                                   -- 부른 원산지 ISO2 (CN, IN, VN)
  measure_type    text        not null,                                   -- measureType 번호 (552 확정 반덤핑 등)
  measure_name    text        not null,                                   -- type 원문 (Definitive anti-dumping duty)
  measure_origin  text        not null default '',                        -- 응답 origin 원문 (China, ERGA OMNES)
  goods_desc      text        not null default '',                        -- 세분 품목 설명 원문(응답 description)
  regulation_id   text        not null default '',                        -- 근거 규정 번호 원문 (R2307520)
  celex           text        not null default '',                        -- 규칙으로 바꾼 CELEX (32023R0752)
  celex_ok        boolean     not null default false,                     -- EU 출판국 CELLAR 에 그 CELEX 가 있는지 확인됨(원문 링크는 이때만)
  rate            text        not null default '',                        -- 기본 세율(회사 지정 없는 줄·"Other", 예 53.20%)
  company_rates   text        not null default '',                        -- 회사별 세율 범위(예 5.60%~27.10%), 없으면 빈 글자
  company_count   integer     not null default 0,                         -- 회사별 세율이 있는 회사 수
  start_on        date        null,
  end_on          date        null,                                       -- 01/01/3000 이나 빈 값은 null
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  is_active       boolean     not null default true,                      -- 지금도 걸려 있는지(없어지면 false, 지우지 않는다)
  constraint regulation_overseas_measures_key unique (source, hs6, origin, measure_type, regulation_id, goods_desc)
);

comment on table public.regulation_overseas_measures is
  '해외 수입 조치(참고). eu-a2m = European Commission Access2Markets (CC BY 4.0) 관세 조치 중 일반 관세가 아닌 것. 같은 줄: source + hs6 + origin + measure_type + regulation_id + goods_desc';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_overseas_measures enable row level security;
revoke all on table public.regulation_overseas_measures from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_overseas_measures to service_role;

-- 바뀐 조치를 "새 해외 문서" 한 줄로 남기려고 regulation_overseas_docs.source 에 eu-a2m 을 더한다(36단계 목록 + eu-a2m).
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
    'eu-a2m'       -- EU 수입 조치(Access2Markets, 조치 생김·끝남·바뀜, 44단계)
  ));

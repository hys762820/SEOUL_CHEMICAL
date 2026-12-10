-- 규제(46단계, 2026-12-06): 미국 무역위원회 조사 현황(us-itc) 새 표 + 해외 문서 출처 값 두 개(us-itc, uk-govuk).
-- 다시 실행해도 결과가 같다(if not exists, 출처 값 제한은 지우고 다시 만든다).

-- 미국 무역위원회(USITC) 조사 데이터(IDS)의 수입 피해 조사 하나 = 한 줄. 매일 해외 확인이 비교한다(_lib/us-itc.ts).
-- 담당자·참가자 이름과 연락처는 읽지도 저장하지도 않는다.
create table if not exists public.regulation_overseas_cases (
  id                bigint      generated always as identity primary key,
  source            text        not null check (source in ('us-itc')),
  investigation_id  integer     not null,                    -- IDS "Investigation ID"
  case_id           integer     not null,                    -- IDS "Case ID"(같은 사건의 예비·최종·재검토 묶음, 원문 링크에 씀)
  inv_no            text        not null,                    -- 조사 번호 원문(official_investigation_number, 없으면 Investigation Number)
  title             text        not null,                    -- Full Title 원문
  countries         text[]      not null default '{}',       -- Countries[].name 원문
  phase             text        not null default '',         -- Investigation Phase(Preliminary, Final, Review …)
  status            text        not null default '',         -- Investigation Status(Active, Adequacy, Completed …)
  start_on          date        null,                        -- Start Date
  vote_on           date        null,                        -- Vote Date(오늘 뒤면 예정)
  determination_on  date        null,                        -- Determination Date, 없으면 Final Determination Date
  orders_summary    text        not null default '',         -- 상무부 반덤핑·상계 명령 번호·나라·발령일(참고만, "부과 중" 판단에 쓰지 않음)
  item_nos          int[]       not null default '{}',       -- 걸린 품목 번호
  matched_terms     text[]      not null default '{}',       -- 걸린 말(미국 제목용 영어 이름)
  first_seen_at     timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),
  is_active         boolean     not null default true,       -- 이번 파일에 없거나 품목이 빠지면 false(지우지 않는다)
  constraint regulation_overseas_cases_key unique (source, investigation_id)
);

comment on table public.regulation_overseas_cases is
  '해외 무역 구제 조사 현황(참고). us-itc = U.S. International Trade Commission, Investigations Database System (공공 영역). 같은 줄: source + investigation_id';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_overseas_cases enable row level security;
revoke all on table public.regulation_overseas_cases from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_overseas_cases to service_role;

-- 해외 문서 출처 값: 지금 16곳 + us-itc(조사 바뀜 줄) + uk-govuk(영국 정부 안내)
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
    'us-itc',      -- 미국 무역위원회 조사 현황(새 조사·상태·단계·결정일·표결일 바뀜, 46단계)
    'uk-govuk'     -- 영국 GOV.UK 기관 안내·규정(search API, 46단계)
  ));

notify pgrst, 'reload schema';

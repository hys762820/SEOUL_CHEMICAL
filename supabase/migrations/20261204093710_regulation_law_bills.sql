-- 규제: 국회 법률안 진행 상황(열린국회정보 Open API "법률안 심사 및 처리(의안검색)" TVBPMBILL11, 2026-12-04 30단계).
-- 감시 법률 11개(law-watch.ts LAWS 의 법률)에 걸린 22대 국회 법률안. 의안명·제안자·단계·날짜는 원문 값 그대로(우리가 요약하지 않음).
-- 같은 줄 기준: bill_id(의안ID). 처음 본 날(first_seen_at) = 제안일 09:00(서울). 처음 저장은 기준만(변경 내역·메일 없음).
-- 단계가 바뀌면 같은 줄을 고치고 stage_history 에 [{stage, on, seen_at}] 를 더한다.

create table if not exists public.regulation_law_bills (
  id              bigint      generated always as identity primary key,
  bill_id         text        not null,                                   -- 의안ID(BILL_ID)
  bill_no         text        not null default '',                        -- 의안번호(BILL_NO)
  age             integer     not null,                                   -- 대수(AGE, 22)
  bill_name       text        not null,                                   -- 의안명 원문(BILL_NAME)
  law_name        text        not null,                                   -- 걸린 감시 법률 이름(law-watch.ts 이름 그대로)
  match_level     text        not null check (match_level in ('걸림', '확인 필요')), -- '확인 필요' = 여러 법을 함께 고치는 안
  proposer        text        not null default '',                        -- 제안자 원문(PROPOSER, 예 "○○○의원 등 10인")
  proposer_kind   text        not null default '',                        -- 제안자구분(의원·위원장·정부)
  proposed_on     date        null,                                       -- 제안일(PROPOSE_DT)
  committee       text        not null default '',                        -- 소관위(CURR_COMMITTEE)
  stage           text        not null,                                   -- 지금 단계(예 "위원회 회부", "법사위 처리(수정가결)", "본회의 원안가결")
  stage_on        date        null,                                       -- 그 단계 날짜
  status          text        not null,                                   -- 계류 중 / 본회의 가결 / 대안반영폐기 / 폐기 / 철회 / 부결 (원문 결과 값으로 나눔)
  result          text        null,                                       -- 원문 처리결과 값(본회의 PROC_RESULT_CD 또는 위원회 CMT_PROC_RESULT_CD)
  transferred_on  date        null,                                       -- 정부 이송일(의안정보 통합 API, 본회의 가결 안만)
  promulgated_on  date        null,                                       -- 공포일(의안정보 통합 API, 본회의 가결 안만)
  link_url        text        not null default '',                        -- 의안 상세(LINK_URL, 의안정보시스템)
  stage_history   jsonb       not null default '[]'::jsonb,               -- 단계 바뀐 기록 [{stage, on, seen_at}]
  first_seen_at   timestamptz not null,
  last_seen_at    timestamptz not null,
  constraint regulation_law_bills_key unique (bill_id)
);

comment on table public.regulation_law_bills is
  '감시 법률 11개에 걸린 국회 법률안과 진행 단계(열린국회정보). 같은 줄 기준: bill_id';

create index if not exists regulation_law_bills_law_idx on public.regulation_law_bills (law_name, status);

alter table public.regulation_law_bills enable row level security;
revoke all on table public.regulation_law_bills from anon, authenticated;
grant select, insert, update, delete on table public.regulation_law_bills to service_role;

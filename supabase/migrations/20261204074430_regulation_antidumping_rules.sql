-- 규제: 덤핑방지관세(반덤핑) 규칙 감시(2026-12-04, 28단계).
-- 국가법령정보 API 로 찾은 "○○산 △△에 대한 덤핑방지관세 부과에 관한 규칙"(재정경제부령·기획재정부령)과
-- "○○산 △△에 대한 잠정덤핑방지관세 부과"(재정경제부고시 등)의 지금 판과, 조문·별표에서 읽은 값(원문 값 그대로), 우리 품목과 맞춘 결과.
-- regulation_law_versions 를 쓰지 않는 까닭: 법령 감시(law-check.ts)가 감시 목록(law-watch.ts 36건)에 없는 이름의 줄을 매일 is_active = false 로 바꾼다.
-- 같은 줄 기준: kind + law_key. 판이 바뀌면 같은 줄을 고친다(변경 내역은 우리 품목에 걸린 규칙만 regulation_changes 에 남긴다).
-- 처음 저장(기준)에는 변경 내역·메일을 만들지 않는다.

create table if not exists public.regulation_antidumping_rules (
  id              bigint      generated always as identity primary key,
  kind            text        not null check (kind in ('부령', '고시')),        -- 덤핑방지관세 부과 규칙 / 잠정덤핑방지관세 고시
  law_key         text        not null,                                         -- 법령ID / 행정규칙ID
  version_key     text        not null,                                         -- 법령일련번호 / 행정규칙일련번호(지금 판)
  name            text        not null,                                         -- 규칙(고시) 이름 그대로
  law_type        text        not null default '',                              -- 재정경제부령·기획재정부령·재정경제부고시 등
  promulgated_on  date        null,                                             -- 공포(발령)일
  promulgation_no text        not null default '',
  effective_on    date        null,                                             -- 시행일
  revision_type   text        not null default '',                              -- 제정·일부개정·타법개정 등
  goods           text        not null default '',                              -- 대상 물품 이름(원문 그대로). 못 읽으면 빈 값 = "원문 확인"
  hs_codes        text[]      not null default '{}',                            -- 조문·별표의 관세율표 번호(숫자만, 6~10자리)
  countries       text        not null default '',                              -- 공급국(원문 그대로)
  rate_values     numeric[]   not null default '{}',                            -- 별표·조문의 덤핑방지관세율(%) 값들. 비면 "원문 확인"(고시는 표가 그림인 경우가 많음)
  period_start    date        null,                                             -- 부과 기간 시작(본문에 있을 때만)
  period_end      date        null,                                             -- 부과 기간 끝(본문에 있을 때만)
  period_text     text        null,                                             -- 기간을 읽은 원문 문장(예: "시행일부터 5년간 …"). 없으면 null = "원문 확인"
  matched_items   jsonb       not null default '[]'::jsonb,                     -- 우리 품목과 맞춘 결과 [{no, level: '걸림'|'확인 필요', hs: [...], names: [...]}]
  is_active       boolean     not null default true,                            -- 지금 목록에 있는지(목록에서 사라지면 false: 부과 기간 끝·폐지)
  body_read_at    timestamptz null,                                             -- 조문·별표를 읽은 시각
  first_seen_at   timestamptz not null,
  last_seen_at    timestamptz not null,
  constraint regulation_antidumping_rules_key unique (kind, law_key)
);

comment on table public.regulation_antidumping_rules is
  '덤핑방지관세 부과 규칙·잠정덤핑방지관세 고시의 지금 판과 우리 품목 맞춤(국가법령정보). 같은 줄 기준: kind + law_key';

alter table public.regulation_antidumping_rules enable row level security;
revoke all on table public.regulation_antidumping_rules from anon, authenticated;
grant select, insert, update, delete on table public.regulation_antidumping_rules to service_role;

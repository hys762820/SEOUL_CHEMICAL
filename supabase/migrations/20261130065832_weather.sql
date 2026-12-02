-- 기상 알림(강설 예보 안내) 표
-- 앱은 서버에서 secret 키(service_role)로만 읽고 쓴다. 브라우저는 DB에 직접 접근하지 않는다.
-- 모든 표에 RLS를 켜고 정책은 만들지 않는다 → anon / authenticated 는 읽기·쓰기 모두 거부된다.
--
-- 표 목록
--   weather_recipients      수신처(아파트 관리사무소 · 시·군·구청). 샘플 단계에서는 가명·가짜 번호만
--   weather_forecast_runs   기상청 호출 기록(서비스 · 발표 시각 · 성공 여부 · 응답)
--   weather_warnings        대설 특보(특보구역 단위)
--   weather_alerts          내부 알림(60% · 70% · 대설 특보)과 공동 확인 기록
--   weather_send_jobs       발송 건(수신처 유형 × 시·도 묶음)
--   weather_send_results    채널별 발송 결과
--   weather_target_filters  묶음별 시·군·구 · 개별 수신처 제외 설정
--   weather_settings        판단 기준 · 안내 문구
--   weather_audit_log       승인 · 취소 · 설정 변경 · 수신거부 처리 기록

-- 수신처
create table if not exists public.weather_recipients (
  id          text primary key,                                  -- 가명 코드. 예: A-0001, G-001
  kind        text not null check (kind in ('apt', 'gov')),       -- apt 아파트 관리사무소 · gov 시·군·구청
  name        text not null,                                     -- 가명 이름
  region_key  text not null,                                     -- 앱 시·도 키. 예: seoul
  sido        text not null,                                     -- 시·도 (기상청 격자표 원문)
  sigungu     text not null,                                     -- 시·군·구 (기상청 격자표 원문)
  area_code   text,                                              -- 행정구역코드
  nx          integer not null,                                  -- 단기예보 격자 X
  ny          integer not null,                                  -- 단기예보 격자 Y
  lat         double precision,
  lon         double precision,
  fax         text,
  mobile      text,
  email       text,
  consent     boolean not null default true,                     -- 수신 동의
  optout      boolean not null default false,                    -- 수신 거부
  optout_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists weather_recipients_region_idx on public.weather_recipients (region_key, kind);

-- 기상청 호출 기록. 같은 서비스 + 발표 시각은 한 번만 저장한다(호출 횟수 절약).
-- payload: 단기예보는 격자별 반나절 요약(원본이 격자당 1천 줄이 넘어 요약만 저장), 중기·특보는 원본 항목
create table if not exists public.weather_forecast_runs (
  id          bigint generated always as identity primary key,
  service     text not null check (service in ('vilage', 'mid', 'wrn')),
  issued_at   text not null,                                     -- 발표 시각 YYYYMMDDHHMM (특보는 조회한 30분 단위 시각)
  fetched_at  timestamptz not null default now(),
  success     boolean not null,
  error       text,
  payload     jsonb,
  unique (service, issued_at)
);

-- 대설 특보 (특보구역 단위). 특보구역 + 종류 + 상태 + 발표 시각은 한 번만
create table if not exists public.weather_warnings (
  id            bigint generated always as identity primary key,
  area_code     text not null,
  area_name     text,
  region_keys   text[] not null default '{}',                    -- 연결된 시·도 키
  sigungu       text[],                                          -- 연결된 시·군·구 (null = 시·도 전체 또는 확인 필요)
  level         text not null check (level in ('watch', 'warning')), -- 주의보 · 경보
  status        text not null check (status in ('on', 'off')),   -- 발령 · 해제
  issued_at     text not null,                                   -- 발표 시각 YYYYMMDDHHMM
  effective_at  text,                                            -- 발효(해제) 시각
  created_at    timestamptz not null default now(),
  unique (area_code, level, status, issued_at)
);

-- 내부 알림. 출처 + 지역 + 단계 + 발표 시각이 같으면 같은 알림(중복 저장 안 함)
create table if not exists public.weather_alerts (
  id             bigint generated always as identity primary key,
  source         text not null check (source in ('fcst', 'wrn')),
  region_key     text not null,
  level          text not null,                                  -- fcst: '1' 60% · '2' 70% / wrn: watch · warning · off
  issued_at      text not null,                                  -- 예보(특보) 발표 시각
  is_sample      boolean not null default false,                 -- 샘플 예보로 만든 알림
  first_seen_at  timestamptz not null default now(),             -- 처음 뜬 시각 (측정용)
  acked_by       text,                                           -- 확인한 직원(로그인 이메일)
  acked_at       timestamptz,
  unique (source, region_key, level, issued_at, is_sample)
);

-- 발송 건. 수신처 유형 × 시·도 하나가 한 묶음
create table if not exists public.weather_send_jobs (
  id             bigint generated always as identity primary key,
  region_key     text not null,
  kind           text not null check (kind in ('apt', 'gov')),
  stage          smallint not null check (stage between 1 and 4), -- ① 예비 ② 강설 예정 ③ 당일 아침 ④ 정정
  issued_at      text not null,                                  -- 판단에 쓴 예보 발표 시각
  sigungu        text[] not null default '{}',                   -- 포함한 시·군·구
  excluded_ids   text[] not null default '{}',                   -- 개별로 뺀 수신처
  channels       text[] not null,                                -- fax · sms · talk · mail
  target_count   integer not null,
  optout_count   integer not null default 0,                     -- 수신거부로 빠진 수
  period_text    text,                                           -- 안내문의 강설 기간 (정정 안내에 다시 씀)
  message        jsonb,                                          -- 승인 시점의 안내문 (제목·본문)
  scheduled_at   timestamptz,                                    -- 예약 시각 (null = 즉시)
  status         text not null default 'scheduled'
                 check (status in ('scheduled', 'sent', 'canceled', 'failed')),
  send_mode      text not null default 'approval' check (send_mode in ('approval')), -- 승인한 건만 보낸다(AGENTS.md)
  approved_by    text not null,
  approved_at    timestamptz not null default now(),
  alert_id       bigint references public.weather_alerts (id),
  retry_of       bigint references public.weather_send_jobs (id),
  is_sample      boolean not null default false,
  edited_at      timestamptz,
  canceled_by    text,
  canceled_at    timestamptz,
  created_at     timestamptz not null default now()
);
-- 중복 승인 방지: 같은 유형 + 시·도 + 단계 + 발표 시각은 한 건만 (취소한 건과 재발송은 빼고)
create unique index if not exists weather_send_jobs_once_idx
  on public.weather_send_jobs (kind, region_key, stage, issued_at, is_sample)
  where status <> 'canceled' and retry_of is null;
create index if not exists weather_send_jobs_due_idx on public.weather_send_jobs (status, scheduled_at);

-- 채널별 발송 결과
create table if not exists public.weather_send_results (
  id          bigint generated always as identity primary key,
  job_id      bigint not null references public.weather_send_jobs (id) on delete cascade,
  channel     text not null,
  ok          integer not null default 0,
  fail        integer not null default 0,
  simulated   boolean not null default true,                     -- 모의 발송
  sent_at     timestamptz not null default now()
);
create index if not exists weather_send_results_job_idx on public.weather_send_results (job_id);

-- 묶음별 대상 조정. 발표 시각이 바뀌면 새 예보 기준으로 다시 시작한다
create table if not exists public.weather_target_filters (
  region_key   text not null,
  kind         text not null check (kind in ('apt', 'gov')),
  issued_at    text not null,
  sigungu_on   text[] not null default '{}',                     -- 직원이 켠 시·군·구
  sigungu_off  text[] not null default '{}',                     -- 직원이 끈 시·군·구
  unit_off     text[] not null default '{}',                     -- 직원이 뺀 수신처
  updated_by   text,
  updated_at   timestamptz not null default now(),
  primary key (region_key, kind, issued_at)
);

-- 설정 (한 줄)
create table if not exists public.weather_settings (
  id          smallint primary key default 1 check (id = 1),
  data        jsonb not null,
  updated_by  text,
  updated_at  timestamptz not null default now()
);

-- 감사 기록
create table if not exists public.weather_audit_log (
  id       bigint generated always as identity primary key,
  action   text not null,                                        -- approve · cancel · edit · resend · ack · settings · optout · filter
  actor    text not null,
  detail   jsonb,
  at       timestamptz not null default now()
);

comment on table public.weather_recipients is '기상 알림 수신처. 샘플은 가명·가짜 번호.';
comment on table public.weather_forecast_runs is '기상청 API 호출 기록. 서비스+발표 시각당 한 줄.';
comment on table public.weather_warnings is '대설 특보(특보구역 단위).';
comment on table public.weather_alerts is '내부 알림과 공동 확인. first_seen_at → 측정용.';
comment on table public.weather_send_jobs is '발송 건(유형×시·도). approved_at → 측정용.';
comment on table public.weather_send_results is '채널별 발송 결과(모의 발송 포함).';
comment on table public.weather_target_filters is '묶음별 시·군·구·수신처 제외 설정.';
comment on table public.weather_settings is '기상 알림 판단 기준·안내 문구.';
comment on table public.weather_audit_log is '기상 알림 승인·설정 변경 등 기록.';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.weather_recipients      enable row level security;
alter table public.weather_forecast_runs   enable row level security;
alter table public.weather_warnings        enable row level security;
alter table public.weather_alerts          enable row level security;
alter table public.weather_send_jobs       enable row level security;
alter table public.weather_send_results    enable row level security;
alter table public.weather_target_filters  enable row level security;
alter table public.weather_settings        enable row level security;
alter table public.weather_audit_log       enable row level security;

revoke all on table public.weather_recipients, public.weather_forecast_runs, public.weather_warnings,
  public.weather_alerts, public.weather_send_jobs, public.weather_send_results, public.weather_target_filters,
  public.weather_settings, public.weather_audit_log
  from anon, authenticated;

grant select, insert, update, delete on table public.weather_recipients, public.weather_forecast_runs,
  public.weather_warnings, public.weather_alerts, public.weather_send_jobs, public.weather_send_results,
  public.weather_target_filters, public.weather_settings, public.weather_audit_log
  to service_role;

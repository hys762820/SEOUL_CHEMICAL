-- 배차(quote/delivery) 기사 카톡 링크 · 배송 알림.
-- 기사가 링크에서 누른 버튼 시각만 기록한다. 기사 위치(위도·경도)는 어디에도 받지 않고 칸도 만들지 않는다.
--   quote_delivery_driver_links   : 노선 하나 = 링크 하나 (추측할 수 없는 32자 토큰, 배송일 밤 만료)
--                                   route 칸에 기사 화면에 필요한 노선 내용(아파트·주소·품목·하차 방식·약속 시간·구간 시간)을 넣는다.
--                                   고객 자료라 배송일이 2일 지난 링크는 새 링크를 만들 때 지운다 (아래 표들도 함께 지워짐).
--   quote_delivery_stop_status    : 배송지별 진행 (도착·완료·못 내림 시각, 구간 운전 시간, 보낸 문자)
--   quote_delivery_stop_events    : 버튼 기록 (누가·어느 배송지·무엇·몇 시)
--   quote_delivery_unload_samples : 아파트·하차 방식별 실제 하차 시간 (최근 10건 평균에 씀). 아파트 이름 대신 해시 값으로 저장
--   quote_delivery_alerts         : 사무실 알림 한 줄
--   quote_delivery_messages       : 기사 링크·아파트 안내 문자 기록 (모의 발송 포함)
-- 앱은 서버에서 secret 키로만 이 표들을 읽고 쓴다. 카카오 주소 검색 좌표는 저장하지 않는다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select token, delivery_date, trip_id, driver_name, departed_at from public.quote_delivery_driver_links order by created_at desc limit 20;

create table if not exists public.quote_delivery_driver_links (
  token         text        primary key check (token ~ '^[0-9a-f]{32}$'),
  delivery_date date        not null,
  trip_id       text        not null,             -- 배차 결과의 노선 id
  truck_id      text,                             -- 기사 id (quote_delivery_drivers.id)
  driver_name   text        not null,
  capacity_kg   integer     not null check (capacity_kg > 0),
  planned_start timestamptz not null,             -- 출발 예정
  route         jsonb       not null,             -- 기사 화면용 노선 내용 (짧게만 보관)
  expires_at    timestamptz not null,             -- 배송일 23:59:59 (서울)
  departed_at   timestamptz,
  version       integer     not null default 0,   -- 동시에 고칠 때 덮어쓰지 않게
  created_at    timestamptz not null default now(),
  created_by    text,
  unique (delivery_date, trip_id)
);
comment on table public.quote_delivery_driver_links is '배차: 기사 카톡 링크 (노선 하나에 하나). 배송일 2일 뒤 지운다.';
create index if not exists quote_delivery_driver_links_date_idx on public.quote_delivery_driver_links (delivery_date);

create table if not exists public.quote_delivery_stop_status (
  token           text        not null references public.quote_delivery_driver_links (token) on delete cascade,
  seq             integer     not null check (seq > 0),  -- 방문 순서
  quote_no        text,                                  -- 대표 견적번호
  arrived_at      timestamptz,
  done_at         timestamptz,
  done_auto       boolean     not null default false,    -- 다음 곳으로 넘어가 자동 완료
  failed_at       timestamptz,
  fail_reason     text,
  drive_min       integer     not null check (drive_min >= 0), -- 앞 지점(첫 곳은 창고)부터 운전 시간
  drive_km        numeric,
  drive_src       text,
  leg_live_at     timestamptz,                           -- [TMAP 안내] 때 구간 다시 받은 시각 (하루 1번)
  last_eta        timestamptz,                           -- 도착 예정 변경 알림용
  late_alerted    boolean     not null default false,
  unload_expected integer,                               -- 하차 완료 때 쓰던 예상 하차 시간
  sent            jsonb       not null default '{}'::jsonb, -- 보낸 문자: {"dayBefore": ms, "depart": ms, "soon": ms, "done": ms}
  primary key (token, seq)
);
comment on table public.quote_delivery_stop_status is '배차: 기사 링크 배송지별 진행.';

create table if not exists public.quote_delivery_stop_events (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  token    text        not null references public.quote_delivery_driver_links (token) on delete cascade,
  seq      integer,                                      -- 출발은 비어 있음
  quote_no text,
  type     text        not null check (type in ('depart', 'nav', 'arrive', 'done', 'fail')),
  actor    text        not null check (actor in ('driver', 'office', 'auto'))
);
comment on table public.quote_delivery_stop_events is '배차: 기사 링크 버튼 기록. 위치 칸 없음.';
create index if not exists quote_delivery_stop_events_token_idx on public.quote_delivery_stop_events (token);

create table if not exists public.quote_delivery_unload_samples (
  id      bigint generated always as identity primary key,
  apt_key text        not null,                          -- 아파트 이름 해시
  place   text        not null check (place in ('지상', '지하')),
  minutes integer     not null check (minutes between 1 and 180),
  at      timestamptz not null default now()
);
comment on table public.quote_delivery_unload_samples is '배차: 아파트·하차 방식별 실제 하차 시간 (최근 10건만 남김).';
create index if not exists quote_delivery_unload_samples_key_idx on public.quote_delivery_unload_samples (apt_key, place, at desc);

create table if not exists public.quote_delivery_alerts (
  id    bigint generated always as identity primary key,
  at    timestamptz not null default now(),
  token text        not null references public.quote_delivery_driver_links (token) on delete cascade,
  text  text        not null,
  level text        not null check (level in ('info', 'warn'))
);
comment on table public.quote_delivery_alerts is '배차: 사무실 알림 (기사 · 아파트 · 무엇 한 줄).';
create index if not exists quote_delivery_alerts_token_idx on public.quote_delivery_alerts (token, id desc);

create table if not exists public.quote_delivery_messages (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  token    text        not null references public.quote_delivery_driver_links (token) on delete cascade,
  seq      integer,                                      -- 아파트 안내면 배송지 순서, 기사 링크면 비어 있음
  kind     text        not null check (kind in ('link', 'dayBefore', 'depart', 'soon', 'done')),
  to_label text        not null,                         -- 받는 곳 (번호는 가려서)
  text     text        not null,
  channel  text        not null check (channel in ('mock', 'sms', 'talk')),
  ok       boolean     not null,
  result   text                                          -- 발송 업체 응답 또는 실패 사유
);
comment on table public.quote_delivery_messages is '배차: 기사 링크·아파트 안내 문자 기록. channel=mock 은 모의 발송.';
create index if not exists quote_delivery_messages_token_idx on public.quote_delivery_messages (token, id desc);

alter table public.quote_delivery_driver_links   enable row level security;
alter table public.quote_delivery_stop_status    enable row level security;
alter table public.quote_delivery_stop_events    enable row level security;
alter table public.quote_delivery_unload_samples enable row level security;
alter table public.quote_delivery_alerts         enable row level security;
alter table public.quote_delivery_messages       enable row level security;

revoke all on table public.quote_delivery_driver_links   from anon, authenticated;
revoke all on table public.quote_delivery_stop_status    from anon, authenticated;
revoke all on table public.quote_delivery_stop_events    from anon, authenticated;
revoke all on table public.quote_delivery_unload_samples from anon, authenticated;
revoke all on table public.quote_delivery_alerts         from anon, authenticated;
revoke all on table public.quote_delivery_messages       from anon, authenticated;

grant select, insert, update, delete on table public.quote_delivery_driver_links   to service_role;
grant select, insert, update, delete on table public.quote_delivery_stop_status    to service_role;
grant select, insert, update, delete on table public.quote_delivery_stop_events    to service_role;
grant select, insert, update, delete on table public.quote_delivery_unload_samples to service_role;
grant select, insert, update, delete on table public.quote_delivery_alerts         to service_role;
grant select, insert, update, delete on table public.quote_delivery_messages       to service_role;

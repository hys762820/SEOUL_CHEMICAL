-- 배차(quote/delivery) 저장 표.
-- 담당자가 정한 것만 견적번호로 저장한다. 엑셀 내용(아파트명·주소·수량·단가·메모)과 경로(TMAP 결과)는 저장하지 않는다.
--   quote_delivery_dates   : 견적번호 → 배송일 (전화로 맞춘 날짜)
--   quote_delivery_windows : 견적번호 → 약속 시간대 (담당자가 직접 정한 것)
--   quote_delivery_locks   : 배송일·기사·노선 → 확정한 노선의 방문 순서(견적번호)
--   quote_delivery_drivers : 기사 목록 (이름·톤수·주 방면·오늘 나옴)
-- 앱은 서버에서 secret 키로만 이 표들을 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select * from public.quote_delivery_dates order by delivery_date desc limit 20;

create table if not exists public.quote_delivery_dates (
  quote_no      text        primary key,          -- 견적번호
  delivery_date date        not null,             -- 배송일
  updated_at    timestamptz not null default now(),
  updated_by    text                              -- 바꾼 담당자 이메일
);
comment on table public.quote_delivery_dates is '배차: 견적번호별 확정 배송일.';
create index if not exists quote_delivery_dates_date_idx on public.quote_delivery_dates (delivery_date);

create table if not exists public.quote_delivery_windows (
  quote_no   text        primary key,             -- 견적번호
  from_min   integer     check (from_min is null or from_min between 0 and 1440), -- 이 시각부터 (분, 08:00 = 480)
  to_min     integer     check (to_min is null or to_min between 0 and 1440),     -- 이 시각까지
  updated_at timestamptz not null default now(),
  updated_by text
);
comment on table public.quote_delivery_windows is '배차: 견적번호별 약속 시간대 (담당자가 직접 정한 것).';

create table if not exists public.quote_delivery_locks (
  delivery_date date        not null,
  truck_id      text        not null,             -- 기사 id (quote_delivery_drivers.id 또는 추가 기사)
  trip_no       integer     not null check (trip_no > 0),
  driver_name   text        not null,
  capacity_kg   integer     not null check (capacity_kg > 0),
  region_id     text        not null,
  stops         jsonb       not null,             -- 방문 순서: [{"keys": ["견적번호", ...], "pieceKg": 1000}, ...]
  updated_at    timestamptz not null default now(),
  updated_by    text,
  primary key (delivery_date, truck_id, trip_no)
);
comment on table public.quote_delivery_locks is '배차: 전화로 확인해 확정한 노선. 다시 배차해도 그대로 둔다.';

create table if not exists public.quote_delivery_drivers (
  id          text        primary key,
  name        text        not null,
  capacity_kg integer     not null check (capacity_kg > 0),
  regions     text[]      not null default '{}',  -- 주 방면 (권역 id)
  active      boolean     not null default true,  -- 오늘 배차에 나오는지
  sort        integer     not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  text
);
comment on table public.quote_delivery_drivers is '배차: 기사 목록. 실제 이름·연락처는 회사가 쓸 때 넣는다.';

alter table public.quote_delivery_dates   enable row level security;
alter table public.quote_delivery_windows enable row level security;
alter table public.quote_delivery_locks   enable row level security;
alter table public.quote_delivery_drivers enable row level security;

revoke all on table public.quote_delivery_dates   from anon, authenticated;
revoke all on table public.quote_delivery_windows from anon, authenticated;
revoke all on table public.quote_delivery_locks   from anon, authenticated;
revoke all on table public.quote_delivery_drivers from anon, authenticated;

grant select, insert, update, delete on table public.quote_delivery_dates   to service_role;
grant select, insert, update, delete on table public.quote_delivery_windows to service_role;
grant select, insert, update, delete on table public.quote_delivery_locks   to service_role;
grant select, insert, update, delete on table public.quote_delivery_drivers to service_role;

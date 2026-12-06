-- 배차(quote/delivery): 배송 완료 기록과 배차 설정.
-- 기사 링크는 배송일 2일 뒤 지우지만, 다 끝난 노선은 여기에 따로 남겨 관리자 모드 [배송 완료] 탭에서 날짜별로 본다.
-- 주소·전화번호는 넣지 않는다 (아파트 이름·시각·결과만). 보관 기한(기본 12개월)이 지나면 관리자 모드를 열 때 지운다.
-- 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select delivery_date, driver_name, trip_id, finished_at, jsonb_array_length(stops) from public.quote_delivery_history order by delivery_date desc limit 20;
--   select * from public.quote_delivery_settings;

create table if not exists public.quote_delivery_history (
  token         text        primary key check (token ~ '^[0-9a-f]{32}$'),  -- 끝난 기사 링크 (링크는 지워져도 기록은 남음)
  delivery_date date        not null,
  trip_id       text        not null,
  truck_id      text,
  driver_name   text        not null,
  planned_start timestamptz,
  departed_at   timestamptz,
  finished_at   timestamptz not null,                                   -- 마지막 곳이 끝난 시각
  stops         jsonb       not null default '[]'::jsonb,               -- [{seq, apt, quoteNo, promise, arrivedAt, doneAt, failedAt, result, note}]
  saved_at      timestamptz not null default now()
);
comment on table public.quote_delivery_history is '배차: 다 끝난 노선 기록 (관리자 모드 [배송 완료]). 주소·전화 없음. 보관 기한이 지나면 지운다.';
create index if not exists quote_delivery_history_date_idx on public.quote_delivery_history (delivery_date);

create table if not exists public.quote_delivery_settings (
  key        text        primary key,   -- 예: history_keep_months
  value      text        not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
comment on table public.quote_delivery_settings is '배차 설정 (예: 배송 완료 기록 보관 개월 수).';

alter table public.quote_delivery_history enable row level security;
alter table public.quote_delivery_settings enable row level security;
revoke all on table public.quote_delivery_history from anon, authenticated;
revoke all on table public.quote_delivery_settings from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_history to service_role;
grant select, insert, update, delete on table public.quote_delivery_settings to service_role;

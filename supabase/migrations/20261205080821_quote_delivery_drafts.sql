-- 배차(quote/delivery): 날짜마다 '하던 작업'(확정 전 배차 결과·계획 설정·보던 탭)을 자동 저장한다.
-- 다른 날짜로 갔다 와도, 새로고침하거나 다른 컴퓨터에서 열어도 하던 곳부터 이어서 한다. 확정 노선은 quote_delivery_locks 에 따로 있다.
-- 배송일이 7일 지난 작업은 배차 화면을 열 때 지운다. 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select delivery_date, tab, updated_by, updated_at, result is not null as has_result from public.quote_delivery_drafts order by delivery_date;

create table if not exists public.quote_delivery_drafts (
  delivery_date date        primary key,
  tab           text        not null default 'list',
  settings      jsonb       not null default '{}'::jsonb,   -- 출발 시각 · 노선당 곳 수 · 근교 거리 · 기사당 노선 · 상차 · 복귀 마감
  result        jsonb,                                     -- 확정 전 배차 결과 (노선 · 순서 · 경로). 없으면 null
  updated_at    timestamptz not null default now(),
  updated_by    text
);
comment on table public.quote_delivery_drafts is '배차: 날짜별 하던 작업 (확정 전 결과·설정·탭). 배송일 7일 지나면 지운다.';

alter table public.quote_delivery_drafts enable row level security;
revoke all on table public.quote_delivery_drafts from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_drafts to service_role;

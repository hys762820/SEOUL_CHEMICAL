-- 외부 서비스를 부른 횟수. 하루 한도를 넘지 않게 세는 데 쓴다.
-- g2b: 조달청 API 호출 수(모든 기능 합산). claude: 참가자격 요약 횟수.
create table if not exists public.bid_api_usage (
  id bigint generated always as identity primary key,
  service text not null check (service in ('g2b', 'claude')),
  purpose text not null,
  calls integer not null check (calls >= 0),
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists bid_api_usage_day_idx on public.bid_api_usage (service, created_at);

alter table public.bid_api_usage enable row level security;

revoke all on public.bid_api_usage from anon, authenticated;
grant select, insert, update, delete on public.bid_api_usage to service_role;

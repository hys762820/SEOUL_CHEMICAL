-- 입찰 2차: 과거 자료 수집, 계약(실제 공급 업체), 참가자격 요약, 새 공고 알림, 품목 변경 기록

-- 품목을 누가 언제 바꿨는지
alter table public.bid_items add column if not exists updated_by text;
alter table public.bid_items add column if not exists updated_at timestamptz;

-- 공고의 구매 품목 전체([{ "no": "...", "name": "..." }]). 품목 등록 화면의 후보로 쓴다.
alter table public.bid_notices add column if not exists items jsonb not null default '[]'::jsonb;

-- 전체 순위를 받은 시각. 과거 자료 수집으로 들어온 개찰 결과는 순위 없이 낙찰자만 있다.
alter table public.bid_results add column if not exists ranks_collected_at timestamptz;
update public.bid_results set ranks_collected_at = collected_at where ranks_collected_at is null;

-- 계약. 변경 계약마다 한 줄이고, 같은 계약은 unty_contract_no 가 같다.
create table if not exists public.bid_contracts (
  id bigint generated always as identity primary key,
  source text not null check (source in ('g2b', 'sample')),
  contract_no text not null,
  unty_contract_no text,
  notice_no text,
  contract_name text not null,
  contract_date date,
  amount numeric,
  contract_method text,
  inst_name text,
  suppliers jsonb not null default '[]'::jsonb,
  detail_url text,
  matched_item_id bigint references public.bid_items (id),
  collected_at timestamptz not null default now(),
  unique (source, contract_no)
);
create index if not exists bid_contracts_notice_no_idx on public.bid_contracts (source, notice_no);

-- 과거 자료 수집 진행 기록. 한 줄이 (종류, 품목, 주) 하나이고, 있으면 그 주는 받은 것이다.
create table if not exists public.bid_backfill_weeks (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('notice', 'award', 'contract')),
  item_id bigint not null references public.bid_items (id),
  week_start date not null,
  calls integer not null default 1,
  row_count integer not null default 0,
  done_at timestamptz not null default now(),
  unique (kind, item_id, week_start)
);
create index if not exists bid_backfill_weeks_done_at_idx on public.bid_backfill_weeks (done_at);

-- 참가자격 요약. 공고 하나에 하나.
create table if not exists public.bid_notice_summaries (
  id bigint generated always as identity primary key,
  notice_id bigint not null unique references public.bid_notices (id) on delete cascade,
  model text not null,
  source_file text,
  input_kind text not null check (input_kind in ('text', 'pdf', 'sample')),
  conditions jsonb not null default '[]'::jsonb,
  tons numeric,
  tons_quote text,
  tons_confirmed_at timestamptz,
  tons_confirmed_by text,
  input_tokens integer,
  output_tokens integer,
  created_by text,
  created_at timestamptz not null default now()
);

-- 새 공고 알림. 지금은 모의 발송만 한다.
create table if not exists public.bid_alerts (
  id bigint generated always as identity primary key,
  notice_id bigint not null references public.bid_notices (id) on delete cascade,
  kind text not null check (kind in ('new', 'changed', 'cancelled')),
  is_mock boolean not null default true,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (notice_id, kind)
);
create index if not exists bid_alerts_unread_idx on public.bid_alerts (created_at) where read_at is null;

alter table public.bid_contracts enable row level security;
alter table public.bid_backfill_weeks enable row level security;
alter table public.bid_notice_summaries enable row level security;
alter table public.bid_alerts enable row level security;

revoke all on public.bid_contracts, public.bid_backfill_weeks, public.bid_notice_summaries, public.bid_alerts from anon, authenticated;
grant select, insert, update, delete on public.bid_contracts, public.bid_backfill_weeks, public.bid_notice_summaries, public.bid_alerts to service_role;

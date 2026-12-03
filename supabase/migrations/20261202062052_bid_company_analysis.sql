-- 업체 분석. 개찰 순위표(100만 줄 이상)를 화면에서 바로 세지 않도록 미리 모아 둔다.
-- 두 표 모두 bid_refresh_analysis() 가 통째로 다시 만든다.

-- 업체별 투찰·낙찰 횟수. 업체는 사업자등록번호로 묶는다.
create table if not exists public.bid_company_stats (
  source       text        not null check (source in ('g2b', 'sample')),
  biz_no       text        not null,             -- 사업자등록번호
  item_id      bigint      not null default 0,   -- bid_items.id. 0 은 품목을 가리지 않은 전체
  name         text,                             -- 업체명
  bid_count    integer     not null default 0,   -- 투찰 횟수(무효 포함)
  valid_count  integer     not null default 0,   -- 순위에 든 투찰(낙찰하한선 미달 등 제외)
  win_count    integer     not null default 0,   -- 최종 낙찰 횟수
  first_bid_at timestamptz,
  last_bid_at  timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (source, biz_no, item_id)
);

comment on table public.bid_company_stats is '업체별·품목별 투찰과 낙찰 횟수. 개찰 순위표에서 모은 값.';

create index if not exists bid_company_stats_rank_idx
  on public.bid_company_stats (source, item_id, win_count desc, valid_count desc);

-- 개찰 1건의 1순위와 최종 낙찰자.
create table if not exists public.bid_result_gaps (
  result_id         bigint      primary key references public.bid_results (id) on delete cascade,
  ranked_count      integer     not null default 0, -- 순위에 든 업체 수
  first_count       integer     not null default 0, -- 1순위 업체 수(같은 금액이면 여럿)
  first_biz_no      text,
  first_name        text,
  first_amount      numeric,                        -- 1순위 투찰금액
  first_rate        numeric,                        -- 1순위 투찰률(%)
  winner_rank       integer,                        -- 최종 낙찰자의 개찰 순위. 순위표에서 못 찾으면 null
  winner_bid_amount numeric,
  winner_bid_rate   numeric,
  updated_at        timestamptz not null default now()
);

comment on table public.bid_result_gaps is '개찰별 1순위와 최종 낙찰자의 순위·투찰금액. 개찰 순위표에서 모은 값.';

alter table public.bid_company_stats enable row level security;
alter table public.bid_result_gaps enable row level security;
revoke all on table public.bid_company_stats from anon, authenticated;
revoke all on table public.bid_result_gaps from anon, authenticated;
grant select, insert, update, delete on table public.bid_company_stats to service_role;
grant select, insert, update, delete on table public.bid_result_gaps to service_role;

create or replace function public.bid_refresh_analysis(p_source text)
returns void
language plpgsql
set search_path = public
set statement_timeout = '180s'
as $$
begin
  delete from public.bid_company_stats where source = p_source;

  with result_item as (
    select
      r.id,
      r.opened_at,
      r.winner_biz_no,
      -- 품목을 나눠 입찰한 공고는 그 입찰 분류의 품목, 아니면 공고의 품목
      case when lot.n is not null then lot.item_id else n.matched_item_id end as item_id
    from public.bid_results r
    left join lateral (
      select bn.matched_item_id
      from public.bid_notices bn
      where bn.source = r.source and bn.notice_no = r.notice_no
      order by (bn.notice_ord = r.notice_ord) desc, bn.is_latest desc
      limit 1
    ) n on true
    left join lateral (
      select count(*) as n, min(ni.matched_item_id) as item_id
      from public.bid_notice_items ni
      where ni.source = r.source and ni.notice_no = r.notice_no and ni.notice_ord = r.notice_ord and ni.bid_class_no = r.bid_class_no
      having count(*) = 1
        and (select count(distinct x.bid_class_no) from public.bid_notice_items x
             where x.source = r.source and x.notice_no = r.notice_no and x.notice_ord = r.notice_ord) > 1
    ) lot on true
    where r.source = p_source
  )
  insert into public.bid_company_stats (source, biz_no, item_id, name, bid_count, valid_count, win_count, first_bid_at, last_bid_at)
  select
    p_source,
    k.bidder_biz_no,
    case when grouping(ri.item_id) = 1 then 0 else ri.item_id end,
    max(k.bidder_name),
    count(*),
    count(*) filter (where k.rank is not null),
    count(*) filter (where k.bidder_biz_no = ri.winner_biz_no),
    min(ri.opened_at),
    max(ri.opened_at)
  from public.bid_result_ranks k
  join result_item ri on ri.id = k.result_id
  where k.bidder_biz_no is not null
  group by grouping sets ((k.bidder_biz_no), (k.bidder_biz_no, ri.item_id))
  having grouping(ri.item_id) = 1 or ri.item_id is not null;

  delete from public.bid_result_gaps where result_id in (select id from public.bid_results where source = p_source);

  insert into public.bid_result_gaps (result_id, ranked_count, first_count, first_biz_no, first_name, first_amount, first_rate, winner_rank, winner_bid_amount, winner_bid_rate)
  select
    r.id,
    count(*) filter (where k.rank is not null),
    count(*) filter (where k.rank = 1),
    (array_agg(k.bidder_biz_no order by k.seq) filter (where k.rank = 1))[1],
    (array_agg(k.bidder_name order by k.seq) filter (where k.rank = 1))[1],
    min(k.bid_amount) filter (where k.rank = 1),
    min(k.bid_rate) filter (where k.rank = 1),
    min(k.rank) filter (where k.bidder_biz_no = r.winner_biz_no),
    min(k.bid_amount) filter (where k.bidder_biz_no = r.winner_biz_no),
    min(k.bid_rate) filter (where k.bidder_biz_no = r.winner_biz_no)
  from public.bid_results r
  join public.bid_result_ranks k on k.result_id = r.id
  where r.source = p_source
  group by r.id;
end;
$$;

comment on function public.bid_refresh_analysis(text) is '업체 분석 표 두 개를 개찰 순위표에서 다시 만든다.';

revoke all on function public.bid_refresh_analysis(text) from public, anon, authenticated;
grant execute on function public.bid_refresh_analysis(text) to service_role;

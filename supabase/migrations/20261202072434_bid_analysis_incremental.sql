-- 업체 분석을 바뀐 개찰만 다시 세게 바꾼다.
-- 통째로 다시 만드는 함수는 1~2분이 걸려 API 응답 제한 시간을 넘겼다.

-- 개찰별 줄에 품목과, 집계할 때 본 값(순위를 받은 시각, 낙찰자)을 적어 둔다.
-- 지금 값과 다르면 다시 집계할 개찰이다.
alter table public.bid_result_gaps add column if not exists item_id bigint;
alter table public.bid_result_gaps add column if not exists src_ranks_at timestamptz;
alter table public.bid_result_gaps add column if not exists src_winner_biz_no text;

comment on column public.bid_result_gaps.item_id is '이 개찰의 품목(bid_items.id). 나눠 입찰한 공고는 그 입찰 분류의 품목';
comment on column public.bid_result_gaps.src_ranks_at is '집계할 때의 bid_results.ranks_collected_at';
comment on column public.bid_result_gaps.src_winner_biz_no is '집계할 때의 bid_results.winner_biz_no';

drop function if exists public.bid_refresh_analysis(text);

-- 개찰 1건의 품목. 품목을 나눠 입찰한 공고는 그 입찰 분류의 품목, 아니면 공고의 품목.
create or replace function public.bid_result_item_id(p_result_id bigint)
returns bigint
language sql
stable
set search_path = public
as $$
  select case when lot.n is not null then lot.item_id else n.matched_item_id end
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
  where r.id = p_result_id
$$;

-- 아직 집계하지 않았거나 집계한 뒤에 바뀐 개찰 수.
create or replace function public.bid_analysis_pending(p_source text)
returns integer
language sql
stable
set search_path = public
as $$
  select count(*)::integer
  from public.bid_results r
  left join public.bid_result_gaps g on g.result_id = r.id
  where r.source = p_source
    and (g.result_id is null
      or g.src_ranks_at is distinct from r.ranks_collected_at
      or g.src_winner_biz_no is distinct from r.winner_biz_no)
$$;

-- 주어진 업체들의 횟수를 순위표에서 다시 센다.
create or replace function public.bid_analysis_count_companies(p_source text, p_biz text[])
returns void
language sql
set search_path = public
as $$
  delete from public.bid_company_stats where source = p_source and biz_no = any(p_biz);

  insert into public.bid_company_stats (source, biz_no, item_id, name, bid_count, valid_count, win_count, first_bid_at, last_bid_at)
  select
    p_source,
    k.bidder_biz_no,
    case when grouping(g.item_id) = 1 then 0 else g.item_id end,
    max(k.bidder_name),
    count(*),
    count(*) filter (where k.rank is not null),
    count(*) filter (where k.bidder_biz_no = r.winner_biz_no),
    min(r.opened_at),
    max(r.opened_at)
  from public.bid_result_ranks k
  join public.bid_results r on r.id = k.result_id and r.source = p_source
  left join public.bid_result_gaps g on g.result_id = r.id
  where k.bidder_biz_no = any(p_biz)
  group by grouping sets ((k.bidder_biz_no), (k.bidder_biz_no, g.item_id))
  having grouping(g.item_id) = 1 or g.item_id is not null;
$$;

-- 바뀐 개찰을 참여 업체 수 합계가 p_rows 를 넘지 않는 만큼 집계하고, 남은 개찰 수를 돌려준다.
-- 0 이 나올 때까지 되풀이해 부른다. p_with_stats 가 false 면 개찰별 줄만 만들고 업체 횟수는 세지 않는다.
create or replace function public.bid_analysis_refresh(p_source text, p_rows integer default 3000, p_with_stats boolean default true)
returns integer
language plpgsql
set search_path = public
set statement_timeout = '120s'
as $$
declare
  v_ids bigint[];
  v_biz text[];
begin
  select array_agg(x.id) into v_ids
  from (
    select s.id, sum(coalesce(s.bidder_count, 0)) over (order by s.id) - coalesce(s.bidder_count, 0) as rows_before
    from (
      select r.id, r.bidder_count
      from public.bid_results r
      left join public.bid_result_gaps g on g.result_id = r.id
      where r.source = p_source
        and (g.result_id is null
          or g.src_ranks_at is distinct from r.ranks_collected_at
          or g.src_winner_biz_no is distinct from r.winner_biz_no)
    ) s
  ) x
  where x.rows_before < p_rows;

  if v_ids is null then
    return 0;
  end if;

  insert into public.bid_result_gaps (
    result_id, ranked_count, first_count, first_biz_no, first_name, first_amount, first_rate,
    winner_rank, winner_bid_amount, winner_bid_rate, item_id, src_ranks_at, src_winner_biz_no, updated_at
  )
  select
    r.id,
    count(k.id) filter (where k.rank is not null),
    count(k.id) filter (where k.rank = 1),
    (array_agg(k.bidder_biz_no order by k.seq) filter (where k.rank = 1))[1],
    (array_agg(k.bidder_name order by k.seq) filter (where k.rank = 1))[1],
    min(k.bid_amount) filter (where k.rank = 1),
    min(k.bid_rate) filter (where k.rank = 1),
    min(k.rank) filter (where k.bidder_biz_no = r.winner_biz_no),
    min(k.bid_amount) filter (where k.bidder_biz_no = r.winner_biz_no),
    min(k.bid_rate) filter (where k.bidder_biz_no = r.winner_biz_no),
    public.bid_result_item_id(r.id),
    r.ranks_collected_at,
    r.winner_biz_no,
    now()
  from public.bid_results r
  left join public.bid_result_ranks k on k.result_id = r.id
  where r.id = any(v_ids)
  group by r.id
  on conflict (result_id) do update set
    ranked_count = excluded.ranked_count,
    first_count = excluded.first_count,
    first_biz_no = excluded.first_biz_no,
    first_name = excluded.first_name,
    first_amount = excluded.first_amount,
    first_rate = excluded.first_rate,
    winner_rank = excluded.winner_rank,
    winner_bid_amount = excluded.winner_bid_amount,
    winner_bid_rate = excluded.winner_bid_rate,
    item_id = excluded.item_id,
    src_ranks_at = excluded.src_ranks_at,
    src_winner_biz_no = excluded.src_winner_biz_no,
    updated_at = excluded.updated_at;

  if p_with_stats then
    select array_agg(distinct k.bidder_biz_no) into v_biz
    from public.bid_result_ranks k
    where k.result_id = any(v_ids) and k.bidder_biz_no is not null;
    if v_biz is not null then
      perform public.bid_analysis_count_companies(p_source, v_biz);
    end if;
  end if;

  return public.bid_analysis_pending(p_source);
end;
$$;

-- 전체를 다시 만들 때 쓴다. 개찰별 줄을 모두 지워 다시 집계할 대상으로 만든다.
create or replace function public.bid_analysis_reset(p_source text)
returns void
language sql
set search_path = public
as $$
  delete from public.bid_result_gaps where result_id in (select id from public.bid_results where source = p_source);
$$;

-- 전체를 다시 만들 때 쓴다. 사업자번호가 p_prefix 로 시작하는 업체의 횟수를 다시 센다.
create or replace function public.bid_analysis_rebuild_companies(p_source text, p_prefix text)
returns void
language plpgsql
set search_path = public
set statement_timeout = '120s'
as $$
declare
  v_biz text[];
begin
  delete from public.bid_company_stats where source = p_source and left(biz_no, length(p_prefix)) = p_prefix;

  select array_agg(distinct k.bidder_biz_no) into v_biz
  from public.bid_result_ranks k
  join public.bid_results r on r.id = k.result_id and r.source = p_source
  where left(k.bidder_biz_no, length(p_prefix)) = p_prefix;

  if v_biz is not null then
    perform public.bid_analysis_count_companies(p_source, v_biz);
  end if;
end;
$$;

revoke all on function public.bid_result_item_id(bigint) from public, anon, authenticated;
revoke all on function public.bid_analysis_pending(text) from public, anon, authenticated;
revoke all on function public.bid_analysis_count_companies(text, text[]) from public, anon, authenticated;
revoke all on function public.bid_analysis_refresh(text, integer, boolean) from public, anon, authenticated;
revoke all on function public.bid_analysis_reset(text) from public, anon, authenticated;
revoke all on function public.bid_analysis_rebuild_companies(text, text) from public, anon, authenticated;
grant execute on function public.bid_result_item_id(bigint) to service_role;
grant execute on function public.bid_analysis_pending(text) to service_role;
grant execute on function public.bid_analysis_count_companies(text, text[]) to service_role;
grant execute on function public.bid_analysis_refresh(text, integer, boolean) to service_role;
grant execute on function public.bid_analysis_reset(text) to service_role;
grant execute on function public.bid_analysis_rebuild_companies(text, text) to service_role;

-- 이미 있는 개찰별 줄에 새 칸을 채운다. 업체 횟수는 방금 집계한 값이라 그대로 둔다.
do $$
declare
  v_source text;
begin
  foreach v_source in array array['g2b', 'sample'] loop
    while public.bid_analysis_refresh(v_source, 100000000, false) > 0 loop
      null;
    end loop;
  end loop;
end;
$$;

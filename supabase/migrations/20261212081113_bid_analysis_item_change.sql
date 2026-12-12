-- 매시 자동 집계가 개찰의 품목이 바뀐 것도 알아채게 한다(2026-12-12).
-- 지금까지는 새 개찰, 순위표를 다시 받은 개찰, 낙찰자가 바뀐 개찰만 다시 셌다. 그래서 새 품목의 과거 자료를 받다가
-- 품목이 여러 개인 공고의 품목이 바뀌면(이미 다른 품목으로 센 공고) 업체 분석 횟수가 어긋났고, 손으로 '전체 다시 집계'를 눌러야 했다.
-- 이제 "센 품목(bid_result_gaps.item_id)이 지금 공고로 정한 품목(bid_result_item_id)과 다른 개찰"도 다시 셀 대상이다.
-- 남은 수 세기(bid_analysis_pending)와 집계(bid_analysis_refresh)가 같은 조건을 쓴다. 나머지는 20261202072434 와 같다.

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
      or g.src_winner_biz_no is distinct from r.winner_biz_no
      or g.item_id is distinct from public.bid_result_item_id(r.id))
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
          or g.src_winner_biz_no is distinct from r.winner_biz_no
          or g.item_id is distinct from public.bid_result_item_id(r.id))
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

revoke all on function public.bid_analysis_pending(text) from public, anon, authenticated;
revoke all on function public.bid_analysis_refresh(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.bid_analysis_pending(text) to service_role;
grant execute on function public.bid_analysis_refresh(text, integer, boolean) to service_role;

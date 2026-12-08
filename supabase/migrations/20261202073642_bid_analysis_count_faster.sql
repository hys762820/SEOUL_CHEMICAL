-- 업체 횟수 다시 세기를 빠르게 한다.
-- 업체 목록을 배열과 하나씩 견주면 순위표 한 줄마다 배열 전체를 훑어, 업체 수천 곳을 셀 때 1분을 넘겼다.
-- 배열을 표처럼 펼쳐 한 번에 맞춘다. 결과는 같다.
create or replace function public.bid_analysis_count_companies(p_source text, p_biz text[])
returns void
language sql
set search_path = public
as $$
  delete from public.bid_company_stats s
  using (select distinct unnest(p_biz) as biz_no) b
  where s.source = p_source and s.biz_no = b.biz_no;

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
  from (select distinct unnest(p_biz) as biz_no) b
  join public.bid_result_ranks k on k.bidder_biz_no = b.biz_no
  join public.bid_results r on r.id = k.result_id and r.source = p_source
  left join public.bid_result_gaps g on g.result_id = r.id
  group by grouping sets ((k.bidder_biz_no), (k.bidder_biz_no, g.item_id))
  having grouping(g.item_id) = 1 or g.item_id is not null;
$$;

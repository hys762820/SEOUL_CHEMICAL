-- 업체 분석: 품목을 여러 개 골랐을 때 업체별 횟수를 DB에서 더한다.
-- 화면에서 줄을 모두 읽어 더하면 느려서(약 5초), 사업자번호별로 더하고 정렬해 앞의 p_limit 곳만 돌려준다.
-- 표는 바꾸지 않는다. 읽기만 하는 함수다.
--
-- p_items   더할 품목(bid_items.id) 목록
-- p_keyword 업체명에서 찾을 말. 없으면 null
-- p_digits  사업자번호에서 찾을 숫자. 없으면 null (있으면 p_keyword 는 null 로 부른다)
-- p_sort    'valid' 면 유효 투찰 많은 순, 그 밖에는 낙찰 많은 순
-- 이름은 가장 최근에 투찰한 품목의 것을 쓴다. item_id 는 여러 품목을 더한 값이라 0 으로 준다.
create or replace function public.bid_company_stats_sum(p_source text, p_items bigint[], p_keyword text, p_digits text, p_sort text, p_limit integer)
returns table (
  biz_no       text,
  item_id      bigint,
  name         text,
  bid_count    integer,
  valid_count  integer,
  win_count    integer,
  first_bid_at timestamptz,
  last_bid_at  timestamptz,
  updated_at   timestamptz
)
language sql
stable
set search_path = public
as $$
  select
    s.biz_no,
    0::bigint,
    (array_agg(s.name order by s.last_bid_at desc nulls last, s.item_id) filter (where s.name is not null))[1],
    sum(s.bid_count)::integer,
    sum(s.valid_count)::integer,
    sum(s.win_count)::integer,
    min(s.first_bid_at),
    max(s.last_bid_at),
    max(s.updated_at)
  from public.bid_company_stats s
  where s.source = p_source
    and s.item_id = any(p_items)
    and (p_digits is null or s.biz_no like '%' || p_digits || '%')
    and (p_keyword is null or s.name ilike '%' || p_keyword || '%')
  group by s.biz_no
  order by
    case when p_sort = 'valid' then sum(s.valid_count) else sum(s.win_count) end desc,
    case when p_sort = 'valid' then sum(s.win_count) else sum(s.valid_count) end desc,
    s.biz_no
  limit greatest(1, least(coalesce(p_limit, 100), 500))
$$;

revoke all on function public.bid_company_stats_sum(text, bigint[], text, text, text, integer) from public, anon, authenticated;
grant execute on function public.bid_company_stats_sum(text, bigint[], text, text, text, integer) to service_role;

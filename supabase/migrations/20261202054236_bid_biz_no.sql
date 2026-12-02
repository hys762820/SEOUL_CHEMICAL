-- 투찰 업체와 최종 낙찰자의 사업자등록번호(10자리, 조달청 응답 그대로).
-- 같은 업체가 이름을 다르게 적은 경우를 하나로 묶으려고 받는다.
alter table public.bid_result_ranks add column if not exists bidder_biz_no text;
alter table public.bid_results add column if not exists winner_biz_no text;

comment on column public.bid_result_ranks.bidder_biz_no is '투찰 업체 사업자등록번호';
comment on column public.bid_results.winner_biz_no is '최종 낙찰자 사업자등록번호';

create index if not exists bid_result_ranks_bidder_biz_no_idx
  on public.bid_result_ranks (bidder_biz_no);

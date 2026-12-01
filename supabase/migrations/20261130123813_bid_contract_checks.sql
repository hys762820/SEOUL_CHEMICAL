-- 낙찰 공고의 계약을 공고번호로 찾은 시각. 계약이 없던 공고를 되풀이해 조회하지 않으려고 적어 둔다.
alter table public.bid_results add column if not exists contract_checked_at timestamptz;

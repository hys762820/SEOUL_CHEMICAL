-- 공고마다 담당자가 넣는 원가와 검토 단가. 회사 내부 자료라 샘플 파일(seeds)을 두지 않는다.
-- 차수가 아니라 공고 번호로 묶어, 정정 공고가 나와도 값이 이어진다.
create table if not exists public.bid_notice_costs (
  id bigint generated always as identity primary key,
  source text not null,
  notice_no text not null,
  -- 같은 품목의 마지막 원가를 기본값으로 채우는 데 쓴다.
  item_id bigint references public.bid_items (id) on delete set null,
  -- 톤당 원가(부가세 제외)
  cost_per_ton numeric check (cost_per_ton > 0),
  -- 담당자가 넣어 보는 톤당 단가(부가세 제외). 실제 투찰 금액의 기록이 아니다.
  review_price numeric check (review_price > 0),
  memo text,
  updated_by text,
  updated_at timestamptz not null default now(),
  unique (source, notice_no)
);
create index if not exists bid_notice_costs_item_idx on public.bid_notice_costs (item_id, updated_at desc);

alter table public.bid_notice_costs enable row level security;

revoke all on public.bid_notice_costs from anon, authenticated;
grant select, insert, update, delete on public.bid_notice_costs to service_role;

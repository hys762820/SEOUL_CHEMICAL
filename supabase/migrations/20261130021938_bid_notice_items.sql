-- 공고의 구매 대상 품목. 공고 목록은 첫 품목의 수량과 단가만 주므로, 품목이 여러 개인 공고는 여기서 품목별로 읽는다.
create table if not exists public.bid_notice_items (
  id bigint generated always as identity primary key,
  source text not null,
  notice_no text not null,
  notice_ord text not null,
  -- 입찰 분류 번호. 품목을 나눠 따로 입찰하는 공고는 분류마다 낙찰자가 다르다.
  bid_class_no text not null default '1',
  -- 공고 안에서의 품목 순번
  seq integer not null,
  -- 세부품명번호와 이름
  item_no text,
  item_name text,
  spec text,
  quantity numeric,
  unit text,
  -- 추정단가(부가세 포함). 공고에 없으면 비어 있다.
  unit_price numeric,
  delivery_place text,
  -- 등록된 품목과 세부품명번호가 같으면 연결한다.
  matched_item_id bigint references public.bid_items (id) on delete set null,
  collected_at timestamptz not null default now(),
  unique (source, notice_no, notice_ord, seq)
);
create index if not exists bid_notice_items_notice_idx on public.bid_notice_items (source, notice_no);

-- 품목을 받아 봤는지 적어 둔다. 받았는데 품목이 없던 공고를 다시 묻지 않기 위해서다.
alter table public.bid_notices add column if not exists items_collected_at timestamptz;

alter table public.bid_notice_items enable row level security;

revoke all on public.bid_notice_items from anon, authenticated;
grant select, insert, update, delete on public.bid_notice_items to service_role;

-- 배차: 품목(주문 줄)마다 출고 창고. 배차 계획 맨 위 '출고 창고' 표에서 고른다.
-- 운행마다 들를 창고는 그 운행에 든 품목들의 창고로 정해진다 (_lib/depots.ts applyDepots).
-- 배송지 하나에 창고 하나만 고르던 quote_delivery_fixes.depot_id 는 이걸로 바꾼다.

create table if not exists public.quote_delivery_line_depots (
  quote_no text not null check (btrim(quote_no) <> ''),
  -- 품목 · 규격 (주문 줄을 가리는 값, _lib/line-depots.ts lineKey)
  line_key text not null check (btrim(line_key) <> ''),
  depot_id text not null check (btrim(depot_id) <> ''),
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (quote_no, line_key)
);

alter table public.quote_delivery_line_depots enable row level security;
revoke all on public.quote_delivery_line_depots from anon, authenticated;
grant select, insert, update, delete on public.quote_delivery_line_depots to service_role;

alter table public.quote_delivery_fixes drop column if exists depot_id;

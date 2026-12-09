-- 배차(quote/delivery) 다른 창고에서 싣는 곳: 아파트(견적번호)마다 물건을 싣는 창고 (배차 계획 '🏭 다른 창고에서 싣는 곳').
-- 비어 있으면 운행 출발 창고에서 싣는다. 값이 있으면 그 아파트가 든 운행은 출발 창고 → 이 창고 들러 싣기 → 배송.
-- 고친 주소와 같은 표(quote_delivery_fixes)에 칸 하나를 더한다 (견적번호 열쇠 · 저장 방식이 같음).

alter table public.quote_delivery_fixes
  add column if not exists depot_id text check (depot_id is null or btrim(depot_id) <> '');
comment on column public.quote_delivery_fixes.depot_id is '이 아파트 물건을 싣는 창고 (quote_delivery_depots.id). 비면 운행 출발 창고';

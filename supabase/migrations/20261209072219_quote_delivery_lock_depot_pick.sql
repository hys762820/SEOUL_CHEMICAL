-- 배차: 확정 운행에 배차 결과에서 손으로 고른 출발 창고 (없으면 품목 창고로 자동). 새로고침해도 남게.
alter table public.quote_delivery_locks add column if not exists depot_pick text check (depot_pick is null or btrim(depot_pick) <> '');

-- 배차: 배송 희망 시간 "딱 그 시간" 표시.
-- from_min ~ to_min 은 그대로 앞뒤 여유(30분)를 둔 창으로 저장하고, 화면에 "13:00 딱 (±30분)"으로 보일지만 따로 적는다.
-- 확인: select quote_no, from_min, to_min, exact from public.quote_delivery_windows where exact limit 20;
alter table public.quote_delivery_windows add column if not exists exact boolean not null default false;
comment on column public.quote_delivery_windows.exact is '딱 그 시간 (from~to 가운데 시각, 앞뒤 여유 포함). 화면 표시용';

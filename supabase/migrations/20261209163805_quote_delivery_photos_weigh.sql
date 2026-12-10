-- 배차(quote/delivery): 관공서 운행 계근표 사진 (피드백 10번).
-- 관공서(25톤) 운행은 창고에서 싣고 계근표 사진을 올려야 출발(첫 [TMAP으로 안내])이 된다.
-- 사진은 도착 사진과 같은 표 · 보관함에 kind = 'weigh', seq = 0 (배송지가 아니라 운행 하나에 붙음)으로 둔다.

alter table public.quote_delivery_photos drop constraint if exists quote_delivery_photos_kind_check;
alter table public.quote_delivery_photos add constraint quote_delivery_photos_kind_check check (kind in ('arrive', 'extra', 'weigh'));

-- 배차(quote/delivery): 배차 이력에 운행마다 짐을 실은 창고 (출발지 여러 곳, 2번째 운행은 다른 창고일 수 있음).
-- 기사 링크의 출발 창고 이름을 운행이 끝날 때 같이 남긴다. 예전 기록은 비어 있다 (화면에는 '창고').
alter table public.quote_delivery_history add column if not exists depot_name text;

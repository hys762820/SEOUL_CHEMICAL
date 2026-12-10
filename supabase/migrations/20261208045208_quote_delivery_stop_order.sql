-- 배차(quote/delivery): 기사님이 순서를 바꿔 가는 것 (피드백 6-3).
-- 기사 화면에서 접힌 배송지 카드를 누르면 그곳이 '다음 곳'이 된다. 바뀐 순서는 따로 둔다
-- (route 의 원래 순서는 그대로 → 사무실의 '노선 바뀜' 비교가 흔들리지 않게).
--   stop_order     : 지금 가는 순서 (seq 목록). 없으면 route 순서 그대로
--   back_drive_min : 순서가 바뀌어 마지막 곳이 달라졌을 때 창고 복귀 운전 시간(분). 없으면 route 값
-- 버튼 기록에 'pick'(순서 바꿈)을 더한다.

alter table public.quote_delivery_driver_links add column if not exists stop_order integer[];
alter table public.quote_delivery_driver_links add column if not exists back_drive_min integer;

alter table public.quote_delivery_stop_events drop constraint if exists quote_delivery_stop_events_type_check;
alter table public.quote_delivery_stop_events add constraint quote_delivery_stop_events_type_check
  check (type in ('depart', 'nav', 'arrive', 'done', 'fail', 'pick'));

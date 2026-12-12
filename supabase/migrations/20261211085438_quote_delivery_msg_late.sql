-- 배차: 고객 문자에 '지연 안내'(late) 종류 추가 (2026-12-11)
-- 알려 준 도착 시각보다 기준(설정 late_msg_min, 기본 30분) 넘게 늦어지면 한 곳에 1번 보낸다.
-- 알려 준 시각은 quote_delivery_stop_status.sent(jsonb)의 told 에 같이 둔다 (열 추가 없음).

alter table public.quote_delivery_messages drop constraint if exists quote_delivery_messages_kind_check;
alter table public.quote_delivery_messages
  add constraint quote_delivery_messages_kind_check
  check (kind in ('link', 'dayBefore', 'depart', 'soon', 'done', 'late'));

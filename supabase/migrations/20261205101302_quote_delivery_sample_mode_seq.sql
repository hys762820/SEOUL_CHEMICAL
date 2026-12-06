-- 배차(quote/delivery): 샘플 모드 바꾸기(quote_delivery_switch_mode)가 되살린 기록의 자동 번호(id)를 맞출 수 있게
-- 배차 표의 번호 순서(sequence)에 service_role 권한을 준다. 배차 표 것만 준다.

do $$
declare
  t text;
  seq text;
begin
  foreach t in array array['quote_delivery_stop_events', 'quote_delivery_alerts', 'quote_delivery_messages', 'quote_delivery_unload_samples'] loop
    if exists (select 1 from pg_attribute where attrelid = ('public.' || t)::regclass and attname = 'id' and not attisdropped) then
      seq := pg_get_serial_sequence('public.' || t, 'id');
      if seq is not null then
        execute format('grant usage, select, update on sequence %s to service_role', seq);
      end if;
    end if;
  end loop;
end
$$;

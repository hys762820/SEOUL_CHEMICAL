-- 배차: quote_delivery_orders 결과에 값 2개를 더한다 (접수및견적 담당 동의, 2026-12-09).
--   underground_truck_fee : 지하독차 비용 (접수마다)
--   items[].unit_price    : 품목 단가(포)
-- 배차 현황 엑셀(지하·독차 비용 · 단가 칸)에 쓴다. 이 함수는 배차만 부른다. 접수·견적서·이력관리 화면과 표는 그대로.
-- 나머지는 20261204033935_quote_order_files.sql 과 같다.
--
-- 확인: select public.quote_delivery_orders('{"limit": 3}'::jsonb);

create or replace function public.quote_delivery_orders(payload jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(row order by (row ->> 'receipt_date') desc, (row ->> 'quote_no') desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'quote_no', r.quote_no,
      'receipt_date', r.receipt_date,
      'order_date', r.order_date,
      'is_ordered', r.is_ordered,
      'delivery_date', d.delivery_date,
      'time_from_min', w.from_min,
      'time_to_min', w.to_min,
      'apartment_name', r.apartment_name,
      'site_contact', c.contact_name,
      'mobile', r.mobile,
      'office_phone', r.office_phone,
      'sido', r.sido,
      'sigungu', r.sigungu,
      'district', r.district,
      'address_detail', r.address_detail,
      'unload_method', r.unload_method,
      'floor_info', r.floor_info,
      'special_note', r.special_note,
      'underground_truck_fee', r.underground_truck_fee,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'line_no', i.line_no, 'product_name', i.product_name,
          'spec_kg', i.spec_kg, 'spec_text', i.spec_text, 'qty', i.qty,
          'unit_price', i.unit_price) order by i.line_no)
        from public.quote_receipt_items i where i.receipt_id = r.id), '[]'::jsonb)
    ) as row
    from public.quote_receipts r
    left join public.quote_delivery_dates d on d.quote_no = r.quote_no
    left join public.quote_delivery_windows w on w.quote_no = r.quote_no
    left join public.quote_delivery_contacts c on c.quote_no = r.quote_no
    where r.source <> 'sample'
      and (payload ->> 'ordered' is null or r.is_ordered = (payload ->> 'ordered')::boolean)
      and (payload ->> 'order_from' is null or r.order_date >= (payload ->> 'order_from')::date)
      and (payload ->> 'order_to' is null or r.order_date <= (payload ->> 'order_to')::date)
      and (payload ->> 'receipt_from' is null or r.receipt_date >= (payload ->> 'receipt_from')::date)
      and (payload ->> 'receipt_to' is null or r.receipt_date <= (payload ->> 'receipt_to')::date)
      and (payload -> 'quote_nos' is null or r.quote_no in (select jsonb_array_elements_text(payload -> 'quote_nos')))
    order by r.receipt_date desc, r.id desc
    limit least(coalesce((payload ->> 'limit')::integer, 500), 5000)
  ) t;
$$;

revoke execute on function public.quote_delivery_orders(jsonb) from public, anon, authenticated;
grant execute on function public.quote_delivery_orders(jsonb) to service_role;

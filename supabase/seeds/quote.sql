-- 접수및견적 샘플 데이터. 모두 가짜 값이다(가명, 000 번호, 임의 단가).
-- 다시 실행해도 중복으로 들어가지 않는다.
-- 견적번호는 실제 이관 번호와 겹치지 않도록 2025년 1월 1일을 쓴다.

insert into public.quote_customers (kind, name, sido, sigungu, address_detail, source)
select v.kind, v.name, v.sido, v.sigungu, v.address_detail, 'sample'
from (values
  ('apartment', '샘플 A-1 아파트', '샘플도', '가나시', '가상로 1'),
  ('apartment', '샘플 A-2 아파트', '샘플도', '다라시', '가상로 2'),
  ('government', '샘플 B-1 기관', '샘플도', '가나시', '가상로 3')
) as v (kind, name, sido, sigungu, address_detail)
where not exists (
  select 1 from public.quote_customers c where c.source = 'sample' and c.name = v.name
);

insert into public.quote_customer_phones (customer_id, phone_type, phone, contact_name)
select c.id, v.phone_type, v.phone, v.contact_name
from (values
  ('샘플 A-1 아파트', 'office', '000-1111-0001', null),
  ('샘플 A-1 아파트', 'mobile', '000-2222-0001', '담당자 가'),
  ('샘플 A-1 아파트', 'fax', '000-3333-0001', null),
  ('샘플 A-2 아파트', 'office', '000-1111-0002', null),
  ('샘플 B-1 기관', 'office', '000-1111-0003', null)
) as v (name, phone_type, phone, contact_name)
join public.quote_customers c on c.name = v.name and c.source = 'sample'
on conflict (customer_id, phone_type, phone_digits) do nothing;

insert into public.quote_receipts (
  quote_no, quote_date, quote_seq, receipt_date, customer_id, apartment_name,
  office_phone, sido, sigungu, address_detail, is_quoted, is_ordered, unload_method,
  source, source_ref
)
select v.quote_no, date '2025-01-01', v.seq, date '2025-01-01', c.id, c.name,
       v.office_phone, c.sido, c.sigungu, c.address_detail, true, v.is_ordered, v.unload_method,
       'sample', 'sample:' || v.quote_no
from (values
  ('250101-1', 1, '샘플 A-1 아파트', '000-1111-0001', true, 'manual'),
  ('250101-2', 2, '샘플 A-2 아파트', '000-1111-0002', false, 'forklift')
) as v (quote_no, seq, name, office_phone, is_ordered, unload_method)
join public.quote_customers c on c.name = v.name and c.source = 'sample'
on conflict do nothing;

insert into public.quote_receipt_items (
  receipt_id, line_no, product_name, spec_kg, qty, unit_price, price_is_temp
)
select r.id, 1, v.product_name, v.spec_kg, v.qty, v.unit_price, true
from (values
  ('sample:250101-1', '친환경제설제', 25, 40, 10000),
  ('sample:250101-2', '염화칼슘77 FLAKE', 25, 20, 12000)
) as v (source_ref, product_name, spec_kg, qty, unit_price)
join public.quote_receipts r on r.source_ref = v.source_ref
on conflict (receipt_id, line_no) do nothing;

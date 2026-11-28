-- 입찰 샘플 데이터. 다시 실행해도 된다.
-- 기관명, 업체명, 금액은 모두 지어낸 값이다(source = 'sample'). 실제 공고가 아니다.
-- 세부품명번호는 나라장터에 공개된 물품 분류 번호다.

-- 수집할 품목
insert into public.bid_items (name, detail_item_no) values
  ('염화칼슘', '1235239101'),
  ('가성소다', '1235230502'),
  ('비식용소금', '1110159801')
on conflict (name) do nothing;

-- 샘플 공고. 날짜는 반영한 날을 기준으로 잡는다.
insert into public.bid_notices (
  source, notice_no, notice_ord, is_latest, notice_name, notice_kind, change_reason,
  notice_inst_name, demand_inst_name, bid_method, contract_method, award_method,
  notice_at, bid_begin_at, bid_close_at, open_at,
  budget_amount, estimated_price, vat_amount,
  item_no, item_name, item_count, quantity, unit, unit_price,
  detail_url, files, matched_item_id
) values
  ('sample', 'SAMPLE-0001', '000', true, '[샘플] 동절기 제설제(염화칼슘) 구입', '등록공고', null,
   'A-1시', 'A-1시', '전자입찰', '제한경쟁', '적격심사',
   now() - interval '2 days', now() - interval '1 day', now() + interval '5 days', now() + interval '5 days 1 hour',
   264000000, 240000000, 24000000,
   '1235239101', '염화칼슘', 1, 1200, '톤', 220000,
   null, '[{"name": "샘플 공고서.pdf", "url": null}]'::jsonb,
   (select id from public.bid_items where name = '염화칼슘')),
  ('sample', 'SAMPLE-0002', '000', false, '[샘플] 도로 제설용 소금 구입', '등록공고', null,
   'A-2군', 'A-2군', '전자입찰', '일반경쟁', '적격심사',
   now() - interval '4 days', now() - interval '3 days', now() + interval '2 days', now() + interval '2 days 1 hour',
   65000000, 59090909, 5909091,
   '1110159801', '비식용소금', 1, 500, '톤', 130000,
   null, '[]'::jsonb,
   (select id from public.bid_items where name = '비식용소금')),
  ('sample', 'SAMPLE-0002', '001', true, '[샘플] 도로 제설용 소금 구입', '변경공고', '입찰 마감 일시 변경',
   'A-2군', 'A-2군', '전자입찰', '일반경쟁', '적격심사',
   now() - interval '1 day', now() - interval '3 days', now() + interval '3 days', now() + interval '3 days 1 hour',
   65000000, 59090909, 5909091,
   '1110159801', '비식용소금', 1, 500, '톤', 130000,
   null, '[]'::jsonb,
   (select id from public.bid_items where name = '비식용소금')),
  ('sample', 'SAMPLE-0003', '000', true, '[샘플] 정수장 수산화나트륨 구입', '등록공고', null,
   'A-3시 상수도사업소', 'A-3시 상수도사업소', '전자입찰', '제한경쟁', '적격심사',
   now() - interval '3 days', now() - interval '2 days', now() + interval '1 day', now() + interval '1 day 1 hour',
   59400000, 54000000, 5400000,
   '1235230502', '가성소다', 1, 180000, 'kg', 330,
   null, '[]'::jsonb,
   (select id from public.bid_items where name = '가성소다')),
  ('sample', 'SAMPLE-0004', '000', true, '[샘플] 제설제(염화칼슘) 2차 구입', '취소공고', '수요 물량 변경',
   'A-4구', 'A-4구', '전자입찰', '제한경쟁', '적격심사',
   now() - interval '5 days', now() - interval '4 days', now() - interval '1 day', now() - interval '23 hours',
   110000000, 100000000, 10000000,
   '1235239101', '염화칼슘', 1, 500, '톤', 220000,
   null, '[]'::jsonb,
   (select id from public.bid_items where name = '염화칼슘')),
  ('sample', 'SAMPLE-0005', '000', true, '[샘플] 겨울철 제설자재 구입(수량은 공고서 참조)', '등록공고', null,
   'A-5시', 'A-5시', '전자입찰', '수의계약', '최저가',
   now() - interval '1 day', now() - interval '1 day', now() + interval '4 days', now() + interval '4 days 1 hour',
   88000000, 80000000, 8000000,
   '1235239101', '염화칼슘', 1, 1, '식', 88000000,
   null, '[]'::jsonb,
   (select id from public.bid_items where name = '염화칼슘')),
  ('sample', 'SAMPLE-0006', '000', true, '[샘플] 설해 대비 염화칼슘 구입', '등록공고', null,
   'A-6시', 'A-6시', '전자입찰', '제한경쟁', '적격심사',
   now() - interval '14 days', now() - interval '13 days', now() - interval '7 days', now() - interval '7 days' + interval '1 hour',
   184000000, 167272727, 16727273,
   '1235239101', '염화칼슘', 1, 800, '톤', 230000,
   null, '[]'::jsonb,
   (select id from public.bid_items where name = '염화칼슘'))
on conflict (source, notice_no, notice_ord) do nothing;

-- 샘플 개찰 결과 (SAMPLE-0006)
insert into public.bid_results (
  source, notice_no, notice_ord, bid_class_no, rebid_no,
  basis_amount, planned_price, winner_name, winner_amount, winner_rate, bidder_count,
  opened_at, final_award_date
) values
  ('sample', 'SAMPLE-0006', '000', '1', '000',
   184000000, 185500000, 'B-1 상사', 149400000, 80.539, 8,
   now() - interval '7 days' + interval '1 hour', (now() - interval '3 days')::date)
on conflict (source, notice_no, notice_ord, bid_class_no, rebid_no) do nothing;

-- 샘플 개찰 순위. 다시 실행해도 겹치지 않게 지우고 넣는다.
delete from public.bid_result_ranks
where result_id in (select id from public.bid_results where source = 'sample');

insert into public.bid_result_ranks (result_id, seq, rank, bidder_name, bid_amount, bid_rate, remark)
select r.id, v.seq, v.rank, v.bidder_name, v.bid_amount, v.bid_rate, v.remark
from public.bid_results r
cross join (values
  (1, 1, 'B-1 상사', 149400000, 80.539, '정상'),
  (2, 2, 'B-2 산업', 149650000, 80.674, '정상'),
  (3, 3, 'B-3 화학', 150100000, 80.916, '정상'),
  (4, 4, 'B-4 물산', 151000000, 81.402, '정상'),
  (5, 5, 'B-5 상사', 153300000, 82.642, '정상'),
  (6, 6, 'B-6 유통', 158000000, 85.175, '정상'),
  (7, null, 'B-7 산업', 148900000, 80.270, '낙찰하한선 미달'),
  (8, null, 'B-8 상사', 147000000, 79.245, '낙찰하한선 미달')
) as v (seq, rank, bidder_name, bid_amount, bid_rate, remark)
where r.source = 'sample' and r.notice_no = 'SAMPLE-0006';

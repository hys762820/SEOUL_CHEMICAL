-- 접수및견적: 결제방식 칸(2026-12-09 담당자 요청).
-- 주로 '계산서 발행(계좌이체)'(발주 → 케미칼이 계산서 발행 → 아파트에 청구 → 아파트가 계좌로 입금), 가끔 '카드 결제'.
-- 정해진 두 가지 말고도 직접 적을 수 있어 글자로 둔다. 결제일(payment_terms)과는 따로 둔다.
-- 표에는 이미 RLS 가 켜져 있고 service_role 에만 권한이 있다(새 표가 아니라 열만 더한다). 구조만 두고 자료는 넣지 않는다.

alter table public.quote_receipts
  add column if not exists payment_method text;  -- 결제방식. 예: '계산서 발행(계좌이체)', '카드 결제'

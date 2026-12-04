-- 접수및견적: 하차방식을 직접 적을 수 있게 한다(이력관리 접수 상세, 2026-12-04 담당자 요청).
-- 지금까지는 manual·forklift·direct·parcel 네 가지만 받았다. 이 네 가지는 그대로 키로 저장하고,
-- 그 밖의 말은 적은 그대로 저장한다. 길이만 30자로 막는다.

alter table public.quote_receipts drop constraint if exists quote_receipts_unload_method_check;
alter table public.quote_receipts add constraint quote_receipts_unload_method_check
  check (unload_method is null or char_length(unload_method) <= 30);

-- 배차(quote/delivery) 주소 확인: 배차 화면 [주소 확인 필요]에서 고친 주소·무게·하차 방식을 견적번호로 저장한다.
-- 이력관리 원본은 바꾸지 않는다. 배차는 이력관리 값 위에 이 값을 덮어 쓴다 (새로고침·다른 컴퓨터에서도 그대로).
-- 이력관리가 배차에서 고친 값을 보여 줄 때 견적번호로 읽을 수 있다 (quote_delivery_contacts 와 같은 열쇠).
-- 빈 칸(null)은 고치지 않은 것 = 원래 값을 쓴다.
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select * from public.quote_delivery_fixes order by updated_at desc limit 20;

create table if not exists public.quote_delivery_fixes (
  quote_no      text        primary key,                       -- 견적번호
  address       text        check (address is null or btrim(address) <> ''), -- 고친 주소
  weight_kg     numeric     check (weight_kg is null or (weight_kg > 0 and weight_kg <= 100000)), -- 고친 무게(kg, 배송지 전체)
  unload_method text        check (unload_method is null or btrim(unload_method) <> ''), -- 고친 하차 방식 (지게차/수작업 …)
  updated_at    timestamptz not null default now(),
  updated_by    text                                           -- 바꾼 담당자 이메일
);
comment on table public.quote_delivery_fixes is '배차: 견적번호별로 [주소 확인 필요]에서 고친 주소·무게·하차 방식.';

alter table public.quote_delivery_fixes enable row level security;
revoke all on table public.quote_delivery_fixes from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_fixes to service_role;

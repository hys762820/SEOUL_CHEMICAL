-- 배차(quote/delivery) 배송지 담당자: 배차 화면 [3. 납품 일정]에서 직접 적은 이름을 견적번호로 저장한다.
-- 엑셀·이력관리의 담당자보다 이 값이 우선이다. 휴대폰·사무실번호는 저장하지 않는다 (엑셀·이력관리 값을 그때그때 읽음).
-- 이력관리가 배차 정보를 보여 줄 때 견적번호로 읽을 수 있다 (quote_delivery_dates · quote_delivery_windows 와 같은 열쇠).
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select * from public.quote_delivery_contacts order by updated_at desc limit 20;

create table if not exists public.quote_delivery_contacts (
  quote_no     text        primary key,          -- 견적번호
  contact_name text        not null check (btrim(contact_name) <> ''), -- 배송지 담당자
  updated_at   timestamptz not null default now(),
  updated_by   text                              -- 바꾼 담당자 이메일
);
comment on table public.quote_delivery_contacts is '배차: 견적번호별 배송지 담당자 (배차에서 직접 적은 것).';

alter table public.quote_delivery_contacts enable row level security;
revoke all on table public.quote_delivery_contacts from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_contacts to service_role;

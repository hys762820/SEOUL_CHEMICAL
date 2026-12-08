-- 배차(quote/delivery): 엑셀에서 가져와 확정한 곳의 엑셀 줄을 따로 기억한다.
-- 확정 운행(quote_delivery_locks)은 견적번호만 갖고 있어서, 엑셀로 확정한 뒤 이력관리로 보면 그 곳을 못 찾는다.
-- 그래서 확정 운행에 든 엑셀 줄(읽어 낸 내용)을 견적번호마다 남겨 두고, 다른 보기에서 '엑셀에서 가져옴'으로 보여 준다.
-- 위치(좌표)는 저장하지 않는다 (주소로 다시 찾음). 30일 동안 안 바뀐 줄은 저장할 때 지운다.
-- 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select quote_no, jsonb_array_length(rows), saved_at from public.quote_delivery_lock_rows order by saved_at desc;

create table if not exists public.quote_delivery_lock_rows (
  quote_no   text        primary key,                -- 견적번호
  rows       jsonb       not null,                   -- 그 견적의 엑셀 줄들 (OrderRow[])
  saved_at   timestamptz not null default now(),
  saved_by   text
);
comment on table public.quote_delivery_lock_rows is '배차: 엑셀로 확정한 곳의 엑셀 줄. 다른 보기(이력관리)에서도 확정 운행을 보여 주려고. 30일 지나면 지운다.';

alter table public.quote_delivery_lock_rows enable row level security;
revoke all on table public.quote_delivery_lock_rows from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_lock_rows to service_role;

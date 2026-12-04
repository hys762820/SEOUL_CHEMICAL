-- 접수및견적: 발주일, 발주서 파일, 배차 연동.
--   quote_receipts.order_date : 발주일. 접수 상세에서 넣으면 '발주 확정'이 자동으로 체크된다(앱에서 처리).
--   quote_order_files         : 거래처가 보낸 발주서 파일(직인 찍은 서류 등)의 목록. 파일은 비공개 Storage 'quote-order-files'.
--   quote_delivery_contacts   : 배송지 담당자. 배차 탭에서 견적번호로 적는다(배송일은 quote_delivery_dates, 희망 시간은 quote_delivery_windows).
--   quote_delivery_orders()   : 배차가 접수 이력을 읽어 가는 함수(견적번호, 접수일, 발주일, 납품요청일, 희망 시간, 아파트명,
--                               배송지 담당자, 휴대폰, 사무실번호, 주소, 상세주소, 품목·규격·수량, 하차방식, 지상/지하, 특이사항).
-- 이 파일에는 구조만 둔다. 실제 거래처 자료는 넣지 않는다.
-- 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select quote_no, order_date, is_ordered from public.quote_receipts where order_date is not null limit 20;
--   select public.quote_delivery_orders('{"limit": 5}'::jsonb);

alter table public.quote_receipts
  add column if not exists order_date date;   -- 발주일(거래처가 발주한 날)

create table if not exists public.quote_order_files (
  id           bigint generated always as identity primary key,
  receipt_id   bigint      not null references public.quote_receipts (id) on delete cascade,
  storage_path text        not null unique,     -- Storage 'quote-order-files' 안의 경로: receipt/{접수 id}/{임의 id}.{확장자}
  file_name    text        not null check (btrim(file_name) <> ''),  -- 올린 파일의 원래 이름
  content_type text,
  size_bytes   integer     check (size_bytes >= 0),
  uploaded_by  text,                             -- 올린 담당자 이메일
  created_at   timestamptz not null default now()
);
comment on table public.quote_order_files is '접수및견적: 거래처가 보낸 발주서 파일 목록. 파일은 Storage quote-order-files.';
create index if not exists quote_order_files_receipt_idx on public.quote_order_files (receipt_id, created_at);

create table if not exists public.quote_delivery_contacts (
  quote_no     text        primary key,          -- 견적번호
  contact_name text,                             -- 배송지 담당자(받는 곳에서 물건을 받는 사람)
  updated_at   timestamptz not null default now(),
  updated_by   text
);
comment on table public.quote_delivery_contacts is '배차: 견적번호별 배송지 담당자. 배차 탭에서 적고 이력관리 접수 상세에서 보인다.';

alter table public.quote_order_files       enable row level security;
alter table public.quote_delivery_contacts enable row level security;
grant select, insert, update, delete on table public.quote_order_files       to service_role;
grant select, insert, update, delete on table public.quote_delivery_contacts to service_role;

-- 발주서 파일 보관함(비공개). 서버가 secret 키로 올릴 주소·받을 주소를 잠깐 만들어 준다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quote-order-files', 'quote-order-files', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- 배차가 읽어 가는 접수 목록. 조건은 모두 고를 수 있다.
--   payload: { "ordered": true|false, "order_from": "YYYY-MM-DD", "order_to": ..., "receipt_from": ..., "receipt_to": ...,
--              "quote_nos": ["261204-1", ...], "limit": 500 }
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
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'line_no', i.line_no, 'product_name', i.product_name,
          'spec_kg', i.spec_kg, 'spec_text', i.spec_text, 'qty', i.qty) order by i.line_no)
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

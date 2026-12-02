-- 접수및견적: 거래처, 전화번호, 접수, 접수 품목, 견적번호 순번
-- 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
-- 이 파일에는 구조만 둔다. 실제 거래처 자료는 넣지 않는다.

-- 거래처(아파트·관공서)
create table if not exists public.quote_customers (
  id             bigint generated always as identity primary key,
  kind           text check (kind in ('apartment', 'government', 'other')),
  name           text not null check (btrim(name) <> ''),
  sido           text,                    -- 도/광역시
  sigungu        text,                    -- 시/군/구
  district       text,                    -- 시 아래의 구
  address_detail text,
  email          text,
  source         text not null default 'dashboard' check (source in ('dashboard', 'excel', 'sample')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 거래처 전화번호. 사무실·핸드폰·팩스 어느 번호로도 거래처를 찾는다.
create table if not exists public.quote_customer_phones (
  id           bigint generated always as identity primary key,
  customer_id  bigint not null references public.quote_customers (id) on delete cascade,
  phone_type   text not null check (phone_type in ('office', 'mobile', 'fax')),
  phone        text not null,             -- 입력한 표기 그대로
  phone_digits text not null generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored
                 check (phone_digits <> ''),
  contact_name text,                      -- 이 번호의 담당자
  last_used_at timestamptz not null default now(),
  unique (customer_id, phone_type, phone_digits)
);

-- 앞자리 검색(like '0212%')용
create index if not exists quote_customer_phones_digits_idx
  on public.quote_customer_phones (phone_digits text_pattern_ops);

-- 접수 1건 = 견적번호 1개. 연락처와 주소는 접수 당시 값을 그대로 남긴다.
create table if not exists public.quote_receipts (
  id                bigint generated always as identity primary key,
  quote_no          text not null unique,   -- 예: 261126-1. 이관분은 원본 번호
  quote_date        date,                   -- 번호의 날짜 부분
  quote_seq         integer check (quote_seq > 0),
  receipt_date      date not null,          -- 접수일
  customer_id       bigint not null references public.quote_customers (id),
  apartment_name    text not null check (btrim(apartment_name) <> ''),
  contact_name      text,
  mobile            text,
  office_phone      text,
  fax               text,
  email             text,
  sido              text,
  sigungu           text,
  district          text,
  address_detail    text,
  is_quoted         boolean not null default false,
  is_ordered        boolean not null default false,
  unload_method     text check (unload_method in ('manual', 'forklift')),
  underground_truck boolean not null default false,
  delivery_fee      integer check (delivery_fee >= 0),
  payment_date      date,
  special_note      text,
  memo              text,
  source            text not null default 'dashboard' check (source in ('dashboard', 'excel', 'sample')),
  source_ref        text unique,            -- 이관할 때 원본 행을 다시 찾는 값
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists quote_receipts_date_idx
  on public.quote_receipts (receipt_date desc, id desc);
create index if not exists quote_receipts_customer_idx
  on public.quote_receipts (customer_id, receipt_date desc);
create index if not exists quote_receipts_number_idx
  on public.quote_receipts (quote_date, quote_seq);

-- 접수 품목. 한 접수에 여러 줄이 있을 수 있다.
create table if not exists public.quote_receipt_items (
  id            bigint generated always as identity primary key,
  receipt_id    bigint not null references public.quote_receipts (id) on delete cascade,
  line_no       integer not null check (line_no > 0),
  product_name  text not null check (btrim(product_name) <> ''),
  spec_kg       numeric(8, 2) check (spec_kg > 0),
  qty           integer not null check (qty > 0),
  unit_price    integer check (unit_price >= 0),
  price_is_temp boolean not null default false,  -- 임의로 넣은 단가이면 true
  unique (receipt_id, line_no)
);

-- 날짜별 마지막 견적번호 순번. 접수를 지워도 번호를 다시 쓰지 않는다.
create table if not exists public.quote_receipt_counters (
  quote_date date primary key,
  last_seq   integer not null check (last_seq > 0)
);

-- 접수 저장. 거래처, 전화번호, 견적번호, 접수, 품목을 한 번에 저장하고 하나라도 실패하면 모두 되돌린다.
create or replace function public.quote_save_receipt(payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  r             jsonb := payload -> 'receipt';
  v_customer_id bigint := (payload ->> 'customer_id')::bigint;
  v_is_new      boolean := (payload ->> 'customer_id') is null;
  v_update      boolean := coalesce((payload ->> 'update_customer')::boolean, false);
  v_date        date := (r ->> 'receipt_date')::date;
  v_seq         integer;
  v_quote_no    text;
  v_receipt_id  bigint;
  v_phone       record;
begin
  if jsonb_array_length(coalesce(payload -> 'items', '[]'::jsonb)) = 0 then
    raise exception '품목이 없습니다.';
  end if;

  if v_is_new then
    insert into public.quote_customers (name, sido, sigungu, district, address_detail, email)
    values (r ->> 'apartment_name', r ->> 'sido', r ->> 'sigungu', r ->> 'district',
            r ->> 'address_detail', r ->> 'email')
    returning id into v_customer_id;
  elsif v_update then
    -- 빈 칸은 저장된 값을 지우지 않는다.
    update public.quote_customers set
      name           = coalesce(r ->> 'apartment_name', name),
      sido           = coalesce(r ->> 'sido', sido),
      sigungu        = coalesce(r ->> 'sigungu', sigungu),
      district       = coalesce(r ->> 'district', district),
      address_detail = coalesce(r ->> 'address_detail', address_detail),
      email          = coalesce(r ->> 'email', email),
      updated_at     = now()
    where id = v_customer_id;
  end if;

  for v_phone in
    select t.phone_type, t.phone, t.contact_name
    from (values
      ('mobile', r ->> 'mobile', r ->> 'contact_name'),
      ('office', r ->> 'office_phone', null),
      ('fax', r ->> 'fax', null)
    ) as t (phone_type, phone, contact_name)
    where t.phone is not null
  loop
    if v_is_new or v_update then
      insert into public.quote_customer_phones as p (customer_id, phone_type, phone, contact_name)
      values (v_customer_id, v_phone.phone_type, v_phone.phone, v_phone.contact_name)
      on conflict (customer_id, phone_type, phone_digits) do update set
        phone        = excluded.phone,
        contact_name = coalesce(excluded.contact_name, p.contact_name),
        last_used_at = now();
    else
      update public.quote_customer_phones set last_used_at = now()
      where customer_id = v_customer_id
        and phone_type = v_phone.phone_type
        and phone_digits = regexp_replace(v_phone.phone, '[^0-9]', '', 'g');
    end if;
  end loop;

  -- 같은 날짜를 동시에 저장해도 이 줄이 잠기므로 번호가 겹치지 않는다.
  -- 이관한 번호가 있으면 그 다음 번호부터 매긴다.
  insert into public.quote_receipt_counters as c (quote_date, last_seq)
  values (
    v_date,
    (select coalesce(max(quote_seq), 0) + 1 from public.quote_receipts where quote_date = v_date)
  )
  on conflict (quote_date) do update set
    last_seq = greatest(c.last_seq + 1, excluded.last_seq)
  returning last_seq into v_seq;

  v_quote_no := to_char(v_date, 'YYMMDD') || '-' || v_seq;

  insert into public.quote_receipts (
    quote_no, quote_date, quote_seq, receipt_date, customer_id, apartment_name, contact_name,
    mobile, office_phone, fax, email, sido, sigungu, district, address_detail,
    is_quoted, is_ordered, unload_method, underground_truck, delivery_fee, payment_date,
    special_note, memo
  )
  values (
    v_quote_no, v_date, v_seq, v_date, v_customer_id, r ->> 'apartment_name', r ->> 'contact_name',
    r ->> 'mobile', r ->> 'office_phone', r ->> 'fax', r ->> 'email', r ->> 'sido', r ->> 'sigungu',
    r ->> 'district', r ->> 'address_detail',
    coalesce((r ->> 'is_quoted')::boolean, false),
    coalesce((r ->> 'is_ordered')::boolean, false),
    r ->> 'unload_method',
    coalesce((r ->> 'underground_truck')::boolean, false),
    (r ->> 'delivery_fee')::integer,
    (r ->> 'payment_date')::date,
    r ->> 'special_note', r ->> 'memo'
  )
  returning id into v_receipt_id;

  insert into public.quote_receipt_items (receipt_id, line_no, product_name, spec_kg, qty, unit_price)
  select v_receipt_id, item.line_no, item.value ->> 'product_name',
         (item.value ->> 'spec_kg')::numeric, (item.value ->> 'qty')::integer,
         (item.value ->> 'unit_price')::integer
  from jsonb_array_elements(payload -> 'items') with ordinality as item (value, line_no);

  return jsonb_build_object('quote_no', v_quote_no, 'receipt_id', v_receipt_id, 'customer_id', v_customer_id);
end;
$$;

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.quote_customers        enable row level security;
alter table public.quote_customer_phones  enable row level security;
alter table public.quote_receipts         enable row level security;
alter table public.quote_receipt_items    enable row level security;
alter table public.quote_receipt_counters enable row level security;

revoke all on table
  public.quote_customers, public.quote_customer_phones, public.quote_receipts,
  public.quote_receipt_items, public.quote_receipt_counters
from anon, authenticated;

grant select, insert, update, delete on table
  public.quote_customers, public.quote_customer_phones, public.quote_receipts,
  public.quote_receipt_items, public.quote_receipt_counters
to service_role;

revoke execute on function public.quote_save_receipt(jsonb) from public, anon, authenticated;
grant execute on function public.quote_save_receipt(jsonb) to service_role;

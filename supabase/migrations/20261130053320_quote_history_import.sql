-- 접수및견적: 회사 접수내역의 열에 맞추고, 이력 조회·수정·이관 함수를 더한다.
-- 이 파일에는 구조만 둔다. 실제 거래처 자료는 넣지 않는다.

alter table public.quote_receipts
  add column if not exists floor_info            text,     -- 지상/지하
  add column if not exists underground_truck_fee integer check (underground_truck_fee >= 0),  -- 지하독차 비용
  add column if not exists payment_terms         text,     -- 결제일. 예: '10일, 25일', '선결제'
  add column if not exists edited_at             timestamptz;  -- 화면에서 고친 시각. 있으면 이관이 덮어쓰지 않는다.

-- 하차방식에 직상(direct), 택배(parcel)를 더한다.
alter table public.quote_receipts drop constraint if exists quote_receipts_unload_method_check;
alter table public.quote_receipts add constraint quote_receipts_unload_method_check
  check (unload_method in ('manual', 'forklift', 'direct', 'parcel'));

-- 규격이 kg 숫자가 아닌 품목(예: 톤백)과, 원본에 수량이 비어 있는 이관 자료
alter table public.quote_receipt_items add column if not exists spec_text text;
alter table public.quote_receipt_items alter column qty drop not null;

-- 접수 저장 (새 열 반영)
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
  if exists (select 1 from jsonb_array_elements(payload -> 'items') e where (e ->> 'qty') is null) then
    raise exception '수량이 없습니다.';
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
    is_quoted, is_ordered, unload_method, floor_info, underground_truck, underground_truck_fee,
    delivery_fee, payment_terms, special_note, memo
  )
  values (
    v_quote_no, v_date, v_seq, v_date, v_customer_id, r ->> 'apartment_name', r ->> 'contact_name',
    r ->> 'mobile', r ->> 'office_phone', r ->> 'fax', r ->> 'email', r ->> 'sido', r ->> 'sigungu',
    r ->> 'district', r ->> 'address_detail',
    coalesce((r ->> 'is_quoted')::boolean, false),
    coalesce((r ->> 'is_ordered')::boolean, false),
    r ->> 'unload_method', r ->> 'floor_info',
    coalesce((r ->> 'underground_truck_fee')::integer, 0) > 0,
    (r ->> 'underground_truck_fee')::integer,
    (r ->> 'delivery_fee')::integer,
    r ->> 'payment_terms', r ->> 'special_note', r ->> 'memo'
  )
  returning id into v_receipt_id;

  insert into public.quote_receipt_items (receipt_id, line_no, product_name, spec_kg, spec_text, qty, unit_price)
  select v_receipt_id, item.line_no, item.value ->> 'product_name',
         (item.value ->> 'spec_kg')::numeric, item.value ->> 'spec_text',
         (item.value ->> 'qty')::integer, (item.value ->> 'unit_price')::integer
  from jsonb_array_elements(payload -> 'items') with ordinality as item (value, line_no);

  return jsonb_build_object('quote_no', v_quote_no, 'receipt_id', v_receipt_id, 'customer_id', v_customer_id);
end;
$$;

-- 접수 이력 검색. 조건이 비어 있으면 적용하지 않는다. 한 번에 limit 건과 전체 건수를 돌려준다.
create or replace function public.quote_search_receipts(payload jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with found as (
    select r.*
    from public.quote_receipts r
    where (payload ->> 'id' is null or r.id = (payload ->> 'id')::bigint)
      and (payload ->> 'date_from' is null or r.receipt_date >= (payload ->> 'date_from')::date)
      and (payload ->> 'date_to' is null or r.receipt_date <= (payload ->> 'date_to')::date)
      and (payload ->> 'name' is null or position(
            lower(replace(payload ->> 'name', ' ', '')) in lower(replace(r.apartment_name, ' ', ''))) > 0)
      and (payload ->> 'phone' is null or exists (
            select 1 from unnest(array[r.mobile, r.office_phone, r.fax]) n
            where position(payload ->> 'phone' in regexp_replace(n, '[^0-9]', '', 'g')) > 0))
      and (payload ->> 'product' is null or exists (
            select 1 from public.quote_receipt_items i
            where i.receipt_id = r.id and position(payload ->> 'product' in i.product_name) > 0))
      and (payload ->> 'region' is null or position(
            replace(payload ->> 'region', ' ', '')
            in concat(r.sido, r.sigungu, replace(coalesce(r.district, ''), ' ', ''))) > 0)
      and (payload ->> 'quoted' is null or r.is_quoted = (payload ->> 'quoted')::boolean)
      and (payload ->> 'ordered' is null or r.is_ordered = (payload ->> 'ordered')::boolean)
      and (payload ->> 'source' is null or r.source = payload ->> 'source')
  ),
  page as (
    select * from found
    order by receipt_date desc, quote_date desc nulls last, quote_seq desc nulls last, id desc
    limit coalesce((payload ->> 'limit')::integer, 50)
    offset coalesce((payload ->> 'offset')::integer, 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from found),
    'rows', coalesce((
      select jsonb_agg(
        to_jsonb(p) || jsonb_build_object('items', coalesce((
          select jsonb_agg(to_jsonb(i) order by i.line_no)
          from public.quote_receipt_items i where i.receipt_id = p.id), '[]'::jsonb))
        order by p.receipt_date desc, p.quote_date desc nulls last, p.quote_seq desc nulls last, p.id desc)
      from page p), '[]'::jsonb)
  );
$$;

-- 이력 화면에서 자주 바꾸는 값만 고친다. 고친 시각을 남긴다.
create or replace function public.quote_update_receipt(payload jsonb)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.quote_receipts set
    is_quoted     = coalesce((payload ->> 'is_quoted')::boolean, false),
    is_ordered    = coalesce((payload ->> 'is_ordered')::boolean, false),
    payment_terms = payload ->> 'payment_terms',
    special_note  = payload ->> 'special_note',
    memo          = payload ->> 'memo',
    edited_at     = now(),
    updated_at    = now()
  where id = (payload ->> 'id')::bigint;
  return found;
end;
$$;

-- 접수내역 파일 이관. payload.rows 의 한 줄이 접수 1건이다.
-- 원본 식별값(source_ref)이 같으면 갱신하므로 여러 번 실행해도 중복되지 않는다.
-- 화면에서 고친 접수는 덮어쓰지 않는다. payload.dry_run 이면 아무것도 바꾸지 않고 건수만 센다.
create or replace function public.quote_import_receipts(payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_dry         boolean := coalesce((payload ->> 'dry_run')::boolean, false);
  r             jsonb;
  v_id          bigint;
  v_edited      timestamptz;
  v_customer_id bigint;
  v_phone       record;
  n_new         integer := 0;
  n_update      integer := 0;
  n_kept        integer := 0;
  n_customers   integer := 0;
  v_conflicts   jsonb := '[]'::jsonb;
  v_new_names   text[] := '{}';
  v_key         text;
begin
  -- 동시에 두 번 가져오지 않게 한다.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('quote_import_receipts'));

  for r in select value from jsonb_array_elements(payload -> 'rows')
  loop
    select id, edited_at into v_id, v_edited
    from public.quote_receipts where source_ref = r ->> 'source_ref';

    if v_id is not null and v_edited is not null then
      n_kept := n_kept + 1;
      continue;
    end if;
    -- 화면에서 만든 접수가 같은 견적번호를 쓰고 있으면 건너뛰고 알린다.
    if v_id is null and exists (select 1 from public.quote_receipts where quote_no = r ->> 'quote_no') then
      v_conflicts := v_conflicts || jsonb_build_array((r ->> 'row')::integer);
      continue;
    end if;

    -- 이름(공백 무시)과 시/군/구가 같으면 같은 거래처다.
    select c.id into v_customer_id
    from public.quote_customers c
    where replace(c.name, ' ', '') = replace(r ->> 'apartment_name', ' ', '')
      and c.sigungu is not distinct from (r ->> 'sigungu')
      and c.source <> 'sample'
    order by c.id limit 1;

    if v_customer_id is null then
      v_key := replace(r ->> 'apartment_name', ' ', '') || '|' || coalesce(r ->> 'sigungu', '');
      if not (v_key = any (v_new_names)) then
        v_new_names := v_new_names || v_key;
        n_customers := n_customers + 1;
      end if;
    end if;

    if v_id is null then n_new := n_new + 1; else n_update := n_update + 1; end if;
    if v_dry then continue; end if;

    if v_customer_id is null then
      insert into public.quote_customers (name, sido, sigungu, district, address_detail, email, source)
      values (r ->> 'apartment_name', r ->> 'sido', r ->> 'sigungu', r ->> 'district',
              r ->> 'address_detail', r ->> 'email', 'excel')
      returning id into v_customer_id;
    else
      -- 직접 등록한 거래처는 빈 칸만 채우고, 이관한 거래처는 최근 값으로 바꾼다.
      update public.quote_customers set
        sido           = case when source = 'excel' then coalesce(r ->> 'sido', sido) else coalesce(sido, r ->> 'sido') end,
        district       = case when source = 'excel' then coalesce(r ->> 'district', district) else coalesce(district, r ->> 'district') end,
        address_detail = case when source = 'excel' then coalesce(r ->> 'address_detail', address_detail) else coalesce(address_detail, r ->> 'address_detail') end,
        email          = coalesce(email, r ->> 'email'),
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
      insert into public.quote_customer_phones as p (customer_id, phone_type, phone, contact_name, last_used_at)
      values (v_customer_id, v_phone.phone_type, v_phone.phone, v_phone.contact_name, (r ->> 'receipt_date')::date)
      on conflict (customer_id, phone_type, phone_digits) do update set
        contact_name = coalesce(p.contact_name, excluded.contact_name),
        last_used_at = greatest(p.last_used_at, excluded.last_used_at);
    end loop;

    if v_id is null then
      insert into public.quote_receipts (quote_no, receipt_date, customer_id, apartment_name, source, source_ref)
      values (r ->> 'quote_no', (r ->> 'receipt_date')::date, v_customer_id, r ->> 'apartment_name',
              'excel', r ->> 'source_ref')
      returning id into v_id;
    end if;

    update public.quote_receipts set
      quote_date            = (r ->> 'quote_date')::date,
      quote_seq             = (r ->> 'quote_seq')::integer,
      receipt_date          = (r ->> 'receipt_date')::date,
      customer_id           = v_customer_id,
      apartment_name        = r ->> 'apartment_name',
      contact_name          = r ->> 'contact_name',
      mobile                = r ->> 'mobile',
      office_phone          = r ->> 'office_phone',
      fax                   = r ->> 'fax',
      email                 = r ->> 'email',
      sido                  = r ->> 'sido',
      sigungu               = r ->> 'sigungu',
      district              = r ->> 'district',
      address_detail        = r ->> 'address_detail',
      is_quoted             = coalesce((r ->> 'is_quoted')::boolean, false),
      is_ordered            = coalesce((r ->> 'is_ordered')::boolean, false),
      unload_method         = r ->> 'unload_method',
      floor_info            = r ->> 'floor_info',
      underground_truck     = coalesce((r ->> 'underground_truck_fee')::integer, 0) > 0,
      underground_truck_fee = (r ->> 'underground_truck_fee')::integer,
      delivery_fee          = (r ->> 'delivery_fee')::integer,
      payment_terms         = r ->> 'payment_terms',
      special_note          = r ->> 'special_note',
      memo                  = r ->> 'memo',
      updated_at            = now()
    where id = v_id;

    delete from public.quote_receipt_items where receipt_id = v_id;
    if (r ->> 'product_name') is not null then
      insert into public.quote_receipt_items
        (receipt_id, line_no, product_name, spec_kg, spec_text, qty, unit_price, price_is_temp)
      values (v_id, 1, r ->> 'product_name', (r ->> 'spec_kg')::numeric, r ->> 'spec_text',
              (r ->> 'qty')::integer, (r ->> 'unit_price')::integer,
              coalesce((r ->> 'price_is_temp')::boolean, false));
    end if;
  end loop;

  return jsonb_build_object('new', n_new, 'updated', n_update, 'kept', n_kept,
                            'new_customers', n_customers, 'conflict_rows', v_conflicts);
end;
$$;

revoke execute on function
  public.quote_search_receipts(jsonb), public.quote_update_receipt(jsonb), public.quote_import_receipts(jsonb)
from public, anon, authenticated;
grant execute on function
  public.quote_search_receipts(jsonb), public.quote_update_receipt(jsonb), public.quote_import_receipts(jsonb)
to service_role;

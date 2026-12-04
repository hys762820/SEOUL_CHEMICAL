-- 접수및견적 → 배차 변경 알림 (2026-12-04 담당자 요청)
-- 이력관리에서 '발주 확정'된 접수의 배차용 값이 바뀌면 무엇이 어떻게 바뀌었는지 남기고, 배차가 읽고 '확인'한다.
-- - 기록은 표의 트리거가 남긴다. 그래서 접수 상세 수정, 진행 체크, 일괄 체크, 삭제, 엑셀 불러오기 어느 길로 바뀌어도 남는다.
-- - 발주 확정 건만 남긴다: 발주 확정됨(ordered), 발주 확정 취소(unordered), 내용 변경(updated), 접수 삭제(deleted).
-- - 배차가 정하는 값(납품요청일·배송 희망 시간·배송지 담당자)은 배차 쪽 표라 여기서 남기지 않는다.
-- - 배차가 아직 확인하지 않은 알림이 있으면 새 알림을 만들지 않고 거기에 합친다. 칸마다 처음 값(before)과 마지막 값(after)만 남기고,
--   되돌려서 같아진 칸은 뺀다. 남는 칸이 없으면 알림을 지운다.

create table if not exists public.quote_delivery_changes (
  id              bigint generated always as identity primary key,
  receipt_id      bigint not null,          -- 접수를 지워도 알림은 남도록 외래 키를 두지 않는다
  quote_no        text not null,
  apartment_name  text,
  source          text,                     -- 접수의 출처(sample 이면 기본 조회에서 뺀다)
  kind            text not null check (kind in ('ordered', 'unordered', 'updated', 'deleted')),
  changes         jsonb not null default '{}'::jsonb,  -- { 칸: { label, sort, before, after } }
  changed_by      text,                     -- 고친 사람(앱이 저장 뒤 채운다. 엑셀 불러오기 등은 비어 있을 수 있다)
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  acknowledged_at timestamptz,              -- 배차가 확인한 시각
  acknowledged_by text
);
create index if not exists quote_delivery_changes_open_idx on public.quote_delivery_changes (receipt_id) where acknowledged_at is null;
create index if not exists quote_delivery_changes_updated_idx on public.quote_delivery_changes (updated_at desc);

alter table public.quote_delivery_changes enable row level security;
revoke all on public.quote_delivery_changes from anon, authenticated;
grant select, insert, update, delete on public.quote_delivery_changes to service_role;

-- 하차방식 키를 보이는 말로
create or replace function public.quote_unload_label(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case value
    when 'manual' then '수작업'
    when 'forklift' then '지게차'
    when 'direct' then '직상'
    when 'parcel' then '택배'
    else value
  end
$$;

-- 품목 한 줄: "저부식 노가노가 20kg 50포"
create or replace function public.quote_item_line(product_name text, spec_text text, spec_kg numeric, qty integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select concat_ws(' ', product_name, coalesce(nullif(btrim(spec_text), ''), trim_scale(spec_kg)::text || 'kg'), qty::text || '포')
$$;

-- 알림 하나를 남기거나, 확인 전 알림에 합친다.
create or replace function public.quote_delivery_change_note(
  p_receipt_id bigint, p_quote_no text, p_apartment text, p_source text, p_kind text, p_changes jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  open_row public.quote_delivery_changes%rowtype;
  merged jsonb;
  entry record;
  next_kind text;
begin
  select * into open_row
  from public.quote_delivery_changes
  where receipt_id = p_receipt_id and acknowledged_at is null
  order by id desc
  limit 1
  for update;

  if not found then
    if p_kind = 'updated' and coalesce(p_changes, '{}'::jsonb) = '{}'::jsonb then
      return;
    end if;
    insert into public.quote_delivery_changes (receipt_id, quote_no, apartment_name, source, kind, changes)
    values (p_receipt_id, p_quote_no, p_apartment, p_source, p_kind, coalesce(p_changes, '{}'::jsonb));
    return;
  end if;

  merged := open_row.changes;
  for entry in select key, value from jsonb_each(coalesce(p_changes, '{}'::jsonb)) loop
    if merged ? entry.key then
      merged := jsonb_set(merged, array[entry.key], (merged -> entry.key) || jsonb_build_object('after', entry.value -> 'after'));
    else
      merged := merged || jsonb_build_object(entry.key, entry.value);
    end if;
    if (merged -> entry.key -> 'before') is not distinct from (merged -> entry.key -> 'after') then
      merged := merged - entry.key;
    end if;
  end loop;

  next_kind := case
    when p_kind = 'updated' then open_row.kind                              -- 새 발주 알림에 바뀐 칸이 더해져도 '발주 확정됨' 그대로
    when p_kind = 'ordered' and open_row.kind = 'unordered' then 'updated'  -- 취소했다가 다시 확정: 바뀐 칸만 남는다
    else p_kind
  end;

  if next_kind = 'updated' and merged = '{}'::jsonb then
    delete from public.quote_delivery_changes where id = open_row.id;      -- 결국 바뀐 것이 없다
    return;
  end if;

  update public.quote_delivery_changes
  set kind = next_kind, changes = merged, quote_no = p_quote_no, apartment_name = p_apartment, updated_at = now(), changed_by = null
  where id = open_row.id;
end;
$$;

-- 접수 표: 발주 확정 / 취소 / 삭제 / 배차용 칸 변경
create or replace function public.quote_receipts_delivery_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  diff jsonb := '{}'::jsonb;
  f record;
begin
  if tg_op = 'INSERT' then
    if new.is_ordered then
      perform public.quote_delivery_change_note(new.id, new.quote_no, new.apartment_name, new.source, 'ordered', '{}'::jsonb);
    end if;
    return null;
  end if;

  if tg_op = 'DELETE' then
    if old.is_ordered then
      perform public.quote_delivery_change_note(old.id, old.quote_no, old.apartment_name, old.source, 'deleted', '{}'::jsonb);
    end if;
    return null;
  end if;

  if not old.is_ordered and not new.is_ordered then
    return null;
  end if;
  if old.is_ordered and not new.is_ordered then
    perform public.quote_delivery_change_note(new.id, new.quote_no, new.apartment_name, new.source, 'unordered', '{}'::jsonb);
    return null;
  end if;

  for f in
    select * from (values
      ('quote_no', '견적번호', 1, old.quote_no, new.quote_no),
      ('receipt_date', '접수일', 2, old.receipt_date::text, new.receipt_date::text),
      ('order_date', '발주일', 3, old.order_date::text, new.order_date::text),
      ('apartment_name', '아파트명', 4, old.apartment_name, new.apartment_name),
      ('mobile', '핸드폰', 5, old.mobile, new.mobile),
      ('office_phone', '사무실번호', 6, old.office_phone, new.office_phone),
      ('sido', '도/광역시', 7, old.sido, new.sido),
      ('sigungu', '시/군/구', 8, old.sigungu, new.sigungu),
      ('district', '구', 9, old.district, new.district),
      ('address_detail', '상세주소', 10, old.address_detail, new.address_detail),
      ('unload_method', '하차방식', 12, public.quote_unload_label(old.unload_method), public.quote_unload_label(new.unload_method)),
      ('floor_info', '지상/지하', 13, old.floor_info, new.floor_info),
      ('special_note', '특이사항', 14, old.special_note, new.special_note)
    ) as t(key, label, sort, before, after)
  loop
    if f.before is distinct from f.after then
      diff := diff || jsonb_build_object(f.key, jsonb_build_object('label', f.label, 'sort', f.sort, 'before', f.before, 'after', f.after));
    end if;
  end loop;

  if not old.is_ordered and new.is_ordered then
    perform public.quote_delivery_change_note(new.id, new.quote_no, new.apartment_name, new.source, 'ordered', diff);
  elsif diff <> '{}'::jsonb then
    perform public.quote_delivery_change_note(new.id, new.quote_no, new.apartment_name, new.source, 'updated', diff);
  end if;
  return null;
end;
$$;

drop trigger if exists quote_receipts_delivery_change on public.quote_receipts;
create trigger quote_receipts_delivery_change
  after insert or update or delete on public.quote_receipts
  for each row execute function public.quote_receipts_delivery_change();

-- 품목 표: 품명·규격·수량이 바뀌면 그 접수의 품목 전체를 한 칸('품목')으로 비교한다.
-- 한 번에 여러 줄을 고쳐도 맞게 보도록 문장 단위 트리거와 바뀐 줄 모음(transition table)을 쓴다.
-- p_old: 바뀌기 전 줄들, p_new: 바뀐 뒤 줄들(jsonb 배열)
create or replace function public.quote_receipt_items_delivery_note(p_old jsonb, p_new jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  rid bigint;
  r record;
  before_text text;
  after_text text;
begin
  for rid in
    select distinct (e ->> 'receipt_id')::bigint
    from jsonb_array_elements(coalesce(p_old, '[]'::jsonb) || coalesce(p_new, '[]'::jsonb)) e
  loop
    select q.id, q.quote_no, q.apartment_name, q.source, q.is_ordered into r from public.quote_receipts q where q.id = rid;
    if not found or not r.is_ordered then
      continue;  -- 접수가 지워졌거나(삭제 알림은 접수 표가 남김) 발주 확정이 아니다
    end if;

    select string_agg(public.quote_item_line(i.product_name, i.spec_text, i.spec_kg, i.qty), ' / ' order by i.line_no)
    into after_text
    from public.quote_receipt_items i
    where i.receipt_id = rid;

    -- 바뀌기 전 = 지금 줄에서 바뀐 줄을 빼고, 바뀌기 전 줄을 더한 것
    select string_agg(public.quote_item_line(x.product_name, x.spec_text, x.spec_kg, x.qty), ' / ' order by x.line_no)
    into before_text
    from (
      select i.line_no, i.product_name, i.spec_text, i.spec_kg, i.qty
      from public.quote_receipt_items i
      where i.receipt_id = rid
        and i.id not in (select (e ->> 'id')::bigint from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) e)
      union all
      select o.line_no, o.product_name, o.spec_text, o.spec_kg, o.qty
      from jsonb_to_recordset(coalesce(p_old, '[]'::jsonb))
        as o(id bigint, receipt_id bigint, line_no integer, product_name text, spec_text text, spec_kg numeric, qty integer)
      where o.receipt_id = rid
    ) x;

    if before_text is distinct from after_text then
      perform public.quote_delivery_change_note(
        rid, r.quote_no, r.apartment_name, r.source, 'updated',
        jsonb_build_object('items', jsonb_build_object('label', '품목', 'sort', 11, 'before', before_text, 'after', after_text))
      );
    end if;
  end loop;
end;
$$;

create or replace function public.quote_receipt_items_delivery_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.quote_receipt_items_delivery_note('[]'::jsonb, (select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) from new_rows n));
  elsif tg_op = 'UPDATE' then
    perform public.quote_receipt_items_delivery_note(
      (select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) from old_rows o),
      (select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) from new_rows n)
    );
  else
    perform public.quote_receipt_items_delivery_note((select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) from old_rows o), '[]'::jsonb);
  end if;
  return null;
end;
$$;

-- 바뀐 줄 모음을 쓰는 트리거는 넣기·고치기·지우기를 따로 만든다.
drop trigger if exists quote_receipt_items_delivery_insert on public.quote_receipt_items;
create trigger quote_receipt_items_delivery_insert
  after insert on public.quote_receipt_items
  referencing new table as new_rows
  for each statement execute function public.quote_receipt_items_delivery_change();

drop trigger if exists quote_receipt_items_delivery_update on public.quote_receipt_items;
create trigger quote_receipt_items_delivery_update
  after update on public.quote_receipt_items
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.quote_receipt_items_delivery_change();

drop trigger if exists quote_receipt_items_delivery_delete on public.quote_receipt_items;
create trigger quote_receipt_items_delivery_delete
  after delete on public.quote_receipt_items
  referencing old table as old_rows
  for each statement execute function public.quote_receipt_items_delivery_change();

-- ---------- 배차가 부르는 함수 ----------

-- 알림 목록. payload: { unread_only (기본 true), include_samples (기본 false), limit (기본 100, 최대 1000) }
-- 돌려주는 칸: id, receipt_id, quote_no, apartment_name, kind, kind_label, changes[{field, label, before, after}],
--             changed_by, created_at, updated_at, acknowledged_at, acknowledged_by
create or replace function public.quote_delivery_changes_list(payload jsonb default '{}'::jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by updated_at desc), '[]'::jsonb)
  from (
    select
      c.updated_at,
      jsonb_build_object(
        'id', c.id,
        'receipt_id', c.receipt_id,
        'quote_no', c.quote_no,
        'apartment_name', c.apartment_name,
        'kind', c.kind,
        'kind_label', case c.kind
          when 'ordered' then '발주 확정'
          when 'unordered' then '발주 확정 취소'
          when 'updated' then '내용 변경'
          when 'deleted' then '접수 삭제'
        end,
        'changes', (
          select coalesce(jsonb_agg(jsonb_build_object('field', e.key, 'label', e.value ->> 'label', 'before', e.value ->> 'before', 'after', e.value ->> 'after')
                                    order by (e.value ->> 'sort')::int), '[]'::jsonb)
          from jsonb_each(c.changes) e
        ),
        'changed_by', c.changed_by,
        'created_at', c.created_at,
        'updated_at', c.updated_at,
        'acknowledged_at', c.acknowledged_at,
        'acknowledged_by', c.acknowledged_by
      ) as row_data
    from public.quote_delivery_changes c
    where (not coalesce((payload ->> 'unread_only')::boolean, true) or c.acknowledged_at is null)
      and (coalesce((payload ->> 'include_samples')::boolean, false) or c.source is distinct from 'sample')
    order by c.updated_at desc
    limit least(greatest(coalesce((payload ->> 'limit')::int, 100), 1), 1000)
  ) rows
$$;

-- 알림 확인. payload: { ids: [번호...] 또는 all: true, by: '확인한 사람' }. 확인한 개수를 돌려준다.
create or replace function public.quote_delivery_changes_ack(payload jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  done integer;
begin
  update public.quote_delivery_changes
  set acknowledged_at = now(), acknowledged_by = left(payload ->> 'by', 200)
  where acknowledged_at is null
    and (
      coalesce((payload ->> 'all')::boolean, false)
      or id in (select (v #>> '{}')::bigint from jsonb_array_elements(coalesce(payload -> 'ids', '[]'::jsonb)) v)
    );
  get diagnostics done = row_count;
  return done;
end;
$$;

revoke all on function public.quote_unload_label(text) from public, anon, authenticated;
revoke all on function public.quote_item_line(text, text, numeric, integer) from public, anon, authenticated;
revoke all on function public.quote_delivery_change_note(bigint, text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.quote_receipts_delivery_change() from public, anon, authenticated;
revoke all on function public.quote_receipt_items_delivery_note(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.quote_receipt_items_delivery_change() from public, anon, authenticated;
revoke all on function public.quote_delivery_changes_list(jsonb) from public, anon, authenticated;
revoke all on function public.quote_delivery_changes_ack(jsonb) from public, anon, authenticated;
grant execute on function public.quote_unload_label(text) to service_role;
grant execute on function public.quote_item_line(text, text, numeric, integer) to service_role;
grant execute on function public.quote_delivery_change_note(bigint, text, text, text, text, jsonb) to service_role;
grant execute on function public.quote_receipt_items_delivery_note(jsonb, jsonb) to service_role;
grant execute on function public.quote_delivery_changes_list(jsonb) to service_role;
grant execute on function public.quote_delivery_changes_ack(jsonb) to service_role;

-- 배차(quote/delivery): 샘플 모드. 샘플 주문(가짜)으로 테스트한 기록과 실제 기록을 섞지 않는다.
-- 켜고 끌 때 지금 쪽 기록(배송일·희망 시간·담당자·확정 노선·하던 작업·링크·진행·알림·문자·출력·배송 완료·하차 학습)을
-- quote_delivery_sample_slots 에 통째로 보관하고 표를 비운 뒤, 다른 쪽 보관본을 되살린다 (함수 하나, 한 트랜잭션).
-- 기사 목록 · 설정 · 이력관리 변경 알림은 바꾸지 않는다.
-- 나중에 샘플 기능을 없앨 때는 quote_delivery_sample_purge() 로 샘플 쪽 기록을 모두 지운다 (앱이 자동으로 부른다).
-- 앱은 서버에서 secret 키로만 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select mode, changed_at, changed_by from public.quote_delivery_mode;
--   select slot, table_name, jsonb_array_length(rows) as n, saved_at from public.quote_delivery_sample_slots order by slot, table_name;

create table if not exists public.quote_delivery_mode (
  one        boolean     primary key default true check (one),
  mode       text        not null default 'real' check (mode in ('real', 'sample')),
  changed_at timestamptz not null default now(),
  changed_by text
);
comment on table public.quote_delivery_mode is '배차: 지금 모드 (real 실제 · sample 샘플). 한 줄만 있다.';
insert into public.quote_delivery_mode (one) values (true) on conflict (one) do nothing;

create table if not exists public.quote_delivery_sample_slots (
  slot       text        not null check (slot in ('real', 'sample')),
  table_name text        not null,
  rows       jsonb       not null default '[]'::jsonb,
  saved_at   timestamptz not null default now(),
  primary key (slot, table_name)
);
comment on table public.quote_delivery_sample_slots is '배차: 모드를 바꿀 때 보관해 둔 다른 쪽 기록 (표마다 한 줄, 행 목록 jsonb).';

alter table public.quote_delivery_mode         enable row level security;
alter table public.quote_delivery_sample_slots enable row level security;
revoke all on table public.quote_delivery_mode         from anon, authenticated;
revoke all on table public.quote_delivery_sample_slots from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_mode         to service_role;
grant select, insert, update, delete on table public.quote_delivery_sample_slots to service_role;

-- 모드 바꾸기: 지금 쪽 보관 → 표 비우기 → 다른 쪽 되살리기. 이미 그 모드면 아무것도 안 한다.
create or replace function public.quote_delivery_switch_mode(target text, who text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  cur text;
  t text;
  seq text;
  -- 부모 → 자식 순 (되살릴 때 이 순서, 비울 때 거꾸로)
  tabs text[] := array[
    'quote_delivery_driver_links', 'quote_delivery_stop_status', 'quote_delivery_stop_events', 'quote_delivery_alerts',
    'quote_delivery_messages', 'quote_delivery_replaced_links', 'quote_delivery_day_links', 'quote_delivery_prints',
    'quote_delivery_history', 'quote_delivery_locks', 'quote_delivery_drafts', 'quote_delivery_dates',
    'quote_delivery_windows', 'quote_delivery_contacts', 'quote_delivery_unload_samples'
  ];
begin
  if target not in ('real', 'sample') then
    raise exception '모드는 real 또는 sample 입니다';
  end if;
  select mode into cur from public.quote_delivery_mode where one for update;
  if cur = target then
    return cur;
  end if;

  for i in reverse array_length(tabs, 1)..1 loop
    t := tabs[i];
    execute format(
      'insert into public.quote_delivery_sample_slots (slot, table_name, rows, saved_at)
         select %L, %L, coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb), now() from public.%I x
       on conflict (slot, table_name) do update set rows = excluded.rows, saved_at = excluded.saved_at',
      cur, t, t);
    execute format('delete from public.%I where true', t);
  end loop;

  foreach t in array tabs loop
    execute format(
      'insert into public.%I overriding system value
         select * from jsonb_populate_recordset(null::public.%I,
           coalesce((select rows from public.quote_delivery_sample_slots where slot = %L and table_name = %L), ''[]''::jsonb))',
      t, t, target, t);
    -- 자동 번호(id)가 있는 표: 되살린 번호 다음부터 매기게 맞춘다
    if exists (select 1 from pg_attribute where attrelid = ('public.' || t)::regclass and attname = 'id' and not attisdropped) then
      seq := pg_get_serial_sequence('public.' || t, 'id');
      if seq is not null then
        execute format(
          'select setval(%L, greatest(coalesce((select max(id) from public.%I), 0), 1), (select max(id) from public.%I) is not null)',
          seq, t, t);
      end if;
    end if;
  end loop;

  delete from public.quote_delivery_sample_slots where slot = target;
  update public.quote_delivery_mode set mode = target, changed_at = now(), changed_by = who where one;
  return target;
end
$$;

-- 샘플 기능을 없앨 때: 샘플 모드면 실제로 돌리고, 보관해 둔 샘플 기록을 지운다.
create or replace function public.quote_delivery_sample_purge(who text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if (select mode from public.quote_delivery_mode where one) = 'sample' then
    perform public.quote_delivery_switch_mode('real', who);
  end if;
  delete from public.quote_delivery_sample_slots where slot = 'sample';
end
$$;

revoke all on function public.quote_delivery_switch_mode(text, text) from public, anon, authenticated;
revoke all on function public.quote_delivery_sample_purge(text) from public, anon, authenticated;
grant execute on function public.quote_delivery_switch_mode(text, text) to service_role;
grant execute on function public.quote_delivery_sample_purge(text) to service_role;

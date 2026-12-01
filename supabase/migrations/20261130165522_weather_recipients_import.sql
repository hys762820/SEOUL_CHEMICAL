-- 수신처 목록 가져오기(견적 접수 엑셀) · 자동 분류 · 번호 후보 고르기.
-- 이미 반영된 weather_recipients 에 칸을 더한다. 기존 칸 이름(kind, optout, optout_at)은 그대로 쓴다.
-- 권한은 기존과 같다: RLS 켬, 정책 없음, service_role 만 읽고 쓴다(앞 마이그레이션에서 부여).

-- 분류: 아파트 apt / 관공서·공공기관 gov / 기타 etc (기타는 자동 발송 대상이 아님)
alter table public.weather_recipients drop constraint if exists weather_recipients_kind_check;
alter table public.weather_recipients add constraint weather_recipients_kind_check check (kind in ('apt', 'gov', 'etc'));

-- 지역이 정해지지 않은 수신처도 넣을 수 있게 한다 ('지역 확인 필요' · '지역 미정')
alter table public.weather_recipients alter column region_key drop not null;
alter table public.weather_recipients alter column sido drop not null;
alter table public.weather_recipients alter column sigungu drop not null;
alter table public.weather_recipients alter column nx drop not null;
alter table public.weather_recipients alter column ny drop not null;

alter table public.weather_recipients
  add column if not exists is_sample        boolean not null default false,                 -- 가명 샘플(A-0001 · G-001 · E-001) 여부
  add column if not exists merge_key        text,                                           -- 같은 수신처 판단: 이름 + 시·도 + 시·군·구
  add column if not exists type_source      text not null default 'auto' check (type_source in ('auto', 'manual')),
  add column if not exists type_reason      text,                                           -- 판단 근거. 예) 규칙 1 · 낱말 '공단'
  add column if not exists region_status    text not null default 'ok' check (region_status in ('ok', 'check', 'unknown')),
  add column if not exists region_source    text not null default 'auto' check (region_source in ('auto', 'manual')),
  add column if not exists region_note      text,                                           -- 지역 확인 사유
  add column if not exists detail_address   text,
  add column if not exists prev_addresses   text[] not null default '{}',
  add column if not exists fax_candidates   text[] not null default '{}',                   -- 최근 접수일 순
  add column if not exists fax_selected     text,                                           -- 직원이 고른 번호 (없으면 fax = 최근 번호)
  add column if not exists office_candidates text[] not null default '{}',
  add column if not exists office_selected  text,
  add column if not exists last_order_date  date,
  add column if not exists note             text,                                           -- 번호 칸의 숫자가 아닌 값 등
  add column if not exists updated_by       text;

-- 기존 가명 샘플 줄 표시
update public.weather_recipients set is_sample = true where id ~ '^[AGE]-[0-9]+$' and is_sample = false;

create unique index if not exists weather_recipients_merge_key_idx on public.weather_recipients (merge_key) where merge_key is not null;
create index if not exists weather_recipients_sample_idx on public.weather_recipients (is_sample, region_key, kind);

-- 규제 품목 설정 (화면 "품목별 현재 규제" 탭에서 바꾼다)
-- 품목 자체(번호, 품명, CAS, HS 6자리, 기본 후보 코드)는 app/(app)/regulation/_lib/items.ts 에 있고,
-- 이 표에는 품목마다 "지금 조회할 HS 10자리"와 "알림 받기"만 둔다. 줄이 없으면 items.ts 기본값 그대로다.
-- 앱은 서버에서 secret 키(service_role)로만 읽고 쓴다.

-- 1. 품목 설정
create table if not exists public.regulation_item_settings (
  item_no         integer     primary key check (item_no between 1 and 28), -- items.ts 품목 번호
  alerts_enabled  boolean     not null default true,  -- 알림 받기 (꺼도 조회·비교·기록은 한다)
  -- items.ts 후보 코드마다 지금 코드와 켜기/끄기. null 이면 items.ts 후보 전부 그대로.
  -- 예: [{"default":"2501001010","code":"2501001090","enabled":true}, {"default":"2501009090","code":"2501009090","enabled":false}]
  code_slots      jsonb       check (code_slots is null or jsonb_typeof(code_slots) = 'array'),
  updated_at      timestamptz not null default now(),
  updated_by      text        not null default ''     -- 바꾼 사람 메일
);

comment on table public.regulation_item_settings is
  '규제 품목 설정: 지금 조회할 HS 10자리(code_slots)와 알림 받기. 줄이 없거나 code_slots가 null이면 items.ts 기본값.';

-- 2. 품목 설정 바꾼 기록
create table if not exists public.regulation_item_setting_log (
  id            bigint generated always as identity primary key,
  changed_at    timestamptz not null default now(),
  changed_by    text        not null default '',
  item_no       integer     not null check (item_no between 1 and 28),
  action        text        not null
    check (action in ('코드 변경', '코드 켜기', '코드 끄기', '알림 끄기', '알림 켜기', '원래대로')),
  before_value  text,
  after_value   text
);

comment on table public.regulation_item_setting_log is '규제 품목 설정을 바꾼 기록';

create index if not exists regulation_item_setting_log_item_idx
  on public.regulation_item_setting_log (item_no, changed_at desc);

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_item_settings enable row level security;
alter table public.regulation_item_setting_log enable row level security;
revoke all on table public.regulation_item_settings from anon, authenticated;
revoke all on table public.regulation_item_setting_log from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_item_settings to service_role;
grant select, insert, update, delete on table public.regulation_item_setting_log to service_role;

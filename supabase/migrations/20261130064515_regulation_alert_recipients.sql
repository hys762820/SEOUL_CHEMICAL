-- 규제 알림 메일 받는 사람
-- /regulation 화면의 "알림 받는 사람" 탭에서 추가·삭제·켜기/끄기 한다.
-- 알림을 보낼 때 enabled = true 인 주소와 환경 변수 REGULATION_ALERT_TO 를 합쳐 보낸다(겹치면 한 번).
-- 앱은 서버에서 secret 키(service_role)로만 읽고 쓴다.

create table if not exists public.regulation_alert_recipients (
  id          bigint generated always as identity primary key,
  email       text        not null,                -- 메일 주소 (앞뒤 공백 없이 소문자로 저장)
  label       text        not null default '',     -- 이름·메모 (비어도 됨)
  enabled     boolean     not null default true,   -- 받기 켜기/끄기
  created_at  timestamptz not null default now(),  -- 추가한 때
  constraint regulation_alert_recipients_email_key unique (email),
  constraint regulation_alert_recipients_email_lower check (email = lower(btrim(email)))
);

comment on table public.regulation_alert_recipients is '규제 알림 메일 받는 사람. enabled = true 인 주소로 보낸다.';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_alert_recipients enable row level security;
revoke all on table public.regulation_alert_recipients from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_alert_recipients to service_role;

-- 규제 알림 받는 사람에 메모 칸을 더한다. label 은 이제 이름으로만 쓴다(있던 값은 옮기지 않는다).
-- 표 권한(RLS 켜짐, 정책 없음, service_role 만)은 표를 만들 때 그대로다.
alter table public.regulation_alert_recipients
  add column if not exists memo text not null default ''
  constraint regulation_alert_recipients_memo_length check (char_length(memo) <= 500);

comment on column public.regulation_alert_recipients.label is '이름(비어도 됨)';
comment on column public.regulation_alert_recipients.memo is '메모(비어도 됨, 500자까지)';

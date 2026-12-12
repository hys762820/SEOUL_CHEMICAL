-- 검토자는 로그인 사용자에서 가져온다. 화면에서는 기록을 추가만 한다.
create table public.regulation_review_events (
  id bigint generated always as identity primary key,
  target text not null check (target in ('change', 'notice', 'overseas')),
  target_id bigint not null check (target_id > 0),
  status text not null check (status in ('검토 중','조치 필요','조치 완료','해당 없음','재검토')),
  note text not null check (char_length(btrim(note)) between 1 and 500),
  reviewer text not null,
  created_at timestamptz not null default now()
);
create index regulation_review_events_history on public.regulation_review_events(target, target_id, id desc);
alter table public.regulation_review_events enable row level security;
revoke all on public.regulation_review_events from public, anon, authenticated;
grant select, insert, update, delete on public.regulation_review_events to service_role;

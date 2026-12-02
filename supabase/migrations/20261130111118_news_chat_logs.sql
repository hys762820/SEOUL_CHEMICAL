-- 이 파일은 뉴스 대화창(뉴스에게 묻기) 질문 기록 표를 만드는 역할을 한다.
-- 직원 한 명이 하루에 물을 수 있는 횟수를 세고(비용 관리), 어떤 질문이 많은지 나중에 볼 수 있게 남긴다.
-- 답변 내용은 남기지 않는다. 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.

create table if not exists public.news_chat_logs (
  id         bigint generated always as identity primary key,
  user_email text        not null,                 -- 물어본 직원
  question   text        not null,                 -- 질문 (최대 500자)
  used_web   boolean     not null default false,   -- 인터넷 검색을 했는지
  ok         boolean     not null default true,    -- 답을 받았는지
  error      text,                                 -- 실패했을 때 이유
  asked_at   timestamptz not null default now()
);
comment on table public.news_chat_logs is '뉴스 대화창 질문 기록. 직원별 하루 질문 수 제한에 쓴다. 답변은 저장하지 않는다.';

create index if not exists news_chat_logs_user_time on public.news_chat_logs (user_email, asked_at desc);

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.news_chat_logs enable row level security;
revoke all on table public.news_chat_logs from anon, authenticated;
grant select, insert, update, delete on table public.news_chat_logs to service_role;

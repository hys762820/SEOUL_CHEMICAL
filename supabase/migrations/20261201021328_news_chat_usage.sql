-- 이 파일은 뉴스 대화창 질문 기록(news_chat_logs)에 AI 사용량과 비용 칸을 더하는 역할을 한다.
-- 질문마다 AI 가 읽고 쓴 양(토큰), 인터넷 검색 횟수, 정가로 계산한 비용(달러)을 남겨 한 달 비용을 알 수 있게 한다.
-- 답을 받지 못한 질문도 그때까지 쓴 양을 남긴다. 예전 기록은 빈칸(null)으로 둔다.
-- 표의 권한(RLS 켬, 정책 없음, service_role 만)은 처음 만든 마이그레이션 그대로다.

alter table public.news_chat_logs
  add column if not exists model              text,
  add column if not exists input_tokens       integer,
  add column if not exists output_tokens      integer,
  add column if not exists cache_read_tokens  integer,
  add column if not exists cache_write_tokens integer,
  add column if not exists web_searches       integer,
  add column if not exists cost_usd           numeric(10, 5);

comment on column public.news_chat_logs.cost_usd is '질문 하나에 든 AI 비용 (정가 기준 달러). 실제 청구액과 조금 다를 수 있다.';

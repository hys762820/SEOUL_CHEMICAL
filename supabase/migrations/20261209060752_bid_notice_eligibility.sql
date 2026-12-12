-- 공고서의 '입찰참가자격' 원문. AI 없이 PDF에서 그 항목만 글자 그대로 잘라 둔다.
-- 공고를 처음 열 때 만들고, 같은 공고는 다시 받지 않는다. 받기에 실패한 경우는 저장하지 않는다.
create table if not exists public.bid_notice_eligibility (
  notice_id bigint primary key references public.bid_notices (id) on delete cascade,
  -- found: 찾음, not_found: 공고서는 있으나 항목을 못 찾음, no_notice: PDF 공고서 없음(hwp 등), scanned: 글자가 안 뽑히는 PDF
  status text not null check (status in ('found', 'not_found', 'no_notice', 'scanned')),
  -- 공고에 붙은 첨부 목록에서의 순서(미리보기 주소에 쓴다)와 이름
  file_index integer,
  file_name text,
  -- 항목이 시작하는 쪽(1부터)
  page integer,
  text text,
  created_at timestamptz not null default now()
);

alter table public.bid_notice_eligibility enable row level security;
revoke all on public.bid_notice_eligibility from anon, authenticated;
grant select, insert, update, delete on public.bid_notice_eligibility to service_role;

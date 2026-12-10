-- 입찰참가자격 항목이 끝나는 쪽. 화면에서 그 쪽들을 그림으로 보여 준다.
alter table public.bid_notice_eligibility add column if not exists end_page integer;

-- 이 표는 PDF에서 다시 만들 수 있는 저장본이다. 끝나는 쪽을 채우려고 비워 두고, 공고를 열 때 다시 만든다.
delete from public.bid_notice_eligibility;

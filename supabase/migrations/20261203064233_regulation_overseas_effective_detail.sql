-- 해외 규제 문서: 시행일 보강(본문·등록부에서 읽기)과 스웨덴 날짜 칸.
-- 표 권한·RLS 는 그대로(이미 RLS 켜짐, 정책 없음, service_role 만 권한).

alter table public.regulation_overseas_docs
  -- 한 문서에 시행일이 여러 개(표준 목록, 조항별 시행 등). effective_on 에는 오늘 이후 가장 빠른 날(없으면 가장 늦은 날)
  add column if not exists effective_on_multi boolean not null default false,
  -- 시행일을 읽은 원문 문장(짧게)
  add column if not exists effective_source text null check (effective_source is null or char_length(effective_source) <= 200),
  -- 처음 제정일(스웨덴: 법령이 처음 나온 날. 공포일 칸과 따로)
  add column if not exists enacted_on date null,
  -- 마지막 개정 표시(스웨덴 부제 "t.o.m. SFS 2026:2012"). 매일 실행에서 값이 바뀌면 새 개정으로 본다
  add column if not exists version_label text null;

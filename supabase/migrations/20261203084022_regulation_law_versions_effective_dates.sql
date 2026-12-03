-- 법령 판 하나(같은 공포번호)에 시행일이 여러 개인 경우를 기억한다(2026-12-03, 22단계 2번).
-- 예: 화장품법 제22113호 — 부칙 "이 법은 공포한 날부터 시행한다(2026-10-20). 다만, 제33조의3 … 은 공포 후 1년이 경과한 날부터(2027-10-21)".
-- 국가법령정보 시행일 기준 목록(eflaw)에는 같은 공포번호가 시행일마다 한 줄씩 온다. 그 시행일을 모두(오름차순) 담는다.
-- effective_on 은 법 전체 시행일(그 판 본문 기본정보의 시행일자 = 가장 이른 날), 나머지는 일부 조항 시행일.
-- 시행일이 하나뿐인 판은 그 날 하나만 담거나 비워 둔다(null = 아직 채우지 않음).
-- 표 권한·RLS 는 그대로(이미 RLS 켜짐, 정책 없음, service_role 만 권한).

alter table public.regulation_law_versions
  add column if not exists effective_dates date[] null;

comment on column public.regulation_law_versions.effective_dates is
  '같은 공포번호의 시행일 전부(오름차순). 첫 날 = 법 전체 시행일, 나머지 = 일부 조항 시행일. null = 아직 채우지 않음';

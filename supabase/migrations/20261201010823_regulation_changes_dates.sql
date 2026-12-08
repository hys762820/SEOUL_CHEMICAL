-- 규제 바뀐 내역(regulation_changes)에 개정일·시행일 칸을 더한다.
-- detected_at(감지일)은 우리 프로그램이 찾아낸 때이고, 아래 두 칸은 그 규제·법령이 실제로 바뀐 날과 효력이 생기는 날이다.
--   revised_on   개정일: 법령은 공포일, 행정규칙(고시)은 발령일, 세관장확인은 API의 적용 시작일. 모르면 비워 둔다.
--   effective_on 시행일: 법령·행정규칙의 시행일. 모르면 비워 둔다.
-- A·B·C(화학물질 정보, MSDS, 위험물)는 날짜 정보가 없어서 비워 둔다.
-- 기존 줄은 그대로 두고(null), 과거 이력 줄은 demo-changes.mjs --backfill-past-dates 로 채운다.
-- RLS·권한은 표에 이미 걸려 있어 그대로다(service_role 에만 select, insert, update, delete).

alter table public.regulation_changes add column if not exists revised_on date;
alter table public.regulation_changes add column if not exists effective_on date;

comment on column public.regulation_changes.revised_on is '개정일: 법령 공포일 / 행정규칙 발령일 / 세관장확인 적용 시작일. 모르면 null';
comment on column public.regulation_changes.effective_on is '시행일: 법령·행정규칙 시행일. 모르면 null';

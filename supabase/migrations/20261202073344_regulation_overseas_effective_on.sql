-- 규제: 해외 문서에 시행일 칸 추가
-- 사이트가 시행일을 줄 때만 채운다(일본 e-Gov amendment_enforcement_date, 미국 연방관보 effective_on,
-- 영국 문서 XML ComingIntoForce, 호주 versions/find start). 오스트리아·스웨덴·베트남·중국 2곳은 비워 둔다(null, 화면 "-").
-- published_on 칸은 그대로 두고 화면에서 "공포일"로 부른다.

alter table public.regulation_overseas_docs
  add column if not exists effective_on date;

comment on column public.regulation_overseas_docs.effective_on is
  '시행일(사이트가 줄 때만, 없으면 null). published_on 은 공포일';

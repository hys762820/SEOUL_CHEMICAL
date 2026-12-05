-- 거래처 목록 '수정'으로 직원이 직접 고친 칸 이름 (name · fax · office · mobile · detail_address).
-- 엑셀을 다시 가져올 때 이 칸들은 엑셀 값으로 덮어쓰지 않는다 (분류·지역의 type_source/region_source 'manual'과 같은 방식).
alter table public.weather_recipients
  add column if not exists manual_fields text[] not null default '{}';

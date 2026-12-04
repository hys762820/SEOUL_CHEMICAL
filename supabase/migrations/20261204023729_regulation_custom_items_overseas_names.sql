-- 규제: 추가 품목의 해외 검색 이름(외국어 품목 이름) 칸(2026-12-04, 23단계).
-- 품목을 화면에서 더하면 CAS 번호로 Wikidata 이름표를 찾아 여기에 저장하고, 해외 규제 매일 확인이 이 이름으로 검색한다.
-- 기본 28종은 코드(overseas-names.ts)의 이름을 그대로 쓴다(이 표와 관계없음).
-- 이미 있는 줄은 이름이 비어 있고 상태 '조회 전' → 해외 매일 확인 시작 때 하루 5품목까지 찾아 채운다.
-- 표 권한(RLS 켜짐, 정책 없음, service_role 만)은 regulation_custom_items 를 만들 때 그대로다.

alter table public.regulation_custom_items
  add column if not exists name_en text not null default '',          -- 영어(Wikidata 이름표)
  add column if not exists name_zh text not null default '',          -- 중국어(zh-hans → zh-cn → zh, 한 글자면 빈 글자)
  add column if not exists name_ja text not null default '',          -- 일본어(한 글자면 빈 글자)
  add column if not exists name_vi text not null default '',          -- 베트남어
  add column if not exists name_de text not null default '',          -- 독일어(오스트리아)
  add column if not exists name_sv text not null default '',          -- 스웨덴어
  add column if not exists name_en_alt text[] not null default '{}',  -- 영어 다른 이름(한국환경공단 영문명)
  add column if not exists name_vi_alt text[] not null default '{}',  -- 베트남어 같은 이름의 다른 표기
  add column if not exists names_source text not null default '',     -- 근거(Wikidata 항목 번호·CAS·조회일), 화면에는 쉬운 말로만
  add column if not exists names_status text not null default '조회 전'
    check (names_status in ('조회 전', '찾음', '항목 여러 개', '못 찾음', '조회 실패')),
  add column if not exists names_checked_at timestamptz null,         -- 마지막으로 찾아본 시각
  add column if not exists names_searched_at timestamptz null;        -- 이 이름으로 해외 검색을 처음 마친 시각(그 전 첫 검색 결과는 기준으로만 저장)

comment on column public.regulation_custom_items.names_status is
  '해외 검색 이름 찾기 상태: 조회 전 / 찾음 / 항목 여러 개(같은 CAS 에 Wikidata 항목 2개 이상이라 비움) / 못 찾음 / 조회 실패(매일 확인 때 다시)';
comment on column public.regulation_custom_items.names_searched_at is
  '이 품목 이름으로 해외 검색을 처음 마친 시각. null 이면 다음 해외 확인의 그 품목 결과를 공포일 기준으로 저장해 "새 문서"로 몰려 보이지 않게 한다';

-- 해외 규제: 본문을 열어 본 문서 기억(중국 국무원·응급관리부, 20-2단계).
-- 매일 실행에서 같은 문서 본문을 다시 받지 않게, 걸리지 않은 문서도 한 줄씩 남긴다. 본문 전체 글자는 저장하지 않는다.
-- 본문을 받다 실패한 문서는 넣지 않는다(다음 실행에서 다시 본다).

create table if not exists public.regulation_overseas_body_checks (
  id bigint generated always as identity primary key,
  source text not null check (source in ('cn-gov', 'cn-mem')),
  doc_key text not null, -- regulation_overseas_docs.doc_key 와 같은 값(원문 주소)
  checked_at timestamptz not null default now(),
  found_body boolean not null, -- 본문 영역을 찾았는지(못 찾으면 false, 이름·단어 없음)
  name_hits text[] not null default '{}', -- 본문·제목에 나온 품목 "번호:중국어 이름"(예: '19:甘油')
  rule_hits text[] not null default '{}', -- 걸린 규제 단어(예: '易制毒', '危险化学品')
  snippets jsonb not null default '{}'::jsonb, -- 걸린 말 → 앞뒤 30자 문장(화면 (i)에 보임)
  effective_on date null, -- 본문에서 읽은 시행일
  effective_on_multi boolean not null default false,
  effective_source text null check (effective_source is null or char_length(effective_source) <= 200),
  unique (source, doc_key)
);

comment on table public.regulation_overseas_body_checks is
  '해외 규제 본문 확인 기억(중국 2곳). 같은 줄 기준: source + doc_key. 본문 글자는 저장하지 않음';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_overseas_body_checks enable row level security;
revoke all on table public.regulation_overseas_body_checks from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_overseas_body_checks to service_role;

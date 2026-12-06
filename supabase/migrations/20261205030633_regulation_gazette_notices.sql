-- 규제(2026-12-05, 37단계): 전자관보(행정안전부 "관보 목록 정보", 공공데이터포털 15109157)에서 고른 공고.
-- 남기는 것은 두 가지만(app/(app)/regulation/_lib/gazette.ts):
--   가. 제목에 "덤핑" 또는 "무역위원회"가 있고 우리 품목 이름(고시에서 확인한 다른 이름 포함)이 정확히 든 공고 → item_nos 가 있음
--   나. 감시 법령 이름이 든 "정정" 공고 → item_nos 가 비어 있음, matched_terms 에 "정정"과 법령 이름
-- PDF 는 받지 않고 관보 화면 주소(pdf_path)만 둔다. 같은 줄 기준: 관보번호(seq_no).
-- 앱은 서버에서 secret 키(service_role)로만 읽고 쓴다.

create table if not exists public.regulation_gazette_notices (
  id             bigint generated always as identity primary key,
  seq_no         text not null unique,           -- 관보번호(cntntSeqNo)
  title          text not null,                  -- 제목 원문
  published_on   date not null,                  -- 발행일
  institution    text not null default '',       -- 발행기관
  edit_kind      text not null default '',       -- 편집구분(공고·고시 등)
  basis_law      text not null default '',       -- 근거법령
  is_correction  boolean not null default false, -- 정정 여부
  pdf_path       text not null default '',       -- 관보 PDF 화면 주소(받지 않음)
  item_nos       int[] not null default '{}',
  matched_terms  text[] not null default '{}',
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);

create index if not exists regulation_gazette_notices_published
  on public.regulation_gazette_notices (published_on desc);

comment on table public.regulation_gazette_notices is
  '전자관보에서 고른 공고(우리 품목 덤핑·무역위원회 공고, 감시 법령 정정 공고). 같은 줄 기준: seq_no';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.regulation_gazette_notices enable row level security;
revoke all on table public.regulation_gazette_notices from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.regulation_gazette_notices to service_role;
